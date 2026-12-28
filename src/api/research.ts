import { adjustedCloses, dailyBars, highYieldSpreads, MarketError, type Bar } from "./providers.ts";
import { calculateRadar, sessionDates, universe } from "./radar.ts";
import { instruments } from "./wall.ts";

type History = Map<string, number>;
type Panel = Record<string, History>;
export const sectors = instruments.slice(0, 11).map(([s]) => s);
const required = [...new Set(["SPY", ...sectors, "HYG", "IEF", "^VIX", "^VIX3M"])];
export const move = (a: number, b: number) => 100 * (a / b - 1);
const ratio = (a: number[], b: number[]) => a.map((v, i) => v / b[i]);
const change = (a: number[], n: number) => move(a.at(-1)!, a.at(-1 - n)!);
const average = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

export async function histories(symbols: string[], extended = false): Promise<Panel> {
  const values = await Promise.all(symbols.map(async (s) => [s, await adjustedCloses(s, extended)] as const));
  return Object.fromEntries(values);
}

export function rotation(values: number[]) {
  const strength = change(values, 20);
  const momentum = change(values, 5) - change(values.slice(0, -5), 5);
  const state =
    strength >= 0 ? (momentum >= 0 ? "Leading" : "Weakening") : momentum >= 0 ? "Improving" : "Lagging";
  return { strength, momentum, state, values };
}

export function health(prices: Panel, now = Date.now()) {
  const dates = sessionDates(
    prices.SPY,
    required.map((s) => prices[s]),
    now,
    20
  );
  const series = (symbol: string) => dates.map((d) => prices[symbol].get(d)!);
  const spy = series("SPY");
  const trend = change(spy, 20);
  const breadth = sectors.filter((s) => change(series(s), 20) > 0).length;
  const credit = change(ratio(series("HYG"), series("IEF")), 20);
  const vol = ratio(series("^VIX"), series("^VIX3M")).at(-1)!;
  // Descriptive bands, deliberately independent of the existing RISK rule.
  const scale = (v: number) => Math.round(Math.max(0, Math.min(100, v)));
  const parts = [
    scale(50 + trend * 10),
    scale((100 * breadth) / 11),
    scale(50 + credit * 20),
    scale(50 + (1 - vol) * 200)
  ];
  return { date: dates.at(-1)!, score: Math.round(average(parts)), parts, trend, breadth, credit, vol };
}

export async function getHealth() {
  return health(await histories(required));
}

// Replay only completed sessions through the date being scored.
export async function replay() {
  const data = await histories(required, true);
  const dates = [...data.SPY.keys()].sort().slice(-252);
  const scores = [];
  let gaps = 0;
  for (const date of dates) {
    const panel = { ...data, SPY: new Map([...data.SPY].filter(([d]) => d <= date)) };
    try {
      scores.push(health(panel, Date.parse(date + "T22:00Z")).score);
    } catch {
      gaps++;
    }
  }
  if (!scores.length) throw new MarketError("NO DATA");
  return { count: scores.length, gaps, min: Math.min(...scores), max: Math.max(...scores), mean: average(scores) };
}

export type Signal = { id: string; name: string; message: string; date: string; direction: number };
function signal(name: string, message: string, date: string, direction: number): Signal {
  return { id: [name, message, date].join("|"), name, message, date, direction };
}

export function technical(bars: Bar[], symbol: string, threshold: number) {
  const last = bars.at(-1)!;
  const prior = bars.at(-2)!;
  const price = last.close;
  const daily = move(price, prior.close);
  const signals: Signal[] = [];
  const push = (label: string, dir: number) => signals.push(signal(symbol, label, last.date, dir));
  if (Math.abs(daily) >= threshold) push((daily > 0 ? "+" : "") + daily.toFixed(2) + "%", daily);
  const ma = (n: number) => {
    if (bars.length <= n) return;
    const values = bars.slice(-n - 1).map((b) => b.close);
    const before = average(values.slice(0, -1)),
      current = average(values.slice(1));
    if (prior.close <= before && price > current) push("MA" + n + " UP", 1);
    if (prior.close >= before && price < current) push("MA" + n + " DN", -1);
    return current;
  };
  const ma50 = ma(50),
    ma200 = ma(200);
  const from = Date.parse(last.date) - 364 * 86400000;
  if (Date.parse(bars[0].date) <= from) {
    const past = bars.filter((b) => Date.parse(b.date) >= from).slice(0, -1);
    if (past.length > 200) {
      if (last.high > Math.max(...past.map((b) => b.high))) push("52W HIGH", 1);
      if (last.low < Math.min(...past.map((b) => b.low))) push("52W LOW", -1);
    }
  }
  return { daily, price, ma50, ma200, signals };
}

