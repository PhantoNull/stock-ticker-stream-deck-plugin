import { writeFileSync } from "node:fs";
import { buildMessageSvg, buildTileSvg } from "../src/render/tiles.ts";

// Synthetic prices only. Render with the same SVG code that runs on device.
const samples = [
  ["AAPL", 214.54, 1.83, 1, "OPEN"],
  ["NVDA", 141.20, -2.14, 2],
  ["SPY", 615.06, 4.98, 3],
  ["MSFT", 480.12, 27.53, 4],
  ["EURUSD=X", 1.0875, -0.34, 1, "PRE"],
  ["BTC-USD", 108326.12, 2.44, 1, "POST"],
  ["BRK-B", 509.25, 0, 3],
  ["XLK", 261.10, -7.32, 4]
];

function sample([symbol, price, changePercent, view, statusText], seed) {
  const basePrice = price / (1 + changePercent / 100);
  const points = Array.from({length: [0, 0, 78, 22, 251][view]}, (_, i) => i);
  for (let i = 0; i < points.length; i++) {
    const x = i / (points.length - 1);
    const noise = (Math.sin(x * 8 + seed) + Math.cos(x * 31) * .5 + Math.sin(i * 4) * .45) * Math.sin(Math.PI * x);
    points[i] = basePrice + (price - basePrice) * x + noise * price * .013;
  }
  return buildTileSvg({
    symbol, view, quoteResult: { quote: {price, changePercent}, statusText },
    series: view > 1 ? {points, basePrice, changePercent} : undefined
  });
}

const tiles = samples.map(sample);
if (process.argv.includes("--debug")) {
  tiles.push(buildMessageSvg("SAMPLE", "API KEY"), buildMessageSvg("SAMPLE", "NO DATA"),
    sample(["WWWWWWWW", 0.00123, -145.23, 1, "PRE"], 0),
    buildTileSvg({symbol: "AAPL", view: 3, warning: "ACCESS", quoteResult: {quote: {price: 123, changePercent: 1}}}));
}
const height = 20 + Math.ceil(tiles.length / 4) * 164;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="676" height="${height}" viewBox="0 0 676 ${height}">
<rect width="100%" height="100%" rx="24" fill="#1A202B"/>
${tiles.map((tile, i) => {
  const x = 20 + i % 4 * 164;
  const y = 20 + Math.floor(i / 4) * 164;
  return `<g transform="translate(${x} ${y})">
<rect x="-4" y="-4" width="152" height="152" rx="18" fill="#080B10"/>
<clipPath id="key${i}"><rect width="144" height="144" rx="15"/></clipPath>
<g clip-path="url(#key${i})">${tile.replaceAll("shade", "shade" + i)}</g></g>`;
}).join("\n")}
</svg>\n`;
writeFileSync(process.argv.includes("--debug") ? "release/debug.svg" : "docs/tiles.svg", svg);
