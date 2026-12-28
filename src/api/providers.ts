import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export type Provider = "finnhub" | "yahoo";
export type SeriesRange = "day" | "month" | "year";
export type Quote = {
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  timestamp?: number;
};
export type QuoteResult = {
  quote: Quote;
  statusText: "OPEN" | "PRE" | "POST" | "UNKNOWN";
};
export type Series = {
  points: number[];
  basePrice: number;
  changePercent: number;
};

export class MarketError extends Error {}

type YahooChart = {
  timestamp?: number[];
  meta: {
    currency?: string;
    exchangeTimezoneName?: string;
    regularMarketPrice?: number;
    regularMarketTime?: number;
    previousClose?: number;
    chartPreviousClose?: number;
    currentTradingPeriod?: { regular?: { start: number; end: number } };
  };
  indicators?: {
    quote?: Partial<Record<"open" | "high" | "low" | "close" | "volume", (number | null)[]>>[];
    adjclose?: { adjclose?: (number | null)[] }[];
  };
};
type FinnhubQuote = { c?: number; pc?: number; t?: number };
type Candles = { c?: number[]; t?: number[] };
type History = { prices: number[]; previousClose?: number };

const MINUTE = 60_000;
const DAY = 86_400;
const intervals = { day: "5m", month: "1d", year: "1d" };
const ranges = { day: "1d", month: "1mo", year: "1y" };

// Share pending requests too. A failed lookup must not poison the next refresh.
export function requestCache<T>() {
  const entries = new Map<string, { until: number; result: Promise<T> }>();
  return (key: string, ttl: number, load: () => Promise<T>): Promise<T> => {
    const now = Date.now();
    for (const [id, entry] of entries) {
      if (entry.until <= now) entries.delete(id);
    }
    const cached = entries.get(key);
    if (cached) return cached.result;
    if (entries.size >= 128) entries.delete(entries.keys().next().value!);
    const result = load().catch((error) => {
      if (entries.get(key)?.result === result) entries.delete(key);
      throw error;
    });
    entries.set(key, { until: now + ttl, result });
    return result;
  };
}

const yahooCharts = requestCache<YahooChart>();
const finnhubQuotes = requestCache<FinnhubQuote>();
const sessions = requestCache<{ session?: string; isOpen?: boolean }>();
const histories = requestCache<History>();
const spreads = requestCache<Map<string, number>>();

