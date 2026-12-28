import test from "node:test";
import assert from "node:assert/strict";
import {layout, options, snapshot, tap, trend, instruments} from "../src/api/wall.ts";
import {palettes} from "../src/render/style.ts";
import {wallImages} from "../src/render/wall.ts";

test("the panorama never spans gaps, different rows or a navigation key", () => {
  const tiles = Array.from({length:15}, (_, i) => ({row:Math.floor(i/5), column:i%5})).filter((_,i)=>i!==10).reverse();
  const {keys,width} = layout(tiles,false);
  assert.equal(width,3);
  assert.equal(keys.length - width,11);
  assert.equal(layout(tiles,true).width,5);
  assert.equal(layout(keys.filter(k=>k.column!==2),true).width,2);
  assert.deepEqual(layout([],true),{keys:[],width:0});
  assert.equal(layout([{column:2,row:0},{column:3,row:1}],true).width,1);
});

test("period, comparison and sector selection are independent; unknown symbols stay off the wire", () => {
  const start = options({focus:"<bad>",days:11,relative:1,wide:"yes"});
  assert.deepEqual(start, {focus:"SPY",days:20,relative:false,wide:false});
  assert.equal(tap(start,1,0).days,40);
  const xlk = tap(start,3,3);
  assert.equal(xlk.focus,"XLK");
  assert.deepEqual(tap(xlk,3,3),start);
  assert.deepEqual(tap(xlk,3,1),start);
  assert.equal(tap(xlk,3,2).relative,true);
  assert.equal(tap(start,3,13).focus,"XLRE");
});

test("relative performance uses ratios, with identical dates and adjusted closes", () => {
  const prices = new Map([["a",100],["b",110]]);
  const spy = new Map([["a",200],["b",250]]);
  const line = trend(["a","b"],prices,spy);
  assert.ok(Math.abs(line.change + 12) < 1e-8);
  assert.equal(line.close,110);
  assert.throws(()=>trend(["a","c"],prices,spy), /NO DATA/);
  assert.throws(()=>trend(["a","b"],prices,new Map([["a",0],["b",1]])), /NO DATA/);
});

test("a missing sector is isolated and never counted as a loser", async t => {
  const now = Date.parse("2026-03-05T22:00Z");
  t.mock.method(Date, "now", () => now);
  const requested = [];
  t.mock.method(globalThis,"fetch",async url => {
    const symbol = url.pathname.split("/").at(-1);
    requested.push(symbol);
    if (symbol === "XLC") return new Response(null, {status:429});
    const timestamp = Array.from({length:21},(_,i)=>now/1000 - 7200 - (20-i)*86400);
    return Response.json({chart:{result:[{
      meta:{currentTradingPeriod:{regular:{start:now/1000-18000,end:now/1000-3600}}},
      timestamp, indicators:{adjclose:[{adjclose:timestamp.map(()=>100)}]}
    }]}});
  });
  const settings = options({focus:"XLK"});
  const data = await snapshot(settings,2);
  assert.deepEqual(requested.sort(),["SPY","XLC","XLK"]);
  const frames = wallImages(settings,3,5,data);
  assert.match(frames[0],/>XLK</);
  assert.match(frames[1],/PARTIAL/);
  assert.ok(frames[3].includes('stroke="' + palettes.Night.gold + '"'));
  assert.match(frames[4],/LIMIT/);
  assert.ok(frames.every(s=>!/NaN|Infinity|undefined/.test(s)));
  const paths = frames.slice(0,3).map(s=>s.match(/<polyline points="([^"]+)"/)[1]);
  assert.equal(new Set(paths).size,1);
});

test("all eleven sector tiles share a time window and stable positions", () => {
  const line = {points:[1,1.1],change:10,close:110};
  const lines = new Map([["SPY",line], ...instruments.map(([s])=>[s,line])]);
  const frames = wallImages(options({relative:true}),3,14,{lines,date:"2026-03-05",errors:new Map()});
  assert.match(frames[1],/>11\/11</);
  assert.match(frames[1],/BEAT SPY/);
  assert.match(frames[2],/translate\(-200 0\)/);
  assert.equal(new Set(frames).size,14);
  assert.ok(frames[13].includes("XLRE"));
});
