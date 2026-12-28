import test from "node:test";
import assert from "node:assert/strict";
import { getQuote, getSeries, periodStart } from "../src/api/providers.ts";
import { buildTileSvg } from "../src/render/tiles.ts";

function yahoo(meta, close = []) {
  return Response.json({ chart: { result: [{ meta, indicators: { quote: [{ close }] } }] } });
}

test("Yahoo quote and day share a regular-session chart and previous close", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async url => {
    assert.equal(url.searchParams.get("range"), "1d");
    assert.equal(url.searchParams.get("includePrePost"), "false");
    assert.ok(url.pathname.endsWith("/%5EGSPC"));
    return yahoo({ previousClose: 100, chartPreviousClose: 70, regularMarketPrice: 110 }, [101, null, 107]);
  });
  const [{quote}] = await Promise.all([getQuote("^GSPC", "yahoo"), getQuote("^GSPC", "yahoo")]);
  const day = await getSeries("^GSPC", "yahoo", "day", quote);
  assert.equal(day.changePercent, 10);
  assert.equal(day.changePercent, quote.changePercent);
  assert.deepEqual(day.points, [100, 101, 110]);
  assert.equal(fetch.mock.callCount(), 1);
});

test("M/Y refer to the close before the chart, without mutating cached prices", async t => {
  t.mock.method(globalThis, "fetch", async url =>
    yahoo({ chartPreviousClose: url.searchParams.get("range") === "1mo" ? 80 : 50 }, [90, 99]));
  const month = await getSeries("TEST", "yahoo", "month", {price: 100});
  month.points[1] = 0;
  assert.equal(month.changePercent, 25);
  const next = await getSeries("TEST", "yahoo", "month", {price: 120});
  assert.deepEqual(next.points, [80, 90, 120]);
  const year = await getSeries("TEST", "yahoo", "year", {price: 100});
  assert.equal(year.changePercent, 100);
});

test("missing price or baseline never becomes a fake zero quote", async t => {
  t.mock.method(globalThis, "fetch", async () => yahoo({ regularMarketPrice: 123 }));
  await assert.rejects(getQuote("MISSING", "yahoo"), /NO DATA/);
  await assert.rejects(getQuote("MISSING", "finnhub"), /API KEY/);
  await assert.rejects(getSeries("MISSING", "finnhub", "month", {price: 10}), /API KEY/);
});

test("failed requests can be retried, HTTP errors never echo server text", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => yahoo({ regularMarketPrice: 1, previousClose: 1 }));
  fetch.mock.mockImplementationOnce(async () => new Response(null, {status: 429, statusText: "private"}));
  await assert.rejects(getQuote("RETRY", "yahoo"), { message: "LIMIT" });
  assert.equal((await getQuote("RETRY", "yahoo")).quote.change, 0);
});

test("Finnhub isolates accounts and accepts quotes when market status fails", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push(url);
    const token = init.headers["X-Finnhub-Token"];
    assert.ok(["key-one", "key-two"].includes(token));
    assert.equal(init.redirect, "error");
    assert.ok(!url.href.includes(token));
    if (url.pathname.endsWith("market-status")) return new Response(null, {status: 403});
    return Response.json({ c: token === "key-one" ? 110 : 120, pc: 100 });
  });
  const quotes = await Promise.all(["key-one", "key-one", "key-two"].map(key => getQuote("US", "finnhub", key)));
  assert.deepEqual(quotes.map(q => q.quote.changePercent), [10, 10, 20]);
  assert.equal(quotes[0].statusText, "UNKNOWN");
  assert.equal(requests.length, 4);
});

test("Finnhub D uses the last trading date even on weekends and M excludes earlier closes", async t => {
  const seconds = iso => Date.parse(iso) / 1000;
  const timestamp = seconds("2024-05-31T20:00Z");
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(Number(url.searchParams.get("to")), timestamp);
    if (url.searchParams.get("resolution") === "5") {
      return Response.json({t: [timestamp - 86400, timestamp - 3600, timestamp], c: [50, 101, 102]});
    }
    return Response.json({ t: [seconds("2024-04-29"), seconds("2024-04-30"), seconds("2024-05-31")], c: [80, 90, 102] });
  });
  const quote = {timestamp, price: 103, previousClose: 100};
  const day = await getSeries("US", "finnhub", "day", quote, "example");
  assert.deepEqual(day.points, [100, 101, 103]);
  const month = await getSeries("US", "finnhub", "month", quote, "example");
  assert.deepEqual(month.points, [80, 90, 103]);
  assert.equal(periodStart(seconds("2024-02-29"), 12), seconds("2023-02-28"));
});

test("SVG escapes labels, preserves small prices and handles flat charts", () => {
  const input = { symbol: "A<&B", view: 1, quoteResult: {quote: {price: 0.00052, changePercent: 0}} };
  const svg = buildTileSvg(input);
  assert.match(svg, /A&lt;&amp;B/);
  assert.match(svg, /0\.00052/);
  const chart = buildTileSvg({...input, view: 3, series: { points: [5,5], basePrice: 5, changePercent: 0 }});
  assert.doesNotMatch(chart, /NaN|Infinity|undefined/);
  assert.match(chart, /polyline/);
});
