import { adjustedCloses, MarketError } from "./providers.ts";
import { sessionDates } from "./radar.ts";

// Fixed places make a sector easy to find even when leadership changes.
export const instruments = [
  ["XLK", "Tech"], ["XLC", "Comms"], ["XLY", "Discret."], ["XLI", "Industry"],
  ["XLF", "Finance"], ["XLE", "Energy"], ["XLB", "Materials"], ["XLP", "Staples"],
  ["XLV", "Health"], ["XLU", "Utilities"], ["XLRE", "Realty"],
  ["QQQ", "Nasdaq"], ["IWM", "Small cap"], ["RSP", "Equal wt"], ["GLD", "Gold"],
  ["HYG", "High yield"], ["IEF", "Treasury"], ["TLT", "Long Tsy"], ["EFA", "Intl"],
  ["EEM", "Emerging"], ["VNQ", "REITs"], ["SLV", "Silver"], ["DIA", "Dow"]
] as const;
export const symbols: string[] = ["SPY", ...instruments.map(([symbol]) => symbol)];
export type WallSettings = { focus: string; days: 5 | 20 | 40; relative: boolean; wide: boolean };

export function options(input: Partial<WallSettings>): WallSettings {
  return {
    focus: input.focus && symbols.includes(input.focus) ? input.focus : "SPY",
    days: input.days === 5 || input.days === 40 ? input.days : 20,
    relative: input.relative === true,
    wide: input.wide === true
  };
}

type Position = { row: number; column: number };
export function layout<T extends Position>(tiles: T[], wide: boolean) {
  const keys = [...tiles].sort((a,b) => a.row - b.row || a.column - b.column);
  let width = 0;
  while (width < keys.length && (wide || width < 3) && keys[width].row === keys[0].row &&
         keys[width].column === keys[0].column + width) width++;
  return { keys, width };
}

export function tap(settings: WallSettings, width: number, index: number): WallSettings {
  if (index === 0) return { ...settings, days: settings.days === 5 ? 20 : settings.days === 20 ? 40 : 5 };
  if (index === width - 1) return { ...settings, relative: !settings.relative };
  const symbol = instruments[index - width]?.[0];
  return { ...settings, focus: !symbol || symbol === settings.focus ? "SPY" : symbol };
}

export type Line = { points: number[]; change: number; close: number };
type History = Map<string, number>;
export function trend(dates: string[], history: History, benchmark?: History): Line {
  const points = dates.map(date => {
    const price = history.get(date);
    const base = benchmark ? benchmark.get(date) : 1;
    if (!price || price <= 0 || !base || base <= 0 || !Number.isFinite(price / base)) throw new MarketError("NO DATA");
    return price / base;
  });
  const change = (points.at(-1)! / points[0] - 1) * 100;
  if (!Number.isFinite(change)) throw new MarketError("NO DATA");
  return { points, change, close: history.get(dates.at(-1)!)! };
}

export type Snapshot = { date: string; lines: Map<string, Line>; errors: Map<string, string> };
export function problem(error: unknown) {
  return error instanceof MarketError ? error.message : "OFFLINE";
}

export async function snapshot(settings: WallSettings, count: number): Promise<Snapshot> {
  const spy = await adjustedCloses("SPY");
  const dates = sessionDates(spy, [spy], Date.now(), settings.days);
  const lines = new Map([["SPY", trend(dates, spy)]]);
  const errors = new Map<string, string>();
  const requested = new Set<string>(instruments.slice(0, count).map(([symbol]) => symbol));
  requested.add(settings.focus);
  requested.delete("SPY");
  await Promise.all([...requested].map(async symbol => {
    try {
      const prices = await adjustedCloses(symbol);
      lines.set(symbol, trend(dates, prices, settings.relative ? spy : undefined));
    } catch (error) {
      errors.set(symbol, problem(error));
    }
  }));
  return { lines, date: dates.at(-1)!, errors };
}
