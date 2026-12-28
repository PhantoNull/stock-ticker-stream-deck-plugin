import { radarViews, type Reading } from "../api/radar.ts";

import { background, palettes, text, wrap, type Theme } from "./style.ts";

export function radarSvg(reading: Reading, view: number, theme: Theme = "Night"): string {
  const { up, down, gold, muted } = palettes[theme];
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
    const color = direction > 0 ? up : direction < 0 ? down : gold;
    const label = typeof n === "number"
      ? (n > 0 ? "+" : "") + (spread ? n + " bp" : n.toFixed(2) + "%")
      : n;
    return text(sessions + "d", y, 12, muted, 5, "start", 23) +
      text(label, y, level ? 18 : 22, color, 95, "end", 65);
  }

  const [, month, day] = reading.date.split("-");
  const heading = field === "state"
    ? text(title, 20, 17, "#FFFFFF", 6, "start") + text(participation, 20, 14, muted, 94, "end")
    : text(title, 20, 17);
  return wrap(background(theme) + heading +
    (level ? text(level, 41, 20) : `<path d="M6 28 H94" stroke="${muted}" stroke-opacity=".25"/>`) +
    row(5, reading.short, level ? 59 : 49) + row(20, reading.long, level ? 77 : 74) +
    text((spread ? "FRED" : "EOD") + " · " + day + "/" + month, 94, 12, muted));
}
