import { writeFileSync } from "node:fs";
import { instruments, options, trend } from "../src/api/wall.ts";
import { wallImages } from "../src/render/wall.ts";

// Deterministic synthetic prices. Use the same geometry and paths as the plugin.
const days = Array.from({length: 21}, (_, i) => String(i));
const returns = [3.63, 5.84, 3.13, 4.77, 2.45, 1.21, -2.94, 0.21, -4.01, -1.32, -2.45, 0.84];
const lines = new Map(returns.map((change, i) => {
  const close = new Map(days.map((date, n) => {
    const t = n/20;
    const wave = 1.28 * Math.sin(9*t+i) + Math.cos(24*t+i*1.7) + .61*Math.sin(n*4.2 + i);
    return [date, 100 + change*t + wave*Math.sin(t*Math.PI)];
  }));
  return [i ? instruments[i-1][0] : "SPY", trend(days, close)];
}));
const tiles = wallImages(options({}), 3, 14, {lines, errors: new Map(), date:"2026-03-16"});
const body = tiles.map((tile, i) => {
  const position = i < 10 ? i : i + 1;
  const x = 20 + position % 5 * 164;
  const y = 20 + Math.floor(position / 5) * 164;
  const svg = tile.replaceAll(/(shade|wash|heat)/g, "$1"+i);
  return `<g transform="translate(${x} ${y})"><rect x="-4" y="-4" width="152" height="152" rx="19" fill="#06080D"/>
<clipPath id="w${i}"><rect width="144" height="144" rx="16"/></clipPath><g clip-path="url(#w${i})">${svg}</g></g>`;
});
writeFileSync("docs/market-wall.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="512" viewBox="0 0 840 512">
<rect width="840" height="512" rx="26" fill="#1C2029"/>
<rect x="16" y="344" width="152" height="152" rx="19" fill="#0C0D11"/>
<path d="M104 397L81 420L104 443" fill="none" stroke="#E1ECFF" stroke-linecap="round" stroke-linejoin="round" stroke-width="8"/>
${body.join("\n")}</svg>\n`);
