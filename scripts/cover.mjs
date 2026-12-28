import { writeFileSync, mkdirSync } from "node:fs";
import { chartKeys, initial } from "../src/render/pages.ts";
import { tile } from "../src/render/desk.ts";
import { defaults } from "../src/api/desk-config.ts";

// Synthetic OHLC sequence rendered by the same code as the installed keys.
const closes = [
  100, 103, 101, 105, 107, 104, 108, 109, 106, 108, 105, 104, 107, 110, 113, 109, 108, 111, 113, 116, 115
];
const bars = Array.from({ length: 220 }, (_, i) => {
  const j = i - 199;
  const close = closes[j] ?? 95 + Math.sin(i / 10) * 4 + i / 60;
  const open = (closes[j - 1] ?? close + 0.7) + Math.sin(i * 3) * 0.65;
  return {
    close,
    open,
    high: Math.max(open, close) + 0.6 + Math.abs(Math.sin(i) * 1.6),
    low: Math.min(open, close) - 0.7 - Math.abs(Math.cos(i) * 1.3),
    volume: (3 + 2 * Math.cos(i * 5) + (i % 3)) * 1e6,
    date: "2026-03-16"
  };
});
const keys = chartKeys(bars, "SPY", initial(), defaults, true).map((k) => tile(k, "Night"));
keys.splice(
  10,
  0,
  '<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144"><rect width="100%" height="100%" fill="#030609"/><path d="M88 43L57 73L88 102" fill="none" stroke="#E7EAEC" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>'
);
mkdirSync("release", { recursive: true });
writeFileSync(
  "release/cover.html",
  `<!doctype html>
<meta charset="UTF-8">
<style>
*{box-sizing:border-box}
body{margin:0;width:1280px;height:560px;overflow:hidden;background:linear-gradient(123deg,#f6f5f0 8%,#e0e1dc 62%,#bdc1bb);color:#161a1c;font-family:Arial,sans-serif}
main{position:absolute;top:137px;left:77px}
.mark{width:63px;height:49px;display:flex;align-items:end;gap:6px;transform:skewX(-11deg);margin:0 0 23px 10px}
.mark b{background:#007a60;width:14px;height:49%}
.mark b:nth-child(2){height:100%}.mark b:last-child{height:74%}
h1{font-size:122px;letter-spacing:-9px;margin:0 0 7px -5px;line-height:.98}
p{font-size:45px;letter-spacing:-2.3px;margin:0}
.device{position:absolute;left:578px;top:70px;transform:perspective(1600px) rotateX(10deg) rotateZ(-6deg);width:624px;height:412px;padding:44px 38px 35px;border-radius:48px;
background:linear-gradient(145deg,#45484b,#25272a 50%,#1e2022);
box-shadow:inset 1px 2px 2px #b1b1b1,inset 2px 3px 4px #151719,inset -2px -2px 3px #000,inset 0 0 0 5px #292b2e,0 3px 0 #111,0 9px 0 #252525,0 13px 0 #131417,0 22px 10px #0005,0 33px 40px #0005,14px 50px 70px #0003}
.device:before{content:"";position:absolute;inset:8px;border-radius:40px;border:1px solid #131416;box-shadow:inset 1px 1px 1px #fff3,0 1px 1px #fff2}
.cable{position:absolute;width:18px;height:130px;left:879px;top:-40px;background:linear-gradient(90deg,#18191b,#424347 31%,#111315);transform:rotate(-6deg);box-shadow:9px 4px 8px #0004}
.cable:after{content:"";position:absolute;bottom:0;left:-9px;width:36px;height:47px;border-radius:6px;background:linear-gradient(90deg,#171719,#3f4146 15%,#26292b 70%,#18191d)}
.grid{position:relative;display:grid;grid-template-columns:repeat(5,100px);gap:12px}
.key{padding:7px;position:relative;width:100px;height:100px;border-radius:20px;background:#06080b;
box-shadow:0 1px 1px #ffffff38,0 -1px 3px #0009,inset 2px 3px 5px black}
img{display:block;width:86px;height:86px;border-radius:14px;box-shadow:0 0 0 2px #181d21,0 0 0 3px #000,0 -1px 2px 4px #9995,0 4px 3px 3px #000}
.key:after{content:"";position:absolute;inset:5px;border-radius:16px;box-shadow:inset 0 2px 2px #ffffff47,inset 0 -2px 3px #fff2;background:linear-gradient(147deg,#ffffff10,transparent 58%)}
</style>
<main><div class="mark"><b></b><b></b><b></b></div><h1>Stocks</h1><p>for Stream Deck</p></main>
<div class="cable"></div><div class="device"><div class="grid">${keys.map((s) => '<div class="key"><img src="data:image/svg+xml;base64,' + Buffer.from(s).toString("base64") + '"></div>').join("")}</div></div>`
);