async function riskChange() {
  const prices = await histories([...universe]);
  const dates = sessionDates(prices.SPY, Object.values(prices), Date.now(), 21);
  const current = calculateRadar(prices as Parameters<typeof calculateRadar>[0]);
  const prev = { ...prices, SPY: new Map(dates.slice(0, -1).map((d) => [d, prices.SPY.get(d)!])) };
  const before = calculateRadar(prev as Parameters<typeof calculateRadar>[0], Date.parse(dates[20] + "T22:00Z"));
  return current.long.state === before.long.state
    ? []
    : [
        signal(
          "RISK 20D",
          before.long.state + ">" + current.long.state,
          current.date,
          current.long.state === "ON" ? 1 : current.long.state === "OFF" ? -1 : 0
        )
      ];
}

async function volatility() {
  const prices = await histories(["SPY", "^VIX", "^VIX3M"]);
  const dates = sessionDates(prices.SPY, Object.values(prices), Date.now(), 1);
  const [prev, next] = dates.map((d) => prices["^VIX"].get(d)! / prices["^VIX3M"].get(d)!);
  return prev <= 1 && next > 1 ? [signal("VIX / 3M", "INVERT", dates[1], -1)] : [];
}

async function spreadAlert(limit: number) {
  const prices = await highYieldSpreads();
  const dates = sessionDates(prices, [prices], Date.now(), 6);
  const delta = (i: number) => prices.get(dates[i])! - prices.get(dates[i - 5])!;
  return delta(6) >= limit && delta(5) < limit ? [signal("HY OAS", "+" + delta(6) + "bp", dates[6], -1)] : [];
}

export async function alerts(watch: string[], threshold: number, spread: number) {
  const tasks = [
    riskChange(),
    volatility(),
    spreadAlert(spread),
    ...watch.map(async (s) => technical(await dailyBars(s), s, threshold).signals)
  ];
  const result = await Promise.allSettled(tasks);
  return {
    signals: result.flatMap((r) => (r.status === "fulfilled" ? r.value : [])),
    missing: result.filter((r) => r.status === "rejected").length
  };
}

export type Holding = { symbol: string; qty: number; cost: number; sector: string };
export type Flow = { symbol: string; date: string; millions: number };
export const validSymbol = (s: string) => /^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(s);
export function portfolio(positions: Holding[], quotes: Record<string, Bar[]>) {
  const dates = new Set<string>();
  const entries = positions.map((p) => {
    const current = quotes[p.symbol].at(-1)!,
      prior = quotes[p.symbol].at(-2)!;
    dates.add(current.date + "|" + prior.date);
    const value = p.qty * current.close;
    return {
      ...p,
      value,
      profit: value - p.qty * p.cost,
      day: value - p.qty * prior.close,
      performance: move(current.close, p.cost)
    };
  });
  if (dates.size !== 1) throw new MarketError("DATES");
  const sum = (field: "value" | "day" | "profit") => entries.reduce((s, p) => s + p[field], 0);
  const value = sum("value"),
    day = sum("day"),
    profit = sum("profit");
  const groups = new Map<string, number>();
  for (const p of entries) groups.set(p.sector, (groups.get(p.sector) ?? 0) + p.value);
  for (const [sector, total] of groups) groups.set(sector, (total / value) * 100);
  return {
    date: quotes[positions[0].symbol].at(-1)!.date,
    value,
    day,
    profit,
    performance: move(value, value - profit),
    entries: entries.sort((a, b) => b.performance - a.performance),
    groups: [...groups].sort((a, b) => b[1] - a[1])
  };
}
