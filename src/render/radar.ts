import { radarViews, type Reading } from "../api/radar.ts";

const positive = "#63E7B3";
const negative = "#FF8793";
const neutral = "#FFCF83";

export function radarSvg(reading: Reading, view: number): string {
  const [title, field] = radarViews[view];
  const spread = field === "spread";
  const volatility = field === "volatility";
  const inverse = spread || volatility;
  const ew = reading.participation ?? 0;
  const participation = ew > 0.5 ? "EW+" : ew < -0.5 ? "EW−" : "EW=";
  const level = spread ? reading.level + " bp" : volatility ? reading.level!.toFixed(3) : "";

  function row(sessions: number, value: string | number, y: number) {
    const n = typeof value === "number" ? Number(value.toFixed(spread ? 0 : 2)) : value;
    const direction = typeof n === "number" ? n * (inverse ? -1 : 1) : n === "ON" ? 1 : n === "OFF" ? -1 : 0;
    const color = direction > 0 ? positive : direction < 0 ? negative : neutral;
    const label = typeof n === "number"
      ? (n > 0 ? "+" : "") + (spread ? n + " bp" : n.toFixed(2) + "%")
      : n;
    const size = Math.min(level ? 18 : 23, Math.floor(106 / label.length));
    return `<text x="5" y="${y}" font-size="12" fill="#B3C6DF">${sessions}d</text>
<text x="95" y="${y}" font-size="${size}" text-anchor="end" fill="${color}">${label}</text>`;
  }

  const [, month, day] = reading.date.split("-");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 100 100">
<rect width="100" height="100" fill="#0A121E"/>
<g font-family="Arial, sans-serif" font-weight="700">
<text x="5" y="18" font-size="${title.length > 9 ? 14 : 16}" fill="#F4F8FF">${title}</text>
${field === "state" ? `<text x="95" y="18" font-size="13" text-anchor="end" fill="#B3C6DF">${participation}</text>` : ""}
${level ? `<text x="5" y="39" font-size="21" fill="#F4F8FF">${level}</text>` : '<path d="M5 26 H95" stroke="#304056"/>'}
${row(5, reading.short, level ? 58 : 49)}
${row(20, reading.long, level ? 77 : 74)}
<text x="5" y="94" font-size="12" fill="#9EB2C8">${spread ? "FRED" : "EOD"} · ${day}/${month}</text>
</g></svg>`;
}