function accountId(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function validPrice(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function makeQuote(price?: number, previousClose?: number, timestamp?: number): Quote {
  if (!validPrice(price) || !validPrice(previousClose)) throw new MarketError("NO DATA");
  const change = price - previousClose;
  const changePercent = (change / previousClose) * 100;
  if (!Number.isFinite(changePercent)) throw new MarketError("NO DATA");
  return { price, previousClose, change, changePercent, timestamp };
}

export async function getQuote(symbol: string, provider: Provider, apiKey = ""): Promise<QuoteResult> {
  if (provider === "yahoo") {
    // chartPreviousClose on a multi-day chart predates the entire range.
    const { meta } = await yahooChart(symbol, "day");
    const quote = makeQuote(meta.regularMarketPrice, meta.previousClose ?? meta.chartPreviousClose, meta.regularMarketTime);
    const regular = meta.currentTradingPeriod?.regular;
    const now = Date.now() / 1000;
    const statusText = !regular ? "UNKNOWN" : now < regular.start ? "PRE" : now < regular.end ? "OPEN" : "POST";
    return { quote, statusText };
  }

  if (!apiKey) throw new MarketError("API KEY");
  const account = accountId(apiKey);
  const [data, market] = await Promise.all([
    finnhubQuotes(JSON.stringify([symbol, account]), MINUTE, () => finnhub("quote", { symbol }, apiKey)),
    sessions(account, 5 * MINUTE, () => finnhub("stock/market-status", { exchange: "US" }, apiKey))
      .catch(() => undefined)
  ]);
  const quote = makeQuote(data?.c, data?.pc, data?.t);
  switch (market?.session) {
    case "regular": return { quote, statusText: "OPEN" };
    case "pre-market": return { quote, statusText: "PRE" };
    case "post-market": return { quote, statusText: "POST" };
    default: return { quote, statusText: market?.isOpen === false ? "POST" : "UNKNOWN" };
  }
}

export async function getSeries(
  symbol: string, provider: Provider, range: SeriesRange, quote: Quote, apiKey = ""
): Promise<Series> {
  let history: History;
  if (provider === "yahoo") {
    const chart = await yahooChart(symbol, range, quote.timestamp);
    history = {
      prices: (chart.indicators?.quote?.[0]?.close ?? []).filter(validPrice),
      previousClose: chart.meta.chartPreviousClose
    };
  } else {
    if (!apiKey) throw new MarketError("API KEY");
    const asOf = quote.timestamp || Math.floor(Date.now() / 1000);
    const key = JSON.stringify([symbol, accountId(apiKey), range, tradingDate(asOf)]);
    history = await histories(key, range === "day" ? MINUTE : 60 * MINUTE,
      () => finnhubHistory(symbol, range, asOf, apiKey));
  }

  const points = [...history.prices];
  if (!points.length) throw new MarketError("NO CHART");
  const basePrice = range === "day" ? quote.previousClose : history.previousClose ?? points[0];
  if (!validPrice(basePrice)) throw new MarketError("NO CHART");
  const changePercent = ((quote.price - basePrice) / basePrice) * 100;
  if (!Number.isFinite(changePercent)) throw new MarketError("NO CHART");
  points[points.length - 1] = quote.price;
  points.unshift(basePrice);
  return { points, basePrice, changePercent };
}

function yahooChart(symbol: string, range: SeriesRange | "radar" | "study", timestamp?: number): Promise<YahooChart> {
  const ttl = range === "day" ? MINUTE : range === "radar" || range === "study" ? 15 * MINUTE : 60 * MINUTE;
  const day = range !== "day" && timestamp ? Math.floor(timestamp / DAY) : 0;
  return yahooCharts(JSON.stringify([symbol, range, day]), ttl, async () => {
    const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`);
    url.search = new URLSearchParams({
      interval: range === "radar" || range === "study" ? "1d" : intervals[range],
      range: range === "radar" ? "3mo" : range === "study" ? "2y" : ranges[range], includePrePost: "false"
    }).toString();
    const data = await fetchJson<{ chart?: { result?: YahooChart[] } }>(url, {
      "User-Agent": "stock-ticker-stream-deck-plugin/2"
    });
    const result = data?.chart?.result?.[0];
    if (!result?.meta) throw new MarketError("NO DATA");
    return result;
  });
}

const easternDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
// FRED quotes ICE BofA US High Yield OAS in percentage points.
// Ignore missing observations and non-trading month-end marks.
export function parseHighYield(csv: string): Map<string, number> {
  const [header, ...rows] = csv.trim().split(/\r?\n/);
  if (header !== "observation_date,BAMLH0A0HYM2") throw new MarketError("NO DATA");
  const history = new Map<string, number>();
  for (const row of rows) {
    const match = /^(\d{4}-\d{2}-\d{2}),(\d+(?:\.\d+)?)$/.exec(row);
    if (!match) continue;
    const date = new Date(match[1] + "T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== match[1]) continue;
    if (date.getUTCDay() % 6 === 0 || date.getTime() > Date.now()) continue;
    history.set(match[1], Math.round(Number(match[2]) * 100));
  }
  if (!history.size) throw new MarketError("NO DATA");
  return history;
}

export function highYieldSpreads(): Promise<Map<string, number>> {
  return spreads("BAMLH0A0HYM2", 15 * MINUTE, async () => {
    const url = new URL("https://fred.stlouisfed.org/graph/fredgraph.csv?id=BAMLH0A0HYM2");
    url.searchParams.set("cosd", new Date(Date.now() - 90 * DAY * 1000).toISOString().slice(0, 10));
    const response = await request(url, { Accept: "text/csv" });
    return parseHighYield(await response.text());
  });
}

export async function adjustedCloses(symbol: string, extended = false): Promise<Map<string, number>> {
  const chart = await yahooChart(symbol, extended ? "study" : "radar");
  const prices = chart.indicators?.adjclose?.[0]?.adjclose;
  const regular = chart.meta.currentTradingPeriod?.regular;
  const history = new Map<string, number>();
  const now = Date.now() / 1000;
  if (!prices || !regular?.start || !regular.end) throw new MarketError("NO DATA");
  for (const [i, time] of (chart.timestamp ?? []).entries()) {
    // Today's daily candle may still be changing. Allow time for delayed feeds.
    if (!time || time > now || (time >= regular.start && now < regular.end + 20 * 60)) continue;
    if (validPrice(prices[i])) history.set(tradingDate(time), prices[i]);
  }
  return history;
}

export type Bar = { date: string; open: number; high: number; low: number; close: number; volume: number | null };

export async function dailyBars(symbol: string, usdOnly = false): Promise<Bar[]> {
  const chart = await yahooChart(symbol, "study");
  const period = chart.meta.currentTradingPeriod?.regular;
  const prices = chart.indicators?.quote?.[0];
  if (!prices || !period?.start || !period.end || (usdOnly && chart.meta.currency !== "USD")) throw new MarketError("NO DATA");
  const now = Date.now() / 1000;
  const bars: Bar[] = [];
  const calendar = new Intl.DateTimeFormat("en-CA", {timeZone:chart.meta.exchangeTimezoneName || "America/New_York"});
  for (const [i,time] of (chart.timestamp ?? []).entries()) {
    if (time > now || (time >= period.start && now < period.end + 1200)) continue;
    const open = prices.open?.[i], high = prices.high?.[i], low = prices.low?.[i], close = prices.close?.[i];
    if (!validPrice(open) || !validPrice(high) || !validPrice(low) || !validPrice(close)) continue;
    const volume = prices.volume?.[i];
    bars.push({date: calendar.format(time*1000), open, high, low, close, volume: validPrice(volume) ? volume : null});
  }
  if (bars.length < 2) throw new MarketError("NO DATA");
  if (Date.now() - Date.parse(bars.at(-1)!.date) > 6 * 86400000) throw new MarketError("STALE");
  return bars;
}

function tradingDate(seconds: number): string {
  return easternDate.format(seconds * 1000);
}

// Clamp the day to month-end, including leap years.
export function periodStart(seconds: number, months: number): number {
  const date = new Date(seconds * 1000);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() - months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)) / 1000;
}

async function finnhubHistory(
  symbol: string, range: SeriesRange, asOf: number, token: string
): Promise<History> {
  const daily = range === "day";
  const start = daily ? asOf - DAY : periodStart(asOf, range === "year" ? 12 : 1);
  // Include a buffer for weekends and holidays before the period.
  const data = await finnhub<Candles>("stock/candle", {
    symbol, resolution: daily ? "5" : "D",
    from: String(daily ? start : start - 10 * DAY), to: String(asOf)
  }, token);
  const prices: number[] = [];
  let previousClose: number | undefined;
  const date = tradingDate(asOf);
  for (const [i, price] of (data?.c ?? []).entries()) {
    const time = data.t?.[i];
    if (!validPrice(price) || !time || time > asOf) continue;
    if (daily && tradingDate(time) !== date) continue;
    if (time < start) previousClose = price;
    else prices.push(price);
  }
  return { prices, previousClose };
}

// Stagger cold starts on large decks below Finnhub's 30 requests/second ceiling.
let nextRequest = 0;
async function finnhub<T>(path: string, params: Record<string, string>, token: string): Promise<T> {
  const now = Date.now();
  const start = Math.max(now, nextRequest);
  nextRequest = start + 40;
  if (start > now) await delay(start - now);
  const url = new URL(`https://finnhub.io/api/v1/${path}`);
  url.search = new URLSearchParams(params).toString();
  return fetchJson<T>(url, { "X-Finnhub-Token": token });
}

async function request(url: URL, headers: Record<string, string>): Promise<Response> {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(10_000), redirect: "error" });
  if (!response.ok) {
    switch (response.status) {
      case 401: throw new MarketError("API KEY");
      case 403: throw new MarketError("ACCESS");
      case 404: throw new MarketError("NO DATA");
      case 429: throw new MarketError("LIMIT");
      default: throw new MarketError("OFFLINE");
    }
  }
  return response;
}

async function fetchJson<T>(url: URL, headers: Record<string, string>): Promise<T> {
  return await (await request(url, headers)).json() as T;
}
