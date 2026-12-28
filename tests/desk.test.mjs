import test from "node:test";
import assert from "node:assert/strict";
import { configure, defaults, describeConfig } from "../src/api/desk-config.ts";
import { earningsInfo, parseFlows, releases } from "../src/api/briefing.ts";
import { rotation, health, sectors, technical, portfolio } from "../src/api/research.ts";
import { candles, tile, themes, card } from "../src/render/desk.ts";
import { initial, chartKeys, page, countdown } from "../src/render/pages.ts";

const now = Date.parse("2026-03-16T22:00Z");
const bars = Array.from({ length: 400 }, (_, i) => ({
  date: new Date(now - (399 - i) * 86400000).toISOString().slice(0, 10),
  open: 100,
  close: i === 399 ? 110 : 100,
  low: 99,
  high: i === 399 ? 112 : 101,
  volume: 0
}));

test("rotation uses two non-overlapping 5-session windows", () => {
  for (const [end, prev, state] of [
    [104, 101, "Leading"],
    [104, 103, "Weakening"],
    [96, 94, "Improving"],
    [96, 100, "Lagging"]
  ]) {
    const a = Array(21).fill(100);
    a[15] = prev;
    a[20] = end;
    assert.equal(rotation(a).state, state);
  }
});

test("health is bounded and missing sector data suppresses the composite", () => {
  const data = Object.fromEntries(
    ["SPY", ...sectors, "HYG", "IEF", "^VIX", "^VIX3M"].map((s) => [
      s,
      new Map(bars.map((b) => [b.date, b.close]))
    ])
  );
  const h = health(data, now);
  assert.deepEqual(h.parts, [100, 100, 50, 50]);
  assert.equal(h.score, 75);
  data.XLK.delete(bars.at(-3).date);
  assert.throws(() => health(data, now), /NO DATA/);
});

test("alerts cross once on completed bars and require adequate history", () => {
  const result = technical(bars, "ABC", 3);
  assert.deepEqual(
    result.signals.map((s) => s.message),
    ["+10.00%", "MA50 UP", "MA200 UP", "52W HIGH"]
  );
  assert.equal(technical(bars.slice(-10), "ABC", 12).signals.length, 0);
  assert.equal(technical([...bars, { ...bars.at(-1), date: "2026-03-17" }], "ABC", 3).signals.length, 0);
});

test("private positions, strict validation, common dates and long-only P/L", async () => {
  const c = configure(defaults, "positions", "ABC, 2, 95, TECH\nXYZ, 1, 120, TECH");
  assert.equal(describeConfig(c, false).positions, "");
  assert.ok(describeConfig(c, true).positions.includes("ABC"));
  const p = portfolio(c.positions, { ABC: bars, XYZ: bars });
  assert.equal(p.day, 30);
  assert.equal(p.profit, 20);
  assert.equal(p.value, 330);
  assert.equal(p.entries[0].symbol, "ABC");
  assert.deepEqual(p.groups, [["TECH", 100]]);
  assert.throws(() => portfolio(c.positions, { ABC: bars, XYZ: bars.slice(0, -1) }), /DATES/);
  const hidden = await page(c, { ...initial(), view: "Portfolio" }, [], false);
  assert.doesNotMatch(JSON.stringify(hidden), /ABC|XYZ/);
  for (const [field, input] of [
    ["watch", "../test"],
    ["positions", "ABC,-1,50"],
    ["positions", "ABC,1,1\nABC,2,2"],
    ["limits", "0,100"],
    ["flows", "GLD,2025-02-31,25"]
  ]) {
    assert.throws(() => configure(c, field, input));
  }
  assert.equal(configure(c, "flows", "IBIT,2025-01-15,-80").flows[0].millions, -80);
});

test("official schedules resolve US and EU DST independently and ignore non-policy meetings", () => {
  assert.equal(
    releases("NFP", "Reference Month Release Date Release Time April 2026 May 08, 2026 08:30 AM")[0],
    Date.parse("2026-05-08T12:30Z")
  );
  const html =
    "2027 FOMC Meetings<div class='fomc-meeting__month'><strong>January</strong></div><div class='fomc-meeting__date'>26-27</div>";
  assert.equal(releases("FOMC", html)[0], Date.parse("2027-01-27T19:00Z"));
  const ecb =
    "04/02/2027</dt><dd>Governing Council of the ECB: monetary policy meeting (Day 2)<br>24/02/2027</dt><dd>Governing Council of the ECB: non-monetary policy meeting";
  assert.deepEqual(releases("ECB", ecb), [Date.parse("2027-02-04T13:15Z")]);
  assert.equal(countdown(now + 3660000, now), "1h 1m");
  assert.deepEqual(earningsInfo('"earningsDate":[{"raw":1801170000,"fmt":"2027-01-28"}]').next, "2027-01-28");
});

test("ICI estimates preserve signs, units and weekly order", () => {
  const rows = ["Total", "Equity", "Domestic", "World", "Bond", "Taxable", "Municipal", "Commodity", "Hybrid"];
  const html =
    "ETF Estimated Net Issuance Millions of dollars<table><tr>2/18/2026 2/11/2026</tr>" +
    rows.map((s) => "<tr><td>" + s + "</td><td>-1,020</td><td>12</td></tr>").join("") +
    "</table>";
  assert.deepEqual(parseFlows(html).values[0], [-1020, 12]);
  assert.throws(() => parseFlows(html.replace("Total", "Other")), /NO DATA/);
  assert.throws(() => parseFlows(html.replace("Millions", "Billions")), /NO DATA/);
});

test("charts split into the intended physical cells, even with no volume", () => {
  for (const [shape, count] of [6, 4, 5].entries()) {
    const keys = chartKeys(bars, "SPY", { ...initial(), shape }, defaults, true);
    assert.equal(keys.length, 14);
    assert.equal(keys.filter((k) => k.svg).length, count);
    assert.equal(keys[13].cmd, "Home");
    assert.ok(!JSON.stringify(keys).includes("NaN"));
  }
  for (const t of themes) {
    assert.equal(candles(bars, 3, 2, t).length, 6);
    assert.ok(tile(card("<script>", "&"), t).includes("&lt;script&gt;"));
  }
});
