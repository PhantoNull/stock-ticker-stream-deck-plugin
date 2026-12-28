import { adjustedCloses, highYieldSpreads, MarketError } from "./providers.ts";

export const universe = ["SPY", "GLD", "XLY", "XLI", "XLF", "XLP", "XLU", "XLV", "RSP"] as const;
type Ticker = typeof universe[number];
type Prices = Record<Ticker, Map<string, number>>;

type History = Map<string, number>;

export function sessionDates(calendar: History, series: History[], now: number, sessions = 20) {
  const dates = [...calendar.keys()].sort().slice(-(sessions + 1));
  const date = dates.at(-1);
  if (!date || dates.length !== sessions + 1) throw new MarketError("NO DATA");
  // Never shorten the window for a missing quote or mix different sessions.
  const end = Date.parse(date + "T21:00:00Z");
  if (!Number.isFinite(end) || date > new Date(now).toISOString().slice(0, 10)) throw new MarketError("NO DATA");
  if (now - end > 5 * 86_400_000) throw new MarketError("STALE");
  for (const history of series) {
    if (dates.some(d => {
      const p = history.get(d);
      return !p || !Number.isFinite(p) || p <= 0;
    })) throw new MarketError("NO DATA");
  }
  return dates;
}

export function calculateRadar(prices: Prices, now = Date.now()) {
  const dates = sessionDates(prices.SPY, Object.values(prices), now);
  const date = dates[20];

  function window(sessions: 5 | 20) {
    const start = dates[20 - sessions];
    const growth = (symbol: Ticker) => prices[symbol].get(date)! / prices[symbol].get(start)!;
    const relative = (left: Ticker, right: Ticker) => (growth(left) / growth(right) - 1) * 100;
    const cyclical = (growth("XLY") + growth("XLI") + growth("XLF")) / 3;
    const defensive = (growth("XLP") + growth("XLU") + growth("XLV")) / 3;
    const spy = (growth("SPY") - 1) * 100;
    const sectors = (cyclical / defensive - 1) * 100;
    const gold = relative("SPY", "GLD");
    // A descriptive, deliberately conservative rule. Breadth and XLY/XLP
    // provide context only and do not double-count the same exposures.
    const votes = [spy, sectors, gold];
    const state = votes.every(v => v > 0.5) ? "ON" : votes.every(v => v < -0.5) ? "OFF" : "MIX";
    return { state, spy, sectors, gold, spending: relative("XLY", "XLP"), equal: relative("RSP", "SPY") };
  }
  return { date, short: window(5), long: window(20) };
}

// The first six positions are persisted by 2.2. Append new views only.
export const radarViews = [
  ["RISK", "state"], ["CYC / DEF", "sectors"], ["SPY / GLD", "gold"],
  ["XLY / XLP", "spending"], ["RSP / SPY", "equal"], ["SPY", "spy"],
  ["VIX / VIX3M", "volatility"], ["HY OAS", "spread"], ["IWM / SPY", "small"],
  ["QQQ / SPY", "nasdaq"], ["Cu / Au", "copper"], ["HYG / IEF", "credit"]
] as const;
export type RadarField = typeof radarViews[number][1];
export type Reading = {
  date: string;
  short: number | string;
  long: number | string;
  level?: number;
  participation?: number;
};

const ratios = {
  volatility: ["^VIX", "^VIX3M"],
  small: ["IWM", "SPY"],
  nasdaq: ["QQQ", "SPY"],
  copper: ["HG=F", "GC=F"],
  credit: ["HYG", "IEF"],
  gold: ["SPY", "GLD"],
  spending: ["XLY", "XLP"],
  equal: ["RSP", "SPY"]
} as const;

export function ratioReading(calendar: History, left: History, right: History, now = Date.now()) {
  const dates = sessionDates(calendar, [left, right], now);
  const ratio = (i: number) => left.get(dates[i])! / right.get(dates[i])!;
  const level = ratio(20);
  return {
    date: dates[20], level,
    short: (level / ratio(15) - 1) * 100,
    long: (level / ratio(0) - 1) * 100
  };
}

export function spreadReading(history: History, now = Date.now()) {
  // FRED publishes on its own schedule. Changes are differences in basis points.
  const dates = sessionDates(history, [history], now);
  const level = history.get(dates[20])!;
  return {
    date: dates[20], level,
    short: level - history.get(dates[15])!,
    long: level - history.get(dates[0])!
  };
}

// Fetch only the series the selected key needs. One unavailable feed should
// never blank unrelated keys. Yahoo ratios share SPY's US trading calendar.
export async function getReading(field: RadarField): Promise<Reading> {
  if (field === "spread") return spreadReading(await highYieldSpreads());
  if (field === "state" || field === "sectors") {
    const pairs = await Promise.all(universe.map(async symbol => [symbol, await adjustedCloses(symbol)] as const));
    const { date, short, long } = calculateRadar(Object.fromEntries(pairs) as Prices);
    return { date, short: short[field], long: long[field], participation: long.equal };
  }
  if (field === "spy") {
    const spy = await adjustedCloses("SPY");
    const dates = sessionDates(spy, [spy], Date.now());
    const last = spy.get(dates[20])!;
    return { date: dates[20], short: (last / spy.get(dates[15])! - 1) * 100, long: (last / spy.get(dates[0])! - 1) * 100 };
  }
  const [left, right] = ratios[field];
  const series = await Promise.all(["SPY", left, right].map(symbol => adjustedCloses(symbol)));
  return ratioReading(series[0], series[1], series[2]);
}
