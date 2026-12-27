import type { RadarSnapshot } from "../api/radar.ts";

export const radarViews = [
  ["RISK", "state"], ["CYC / DEF", "sectors"], ["SPY / GLD", "gold"],
  ["XLY / XLP", "spending"], ["RSP / SPY", "equal"], ["SPY", "spy"]
] as const;

export function radarSvg(snapshot: RadarSnapshot, view: number): string {
  const [title, field] = radarViews[view];
  const ew = snapshot.long.equal;
  const participation = ew > 0.5 ? "EW+" : ew < -0.5 ? "EW−" : "EW=";
  function row(sessions: number, value: string | number, y: number) {
    const direction = typeof value === "number" ? value : value === "ON" ? 1 : value === "OFF" ? -1 : 0;
    const color = direction > 0 ? "#63E7B3" : direction < 0 ? "#FF8793" : "#FFCF83";
    const label = typeof value === "number" ? (value > 0 ? "+" : "") + value.toFixed(2) + "%" : value;
    const size = Math.min(23, Math.floor(105 / label.length));
    return `<text x="6" y="${y}" font-size="13" fill="#B3C6DF">${sessions}d</text>
<text x="94" y="${y}" font-size="${size}" text-anchor="end" fill="${color}">${label}</text>`;
  }
  const [, month, day] = snapshot.date.split("-");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 100 100">
<rect width="100" height="100" fill="#0A121E"/>
<g font-family="Arial, sans-serif" font-weight="700">
<text x="6" y="20" font-size="17" fill="#F4F8FF">${title}</text>
${field === "state" ? `<text x="94" y="20" font-size="13" text-anchor="end" fill="#B3C6DF">${participation}</text>` : ""}
<path d="M6 27 H94" stroke="#304056"/>
${row(5, snapshot.short[field], 49)}
${row(20, snapshot.long[field], 74)}
<text x="6" y="93" font-size="12" fill="#9EB2C8">EOD · ${day}/${month}</text>
</g></svg>`;
}
