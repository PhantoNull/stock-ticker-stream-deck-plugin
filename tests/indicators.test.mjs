import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getReading, radarViews, ratioReading, spreadReading } from "../src/api/radar.ts";
import { parseHighYield } from "../src/api/providers.ts";
import { palettes } from "../src/render/style.ts";
import { radarSvg } from "../src/render/radar.ts";

const now = Date.parse("2026-03-05T22:00Z");
const days = Array.from({length: 21}, (_, i) =>
  new Date(now - (20 - i) * 86400000).toISOString().slice(0, 10));
const prices = (end = 100) => new Map(days.map((day, i) => [day, i === 20 ? end : 100]));

test("ratios align to the equity calendar and never pair mismatched closing dates", () => {
  const equity = prices();
  const near = prices(15);
  const far = prices(20);
  near.set(days[15], 18);
  far.set(days[15], 20);
  near.set("2026-03-06", 120);
  const reading = ratioReading(equity, near, far, now);
  assert.equal(reading.level, .75);
  assert.equal(reading.date, days[20]);
  assert.ok(Math.abs(reading.short - (.75/.90-1)*100) < 1e-8);
  assert.equal(reading.long, -25);
  far.delete(days[15]);
  assert.throws(() => ratioReading(equity, near, far, now), /NO DATA/);
  assert.throws(() => ratioReading(equity, near, equity, now + 6*86400000), /STALE/);
});

test("FRED parser handles missing releases, weekends, units and invalid data", () => {
  const source = ["observation_date,BAMLH0A0HYM2", "2026-01-30,3.55", "2026-01-31,3.60",
    "2026-02-02,.", "2026-02-03,3.71", "2026-02-30,3.1", "2026-02-04,"].join("\r\n");
  assert.deepEqual([...parseHighYield(source)], [["2026-01-30",355],["2026-02-03",371]]);
  assert.throws(() => parseHighYield("<html>error</html>"), /NO DATA/);
  assert.throws(() => parseHighYield("observation_date,OTHER\n2026-01-30,5"), /NO DATA/);
});

test("HY OAS uses basis point differences and its own reporting date", () => {
  const series = prices(355);
  series.set(days[15], 389);
  series.set(days[0], 377);
  const data = spreadReading(series, now + 86400000);
  assert.deepEqual(data, {date: days[20], level:355, short:-34, long:-22});
  const svg = radarSvg(data, 7);
  assert.match(svg, /355 bp/);
  assert.ok(svg.includes(palettes.Night.up + '">-34 bp'));
  assert.match(svg, /FRED · 05\/03/);
  assert.throws(() => spreadReading(series, now + 6*86400000), /STALE/);
});

test("volatility shows the current ratio and colors increasing pressure red", () => {
  const data = {date: days[20], level: 1.075, short: 2, long: -3};
  const svg = radarSvg(data, 6);
  assert.match(svg, />1\.075</);
  assert.ok(svg.includes(palettes.Night.down + '">+2.00%'));
  assert.ok(svg.includes(palettes.Night.up + '">-3.00%'));
  assert.ok(radarSvg(data, 11).includes(palettes.Night.up + '">+2.00%'));
});

test("all added pairs use the intended symbols and share cached requests even if FRED is down", async t => {
  t.mock.method(Date, "now", () => now);
  const calls = [];
  const end = {SPY:100, IWM:105, QQQ:110, "GC=F":200, "HG=F":110, HYG:104, IEF:102, "^VIX":15, "^VIX3M":20};
  t.mock.method(globalThis, "fetch", async url => {
    if (url.hostname === "fred.stlouisfed.org") return new Response(null, {status:503});
    const symbol = decodeURIComponent(url.pathname.split("/").at(-1));
    calls.push(symbol);
    return Response.json({chart: {result: [{
      meta: { currentTradingPeriod: { regular: { start: now/1000 - 7200, end: now/1000 - 3600 } } },
      timestamp: days.map(date => Date.parse(date + "T15:00Z")/1000),
      indicators: {adjclose:[{adjclose: [...prices(end[symbol]).values()]}]}
    }]}});
  });
  await assert.rejects(getReading("spread"), /OFFLINE/);
  const indicators = await Promise.all(["small","nasdaq","copper","credit","volatility"].map(getReading));
  assert.deepEqual(indicators.map(v => +v.long.toFixed(2)), [5,10,-45,1.96,-25]);
  assert.deepEqual(calls.sort(), Object.keys(end).sort());
});

test("inspector selection order matches all twelve persisted view numbers", () => {
  const source = readFileSync("com.exension.stocks.v2.sdPlugin/ui/radar.js", "utf8");
  const titles = [...source.matchAll(/\["([^"]+)", tr\(/g)].map(m => m[1]);
  assert.equal(titles.length, 12);
  assert.deepEqual(titles, radarViews.map(([name]) => name));
});
