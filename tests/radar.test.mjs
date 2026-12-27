import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateRadar, universe } from "../src/api/radar.ts";
import { adjustedCloses } from "../src/api/providers.ts";

const now = Date.parse("2026-06-23T12:00Z");
const days = Array.from({length: 21}, (_, i) => new Date(now - (21-i) * 86400000).toISOString().slice(0,10));
function history(last) {
  return Object.fromEntries(universe.map(symbol => [symbol,
    new Map(days.map((d, i) => [d, i === 20 ? last[symbol] ?? 100 : 100]))]));
}

test("relative performance uses growth ratios and equal-weight baskets", () => {
  const mixed = calculateRadar(history({ SPY: 110, GLD: 105, XLY: 115, XLP: 103, RSP: 90 }), now);
  assert.ok(Math.abs(mixed.long.gold - (110/105 - 1)*100) < 1e-9);
  assert.ok(Math.abs(mixed.long.sectors - (105/101 - 1)*100) < 1e-9);
  assert.equal(mixed.long.state, "ON");
  assert.ok(mixed.long.equal < 0);
});

test("risk-off, weak and conflicting signals remain distinct", () => {
  assert.equal(calculateRadar(history({SPY: 90, XLP: 103}), now).short.state, "OFF");
  assert.equal(calculateRadar(history({SPY: 110, GLD: 112, XLY: 110}), now).short.state, "MIX");
  assert.equal(calculateRadar(history({SPY: 100.1, XLY: 110}), now).short.state, "MIX");
  const flip = history({SPY: 104, XLY: 110});
  flip.SPY.set(days[15], 108);
  flip.XLY.set(days[15], 118);
  const result = calculateRadar(flip, now);
  assert.equal(result.short.state, "OFF");
  assert.equal(result.long.state, "ON");
});

test("stale or misaligned series cannot produce a reading", () => {
  const data = history({});
  assert.throws(() => calculateRadar(data, now + 7 * 86400000), /STALE/);
  data.GLD.delete(days[15]);
  assert.throws(() => calculateRadar(data, now), /NO DATA/);
});

test("ignore unfinished sessions and use adjusted prices", async t => {
  const start = Math.floor(now / 1000);
  t.mock.method(Date, "now", () => now + 10000);
  t.mock.method(globalThis, "fetch", async () => Response.json({chart:{result:[{
    timestamp: [start - 86400, start],
    meta: { currentTradingPeriod: { regular: { start, end: start + 3600 } } },
    indicators: {adjclose:[{adjclose:[102, 99]}], quote:[{close:[120,90]}]}
  }]}}));
  assert.deepEqual([...await adjustedCloses("GLD")], [["2026-06-22", 102]]);
});
