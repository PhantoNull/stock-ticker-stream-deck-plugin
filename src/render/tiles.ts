import type { QuoteResult, Series } from "../api/providers.ts";

const labels = ["", "", "D", "M", "Y"];

export function buildTileSvg(input: {
  symbol: string;
  view: number;
  quoteResult: QuoteResult;
  series?: Series;
  warning?: string;
}): string {
  const { symbol, view, quoteResult, series } = input;
  const { quote, statusText } = quoteResult;
  const change = series?.changePercent ?? quote.changePercent;
  const accent = change > 0 ? "#58E89B" : change < 0 ? "#FF7883" : "#BED1E2";
  const price = formatPrice(quote.price);
  const percent = (change > 0 ? "+" : "") + change.toFixed(Math.abs(change) >= 100 ? 1 : 2) + "%";
  const badge = series
    ? '<rect x="77" y="4" width="19" height="18" rx="5" fill="#2E4052"/>' +
      text(labels[view], 86.5, 18, 14, "#F1F5FC", "middle")
    : statusIcon(statusText);
  const body = series
    ? text(price, 6, 41, fit(price, 22, 88)) +
      text(percent, 6, 60, fit(percent, 18, 88), accent) + chart(series, accent)
    : (input.warning ? text(labels[view] + " · " + input.warning, 6, 35, 11, "#FFD27A") :
      '<path d="M6 29 H94" stroke="#BECDE6" stroke-opacity=".25"/>') +
      text(price, 6, 62, fit(price, 28, 88)) +
      text(percent, 6, 87, fit(percent, 21, 88), accent);
  return frame(symbol, accent, badge + body);
}

export function buildMessageSvg(symbol: string, message: string): string {
  const accent = "#FFD27A";
  return frame(symbol, accent,
    text("!", 94, 19, 18, accent, "end") + text(message, 6, 61, fit(message, 18, 88), accent));
}

function frame(symbol: string, accent: string, content: string): string {
  const chars = Array.from(symbol.replace(/\s+/g, " ").replace(/[\x00-\x1f]/g, ""));
  let title = chars.join("");
  if (fit(title, 18, 67) < 10) {
    const short = chars.slice(0, 10);
    while (fit(short.join("") + "…", 18, 67) < 10) short.pop();
    title = short.join("") + "…";
  }
  return `<svg width="144" height="144" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="${accent}" stop-opacity="0"/><stop offset="1" stop-color="${accent}" stop-opacity=".16"/>
</linearGradient></defs>
<rect width="100" height="100" fill="#060D14"/>
<rect width="100" height="100" fill="url(#shade)"/>
${text(title, 6, 19, fit(title, 18, 67))}
${content}
</svg>`;
}

function chart(series: Series, accent: string): string {
  const { basePrice } = series;
  const points = simplify(series.points);
  const low = Math.min(...points);
  const high = Math.max(...points);
  const y = (value: number) => high === low ? "80" : (95 - (value - low) / (high - low) * 30).toFixed(2);
  const line = points.map((value, index) =>
    `${(4 + index * 92 / (points.length - 1)).toFixed(2)},${y(value)}`).join(" ");
  return `<polygon points="${line} 96,100 4,100" fill="${accent}" fill-opacity=".12"/>
<path d="M4 ${y(basePrice)} H96" stroke="#B0BAC7" stroke-width="1.2" stroke-dasharray="4 3"/>
<polyline points="${line}" fill="none" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="96" cy="${y(points.at(-1)!)}" r="2.7" fill="${accent}"/>`;
}

function statusIcon(status: QuoteResult["statusText"]): string {
  switch (status) {
    case "OPEN": return '<circle cx="87" cy="13" r="5" fill="#FFBD54"/>';
    case "PRE": return '<g stroke="#FFBD54" fill="none" stroke-width="2"><circle cx="87" cy="13" r="7"/><path d="M87 8 V13 L91 15"/></g>';
    case "POST": return '<path d="M89 5 A8 8 0 1 0 95 17 A9 9 0 0 1 89 5" fill="#DAE6F2"/>';
    case "UNKNOWN": return "";
  }
}

function text(value: string, x: number, y: number, size: number, color = "#F5F9FF", anchor = "start"): string {
  const escaped = value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Arial, sans-serif" font-weight="700" font-size="${size}" fill="${color}">${escaped}</text>`;
}

// Keep the extremes in each group in time order, including the opening and latest values.
function simplify(prices: number[]): number[] {
  if (prices.length <= 60) return prices;
  const result = [prices[0]];
  const step = (prices.length - 2) / 28;
  for (let i = 0; i < 28; i++) {
    const group = prices.slice(1 + Math.floor(i * step), 1 + Math.floor((i + 1) * step));
    const low = Math.min(...group);
    const high = Math.max(...group);
    if (group.indexOf(low) < group.indexOf(high)) result.push(low, high);
    else result.push(high, low);
  }
  result.push(prices.at(-1)!);
  return result;
}

function fit(value: string, max: number, width: number): number {
  let units = 0;
  for (const char of value) {
    if (/[0-9+=-]/.test(char)) units += .59;
    else if (/[. I]/.test(char)) units += .31;
    else if (/[A-HJ-LN-VXYZ]/.test(char)) units += .76;
    else units += 1;
  }
  return Math.min(max, Math.floor(width / units));
}

function formatPrice(price: number): string {
  if (price < 0.0001 || price >= 1e9) return price.toExponential(2);
  if (price < 1) return price.toPrecision(4);
  if (price < 10) return price.toFixed(4).replace(/(\.\d{2}\d*?)0+$/, "$1");
  return price.toFixed(2);
}
