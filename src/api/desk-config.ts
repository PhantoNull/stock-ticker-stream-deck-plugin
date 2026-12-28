import { validSymbol, type Holding, type Flow } from "./research.ts";
import { themes, type Theme } from "../render/style.ts";

export const views = [
  "Home",
  "Rotation",
  "Macro",
  "Alerts",
  "Calendar",
  "Portfolio",
  "Flows",
  "Charts",
  "Health"
] as const;
export type View = (typeof views)[number];
export type Config = {
  watch: string[];
  positions: Holding[];
  flows: Flow[];
  theme: Theme;
  silent: boolean;
  threshold: number;
  spread: number;
  ack: string[];
};

export const defaults: Config = {
  watch: ["SPY", "QQQ", "AAPL", "MSFT", "NVDA"],
  positions: [],
  flows: [],
  theme: "Night",
  silent: false,
  threshold: 3,
  spread: 25,
  ack: []
};

function ensure(condition: unknown): asserts condition {
  if (!condition) throw new Error("Invalid input");
}
function number(s: string) {
  ensure(/^-?\d+(\.\d+)?$/.test(s) && Math.abs(+s) <= 1e10);
  return Number(s);
}
export function configure(config: Config, field: string, value: string): Config {
  ensure(typeof value === "string" && value.length <= 3000);
  const rows = value.trim()
    ? value
        .trim()
        .toUpperCase()
        .split(/\r?\n/)
        .map((line) => line.split(",").map((s) => s.trim()))
    : [];
  if (field === "watch") {
    const watch = value
      .toUpperCase()
      .split(/[\s,]+/)
      .filter(Boolean);
    ensure(
      watch.length > 0 && watch.length <= 8 && watch.every(validSymbol) && new Set(watch).size === watch.length
    );
    return { ...config, watch };
  }
  if (field === "positions") {
    ensure(rows.length <= 20);
    const positions = rows.map(([symbol, q, c, sector = "OTHER", ...extra]) => {
      const qty = number(q),
        cost = number(c);
      ensure(!extra.length && validSymbol(symbol) && qty > 0 && cost > 0 && /^[A-Z0-9 .-]{1,14}$/.test(sector));
      return { symbol, qty, cost, sector };
    });
    ensure(new Set(positions.map((p) => p.symbol)).size === positions.length);
    return { ...config, positions };
  }
  if (field === "flows") {
    ensure(rows.length <= 24);
    const flows = rows.map(([symbol, date, n, ...extra]) => {
      ensure(
        !extra.length &&
          validSymbol(symbol) &&
          /^\d{4}-\d\d-\d\d$/.test(date) &&
          Date.parse(date) <= Date.now() &&
          new Date(date).toISOString().slice(0, 10) === date
      );
      return { symbol, date, millions: number(n) };
    });
    return { ...config, flows };
  }
  if (field === "limits") {
    ensure(rows.length === 1 && rows[0].length === 2);
    const [threshold, spread] = rows[0].map(number);
    ensure(threshold > 0 && threshold <= 100 && spread >= 1 && spread <= 1000);
    return { ...config, threshold, spread };
  }
  if (field === "theme" && themes.includes(value as Theme)) return { ...config, theme: value as Theme };
  if (field === "silent") return { ...config, silent: value === "true" };
  throw new Error("Unknown option");
}

export function describeConfig(config: Config, reveal: boolean) {
  return {
    watch: config.watch.join(", "),
    limits: [config.threshold, config.spread].join(", "),
    silent: config.silent,
    theme: config.theme,
    holdingCount: config.positions.length,
    positions: reveal
      ? config.positions.map((p) => [p.symbol, p.qty, p.cost, p.sector].join(", ")).join("\n")
      : "",
    flows: config.flows.map((f) => [f.symbol, f.date, f.millions].join(", ")).join("\n")
  };
}
