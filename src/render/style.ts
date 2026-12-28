// All dimensions are in a 100 × 100 viewBox, including the individual chart slices.
export const themes = ["Night", "OLED", "Mono", "Ocean"] as const;
export type Theme = (typeof themes)[number];
export type Tone = "up" | "down" | "blue" | "gold";
export const palettes = {
  Night: { base: "#0A1120", shade: "#153149", up: "#5FF4CD", down: "#FF829D", blue: "#8FC5FF", gold: "#FFCE72", muted: "#D7E4EF" },
  OLED:  { base: "#000000", shade: "#000000", up: "#5CF6B8", down: "#FF6D82", blue: "#8ABEFF", gold: "#FFD769", muted: "#D9E3EE" },
  Mono:  { base: "#050505", shade: "#272727", up: "#FFFFFF", down: "#C6C6C6", blue: "#EEEEEE", gold: "#DDDDDD", muted: "#DDDDDD" },
  Ocean: { base: "#071B33", shade: "#163867", up: "#70E2FF", down: "#FFB05D", blue: "#BDB0FF", gold: "#F8E478", muted: "#DBE7FF" }
};

export function themeOf(value: unknown): Theme {
  return themes.find(t => t === value) ?? "Night";
}

export function text(s: string, y: number, size: number, color = "#FFFFFF", x = 50,
                     anchor: "start" | "middle" | "end" = "middle", width = 90) {
  const clean = s.replace(/[\x00-\x1f]/g, "");
  const units = [...clean].reduce((sum, c) =>
    sum + (/[. :Iil|]/.test(c) ? .32 : /[MW%@]/.test(c) ? .95 : /[A-Z]/.test(c) ? .74 : /[a-z0-9+\-/]/.test(c) ? .60 : 1), 0);
  const escaped = clean.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${Math.min(size, width / (units || 1)).toFixed(1)}" fill="${color}">${escaped}</text>`;
}

export function wrap(body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 100 100"><g font-family="Arial,sans-serif" font-weight="700">${body}</g></svg>`;
}

export function background(theme: Theme) {
  const { shade, base } = palettes[theme];
  if (shade === base) return `<rect width="100" height="100" fill="${base}"/>`;
  return `<defs><linearGradient id="shade" x1="0%" x2="0%" y1="0%" y2="100%"><stop offset="0" stop-color="${shade}"/><stop offset="1" stop-color="${base}"/></linearGradient></defs><rect width="100" height="100" fill="url(#shade)"/>`;
}

export function sparkline(points: number[], color: string, theme: Theme, base = points[0]) {
  if (points.length < 2) return "";
  const lo = Math.min(base, ...points), hi = Math.max(base, ...points);
  const y = (v: number) => (hi === lo ? 81 : 92 - 22 * (v - lo) / (hi - lo)).toFixed(2);
  const line = points.map((v, i) => `${(6 + i * 88 / (points.length - 1)).toFixed(2)},${y(v)}`).join(" ");
  return `<path d="M5 ${y(base)}H95" stroke="${palettes[theme].muted}" stroke-dasharray="3 4" opacity=".44"/>
<polygon points="${line} 94,100 6,100" fill="${color}" opacity=".13"/>
<polyline points="${line}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="94" cy="${y(points.at(-1)!)}" r="3" fill="#FFFFFF"/>`;
}
