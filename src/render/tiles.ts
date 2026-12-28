import type { QuoteResult, Series } from "../api/providers.ts";

import { background, palettes, sparkline, text, wrap, type Theme } from "./style.ts";

const labels = ["", "", "D", "M", "Y"];

export function buildTileSvg(input: {
  symbol: string;
  view: number;
  quoteResult: QuoteResult;
  series?: Series;
  warning?: string;
}, theme: Theme = "Night"): string {
  const { symbol, view, quoteResult, series } = input;
  const { quote, statusText } = quoteResult;
  const change = series?.changePercent ?? quote.changePercent;
  const colors = palettes[theme];
  const accent = change > 0 ? colors.up : change < 0 ? colors.down : colors.blue;
  const price = formatPrice(quote.price);
  const percent = (change > 0 ? "+" : "") + change.toFixed(Math.abs(change) >= 100 ? 1 : 2) + "%";
  const badge = series
    ? `<rect x="76" y="4" width="20" height="19" rx="5" fill="${colors.blue}" fill-opacity=".2"/>` +
      text(labels[view], 18, 14, colors.blue, 86)
    : statusIcon(statusText, theme);
  const chars = Array.from(symbol.replace(/\s+/g, " ").trim());
  const title = chars.length > 10 ? chars.slice(0, 9).join("") + "…" : chars.join("");
  const heading = text(title, 20, 17, "#FFFFFF", 39, "middle", 68);
  const body = series
    ? text(price, 44, 22) + text(percent, 62, 18, accent) +
      sparkline(simplify(series.points), accent, theme, series.basePrice)
    : (input.warning ? text(labels[view] + " · " + input.warning, 36, 12, colors.gold) :
      `<path d="M6 30 H94" stroke="${colors.muted}" stroke-opacity=".25"/>`) +
      text(price, 62, 26) + text(percent, 89, 21, accent);
  return wrap(background(theme) + heading + badge + body);
}

export function buildMessageSvg(symbol: string, message: string, theme: Theme = "Night"): string {
  const { gold } = palettes[theme];
  return wrap(background(theme) + text(symbol, 20, 17) + text("!", 49, 23, gold) + text(message, 78, 18, gold));
}

function statusIcon(status: QuoteResult["statusText"], theme: Theme): string {
  const { up, gold, muted } = palettes[theme];
  switch (status) {
    case "OPEN": return `<circle cx="87" cy="13" r="5" fill="${up}"/>`;
    case "PRE": return `<g stroke="${gold}" fill="none" stroke-width="2"><circle cx="87" cy="13" r="7"/><path d="M87 8 V13 L91 15"/></g>`;
    case "POST": return `<path d="M89 5 A8 8 0 1 0 95 17 A9 9 0 0 1 89 5" fill="${muted}"/>`;
    case "UNKNOWN": return "";
  }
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

function formatPrice(price: number): string {
  if (price < 0.0001 || price >= 1e9) return price.toExponential(2);
  if (price < 1) return price.toPrecision(4);
  if (price < 10) return price.toFixed(4).replace(/(\.\d{2}\d*?)0+$/, "$1");
  return price.toFixed(2);
}
