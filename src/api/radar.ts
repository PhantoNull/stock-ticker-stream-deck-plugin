import { adjustedCloses, MarketError } from "./providers.ts";

export const universe = ["SPY", "GLD", "XLY", "XLI", "XLF", "XLP", "XLU", "XLV", "RSP"] as const;
type Ticker = typeof universe[number];
type Prices = Record<Ticker, Map<string, number>>;

export function calculateRadar(prices: Prices, now = Date.now()) {
  const dates = [...prices.SPY.keys()].sort().slice(-21);
  const date = dates.at(-1);
  if (!date || dates.length !== 21) throw new MarketError("NO DATA");
  // Never shorten the window for a missing quote or mix different sessions.
  if (now - Date.parse(date + "T21:00:00Z") > 5 * 86_400_000) throw new MarketError("STALE");
  for (const symbol of universe) {
    if (dates.some(d => {
      const p = prices[symbol].get(d);
      return !p || !Number.isFinite(p) || p <= 0;
    })) throw new MarketError("NO DATA");
  }

  function window(sessions: 5 | 20) {
    const start = dates[20 - sessions];
    const growth = (symbol: Ticker) => prices[symbol].get(date!)! / prices[symbol].get(start)!;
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

export type RadarSnapshot = ReturnType<typeof calculateRadar>;

export async function getRadar(): Promise<RadarSnapshot> {
  const pairs = await Promise.all(universe.map(async symbol => [symbol, await adjustedCloses(symbol)] as const));
  return calculateRadar(Object.fromEntries(pairs) as Prices);
}
