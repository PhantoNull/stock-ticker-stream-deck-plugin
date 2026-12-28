import type { Bar } from "../api/providers.ts";

export const themes = ["Night", "OLED", "Mono", "Ocean"] as const;
export type Theme = (typeof themes)[number];
const palettes = {
  Night: ["#0A1120", "#153149", "#5FF4CD", "#FF829D", "#8FC5FF", "#FFCE72"],
  OLED: ["#000000", "#000000", "#5CF6B8", "#FF6D82", "#8ABEFF", "#FFD769"],
  Mono: ["#050505", "#272727", "#FFFFFF", "#C6C6C6", "#EEEEEE", "#DDDDDD"],
  Ocean: ["#071B33", "#163867", "#70E2FF", "#FFB05D", "#BDB0FF", "#F8E478"]
};
export type Tone = "up" | "down" | "blue" | "gold";
export type Card = {
  name: string;
  value: string;
  sub: string;
  tone: Tone;
  path?: number[];
  gauge?: number;
  svg?: string;
};
export function card(name: string, value: string, sub = "", tone: Tone = "blue", path?: number[]): Card {
  return { name, value, sub, tone, path };
}
export function tone(n: number): Tone {
  return n > 0 ? "up" : n < 0 ? "down" : "blue";
}
export function amount(n: number, d = 2) {
  return Math.abs(n) >= 1e9
    ? (n / 1e9).toFixed(2) + "B"
    : Math.abs(n) >= 1e6
      ? (n / 1e6).toFixed(2) + "M"
      : Math.abs(n) >= 10000
        ? (n / 1000).toFixed(2) + "K"
        : n.toFixed(d);
}
export const pct = (n: number) => (n > 0 ? "+" : "") + amount(n) + "%";
export const stamp = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);
function xml(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\x00-\x1f]/g, "");
}
function text(s: string, y: number, size: number, color: string, x = 50) {
  const width = [...s].reduce(
    (sum, c) => sum + (/[. :Iil|]/.test(c) ? 0.32 : /[MW%@]/.test(c) ? 0.95 : /[A-Z]/.test(c) ? 0.74 : 0.6),
    0
  );
  return `<text x="${x}" y="${y}" fill="${color}" text-anchor="middle" font-size="${Math.min(size, 90 / (width || 1)).toFixed(1)}">${xml(s)}</text>`;
}
const wrap = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 100 100"><g font-family="Arial,sans-serif" font-weight="700">${body}</g></svg>`;

export function tile(c: Card, theme: Theme) {
  if (c.svg) return c.svg;
  if (!c.name && !c.value) return wrap('<rect width="100" height="100" fill="#000"/>');
  const [base, shade, up, down, blue, gold] = palettes[theme];
  const color = { up, down, blue, gold }[c.tone];
  const background = `<defs><linearGradient id="t" x1="0%" x2="0%" y1="0%" y2="100%"><stop offset="0" stop-color="${shade}"/><stop offset="1" stop-color="${base}"/></linearGradient></defs><rect width="100" height="100" fill="url(#t)"/>`;
  let art = "";
  const chart = c.path && c.path.length > 1;
  if (chart) {
    const p = c.path!;
    const lo = Math.min(...p),
      hi = Math.max(...p);
    const y = (v: number) => (hi === lo ? 81 : 92 - (22 * (v - lo)) / (hi - lo));
    const points = p.map((v, i) => `${(6 + (i * 88) / (p.length - 1)).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
    art = `<path d="M5 ${y(p[0])}H95" stroke="${blue}" stroke-dasharray="3 4" opacity=".44"/><polygon points="${points} 94,100 6,100" fill="${color}" opacity=".13"/><polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="94" cy="${y(p.at(-1)!)}" r="3" fill="white"/>`;
  }
  if (c.gauge !== undefined) {
    const arc = (f: number, stroke: string) => {
      const angle = Math.PI * (1 + Math.max(0, Math.min(1, f)));
      return `<path d="M12 67 A38 38 0 0 1 ${50 + 38 * Math.cos(angle)} ${67 + 38 * Math.sin(angle)}" fill="none" stroke="${stroke}" stroke-width="7" stroke-linecap="round"/>`;
    };
    return wrap(
      background +
        text(c.name, 18, 16, "#FFFFFF") +
        arc(1, "#465464") +
        (c.gauge ? arc(c.gauge / 100, color) : "") +
        text(c.value, 70, 29, color) +
        text(c.sub, 91, 14, "#FFFFFF")
    );
  }
  if (!chart) art = `<rect x="34" y="71" width="32" height="3" rx="1.5" fill="${color}"/>`;
  return wrap(
    background +
      text(c.name, 20, 17, "#FFFFFF") +
      text(c.value, chart ? 44 : 56, chart ? 22 : 26, color) +
      text(c.sub, chart ? 61 : 92, 14, theme === "Mono" ? "#EEEEEE" : "#D7E4EF") +
      art
  );
}

// Render one shared candle/volume canvas. Each key gets a translated viewport.
export function candles(bars: Bar[], cols: number, rows: number, theme: Theme) {
  const [base, shade, up, down, blue] = palettes[theme];
  const w = cols * 100,
    h = rows * 100;
  const values = bars.slice(-cols * 7);
  const low = Math.min(...values.map((b) => b.low)),
    high = Math.max(...values.map((b) => b.high));
  const y = (p: number) => (high === low ? h * 0.4 : 8 + ((high - p) / (high - low)) * (h * 0.7 - 10));
  const maxVol = Math.max(1, ...values.map((b) => b.volume ?? 0));
  const body =
    `<rect width="${w}" height="${h}" fill="${base}"/><rect width="${w}" height="${h * 0.75}" fill="${shade}"/>` +
    [1, 2, 3, 4]
      .map(
        (i) => `<path d="M0 ${i * h * 0.15}H${w}" stroke="${blue}" stroke-opacity=".23" stroke-dasharray="3 4"/>`
      )
      .join("") +
    values
      .map((bar, i) => {
        const x = ((i + 0.5) * w) / values.length;
        const color = bar.close >= bar.open ? up : down;
        const outline = theme === "Mono" && bar.close >= bar.open;
        const volume = ((bar.volume ?? 0) / maxVol) * h * 0.21;
        return `<path d="M${x} ${y(bar.high)}V${y(bar.low)}" stroke="${color}" stroke-width="1.6"/>
<rect x="${x - 4}" y="${Math.min(y(bar.open), y(bar.close))}" width="8" height="${Math.max(1, Math.abs(y(bar.open) - y(bar.close)))}" fill="${outline ? base : color}" stroke="${color}"/>
<rect x="${x - 4}" y="${h - volume - 2}" width="8" height="${volume}" fill="${color}" opacity=".78"/>`;
      })
      .join("");
  return Array.from({ length: cols * rows }, (_, i) =>
    wrap(`<g transform="translate(${-100 * (i % cols)} ${-100 * Math.floor(i / cols)})">${body}</g>`)
  );
}
