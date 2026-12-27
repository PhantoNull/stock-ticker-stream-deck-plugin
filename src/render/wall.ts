import { instruments, type Line, type Snapshot, type WallSettings } from "../api/wall.ts";
import { buildMessageSvg } from "./tiles.ts";

const white = "#F5FAFF";
const muted = "#B1C6DD";
const aqua = "#50F2C2";
const pink = "#FF819B";
const ice = "#81C7FF";

function percent(n: number) {
  const value = Number(n.toFixed(2));
  return (value > 0 ? "+" : "") + value.toFixed(2) + "%";
}

function label(value: string, x: number, y: number, size: number, color = white, align = "start") {
  return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${align}" fill="${color}">${value}</text>`;
}

function frame(content: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 100 100">
<g font-family="Arial, sans-serif" font-weight="700">${content}</g></svg>`;
}

// Reuse the same path and vertical scale across every slice. Keep labels
// entirely inside a key, so none of the text falls in the physical gaps.
function trace(line: Line, width: number, top: number, bottom: number, color: string, large: boolean) {
  const min = Math.min(...line.points);
  const max = Math.max(...line.points);
  const y = (v: number) => min === max ? (top + bottom) / 2 : bottom - (v - min) / (max - min) * (bottom - top);
  const start = 6;
  const end = width * 100 - 6;
  const dots = line.points.map((p, i) => `${(start + i * (end - start) / (line.points.length - 1)).toFixed(2)},${y(p).toFixed(2)}`).join(" ");
  const last = y(line.points.at(-1)!);
  const base = y(line.points[0]);
  return `<path d="M0 ${base} H${width * 100}" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="1.2" stroke-dasharray="4 4"/>
<polygon points="${dots} ${end},101 ${start},101" fill="url(#wash)"/>
<polyline points="${dots}" stroke="${color}" fill="none" stroke-width="${large ? 3.2 : 2.3}" stroke-linejoin="round" stroke-linecap="round"/>
${large ? `<circle cx="6" cy="${base}" r="3" fill="${color}"/><circle cx="${end}" cy="${last}" r="8" fill="${color}" fill-opacity=".26"/>` : ""}
<circle cx="${end}" cy="${last}" r="${large ? 4 : 2.5}" fill="${white}"/>`;
}

function gradient(id: string, start: string, end: string, opacity = 1) {
  return `<defs><linearGradient id="${id}" x1="0%" x2="0%" y1="0%" y2="100%">
<stop offset="0" stop-color="${start}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${end}" stop-opacity="${id === "wash" ? 0.02 : 1}"/>
</linearGradient></defs>`;
}

function headline(i: number, width: number, data: Snapshot, count: number, settings: WallSettings) {
  const { focus, days, relative } = settings;
  const line = data.lines.get(focus);
  if (!line) return buildMessageSvg(focus, data.errors.get(focus) ?? "NO DATA");
  const accent = line.change > 0 ? aqua : line.change < 0 ? pink : ice;
  const result = percent(line.change);
  const date = data.date.slice(8) + "/" + data.date.slice(5, 7);
  const mode = relative ? "vs SPY" : "RETURN";
  const subtitle = relative && focus !== "SPY" ? "vs SPY  " + date : "EOD " + date;
  let header: string;
  if (width === 1) {
    header = label(focus, 6, 20, 17) + label(days + "D", 94, 20, 14, ice, "end") +
      label(result, 6, 43, Math.min(21, 136 / result.length), accent) + label(subtitle, 6, 58, 12, muted);
  } else if (i === 0) {
    header = label(focus, 6, 25, focus.length > 3 ? 19 : 23) + label(days + "D", 94, 24, 14, ice, "end") +
      label(subtitle, 6, 43, 13, muted);
  } else if (i === width - 1) {
    header = label(result, 94, 25, Math.min(23, 137 / result.length), accent, "end") +
      label("MAP " + mode, 94, 43, 12, ice, "end");
  } else if (i === 1) {
    const sectors = instruments.slice(0, Math.min(count, 11));
    const valid = sectors.flatMap(([symbol]) => data.lines.get(symbol) ?? []);
    const wins = valid.filter(v => v.change > 0).length;
    const complete = valid.length === sectors.length;
    header = count ? label(complete ? wins + "/" + sectors.length : "—", 50, 25, 23, white, "middle") +
      label(!complete ? "PARTIAL" : relative ? "BEAT SPY" : "RISING", 50, 43, 13, muted, "middle")
      : label(line.close.toFixed(2), 50, 25, 19, white, "middle") + label("ADJ CLOSE", 50, 43, 12, muted, "middle");
  } else {
    const point = Math.round(i / (width - 1) * (line.points.length - 1));
    const change = 100 * (line.points[point] / line.points[0] - 1);
    header = label(percent(change), 50, 25, 17, white, "middle") + label("DAY " + point, 50, 43, 13, muted, "middle");
  }
  return frame(gradient("sky", "#162D4B", "#081421") + gradient("wash", accent, accent, .45) +
    `<rect width="100" height="100" fill="url(#sky)"/>${header}<g transform="translate(${-100*i} 0)">` +
    trace(line, width, width === 1 ? 67 : 53, 91, accent, true) + "</g>");
}

function sector(index: number, data: Snapshot, settings: WallSettings) {
  const instrument = instruments[index];
  if (!instrument) return buildMessageSvg("WALL", "FULL");
  const [symbol, name] = instrument;
  const line = data.lines.get(symbol);
  if (!line) return buildMessageSvg(symbol, data.errors.get(symbol) ?? "NO DATA");
  const change = percent(line.change);
  const up = line.change >= .005;
  const down = line.change <= -.005;
  const color = up ? aqua : down ? pink : ice;
  const tint = up ? "#008F76" : down ? "#C03155" : "#345177";
  const strength = Math.min(1, .26 + Math.abs(line.change) / 6);
  return frame(gradient("heat", tint, "#081420", strength) + gradient("wash", color, color, .35) +
    `<rect width="100" height="100" fill="#101D2C"/><rect width="100" height="100" fill="url(#heat)"/>` +
    label(symbol, 6, 21, 19) + label(name, 6, 38, 13, "#DEF0FF") +
    label(change, 6, 62, Math.min(22, 139 / change.length)) + trace(line, 1, 70, 93, color, false) +
    (settings.focus === symbol ? `<rect x="2" y="2" width="96" height="96" rx="11" fill="none" stroke="#FFD67A" stroke-width="4"/>` : ""));
}

export function wallImages(settings: WallSettings, width: number, size: number, data: Snapshot) {
  return Array.from({length: size}, (_, i) => i < width
    ? headline(i, width, data, size - width, settings)
    : sector(i - width, data, settings));
}
