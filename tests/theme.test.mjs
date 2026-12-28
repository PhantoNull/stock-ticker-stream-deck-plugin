import test from "node:test";
import assert from "node:assert/strict";
import { palettes, themeOf, themes } from "../src/render/style.ts";
import { tile, card, candles } from "../src/render/desk.ts";
import { buildMessageSvg, buildTileSvg } from "../src/render/tiles.ts";
import { radarSvg } from "../src/render/radar.ts";
import { wallImages } from "../src/render/wall.ts";
import { instruments, options } from "../src/api/wall.ts";

test("the four views, warnings, gauges and chart slices use the saved palette", () => {
  const date = "2026-03-16";
  const line = { points:[1, 1.02, .97], change:-3, close:97 };
  const lines = new Map([["SPY",line], ...instruments.map(([s]) => [s,line])]);
  const quoteResult = {quote:{price:97, changePercent:-3},statusText:"PRE"};
  const bars = [{low:3, high:10, open:8, close:5, volume:100}];
  for (const t of themes) {
    const p = palettes[t];
    const frames = [
      ...wallImages(options({focus:"XLK"}), 3, 14, {lines, date, errors:new Map()}, t),
      ...candles(bars, 3, 2, t),
      tile({...card("TREND","40","-1%", "down"), gauge:40}, t),
      tile(card("XLK","-3%","Tech","down",line.points), t),
      radarSvg({short:-3,long:1,date},5,t),
      buildTileSvg({symbol:"SPY",view:1,quoteResult}, t),
      buildTileSvg({symbol:"SPY",view:3,quoteResult,series:{...line,basePrice:1,changePercent:-3}}, t)
    ];
    for (const svg of frames) {
      assert.ok(svg.includes(p.base) && svg.includes(p.down), t);
      assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
      if (t === "Mono") {
        for (const [hex] of svg.matchAll(/#[0-9A-F]{6}/gi)) {
          assert.equal(new Set(hex.slice(1).match(/../g)).size, 1, hex);
        }
      }
    }
    assert.ok(buildMessageSvg("XLK","OFFLINE",t).includes(p.gold));
    assert.ok(wallImages(options({}),1,1,{date,lines:new Map(),errors:new Map()},t)[0].includes(p.gold));
  }
  for (const bad of [null, "__proto__", "", 27]) assert.equal(themeOf(bad), "Night");
});
