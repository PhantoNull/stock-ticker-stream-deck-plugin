import { MarketError, requestCache } from "./providers.ts";

const cache = requestCache<string>();
async function source(url: string, minutes = 360) {
  return cache(url, minutes * 60000, async () => {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(11000),
      headers: { "User-Agent": "stock-ticker-stream-deck-plugin/3" }
    });
    if (!response.ok) throw new MarketError("OFFLINE");
    return response.text();
  });
}

export const rates = ["US 2Y", "US 10Y", "US 30Y", "10Y-2Y"];
export async function treasury() {
  const csv = await source("https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS2,DGS10,DGS30", 60);
  const [header, ...rows] = csv.trim().split(/\r?\n/);
  if (header !== "observation_date,DGS2,DGS10,DGS30") throw new MarketError("NO DATA");
  const history = rows.slice(-75).flatMap((row) => {
    const [date, ...cells] = row.split(",");
    if (cells.length !== 3 || !cells.every((v) => v.trim() && Number.isFinite(Number(v)))) return [];
    const values = cells.map(Number);
    return [{ date, values: [...values, values[1] - values[0]] }];
  });
  const last = history.at(-1);
  if (!last || !Number.isFinite(Date.parse(last.date)) || Date.now() - Date.parse(last.date) > 8 * 86400000)
    throw new MarketError("STALE");
  return history;
}

function plain(text: string) {
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const buckets = [
  "Total",
  "Equity",
  "Domestic",
  "World",
  "Bond",
  "Taxable",
  "Municipal",
  "Commodity",
  "Hybrid"
];
export function parseFlows(html: string) {
  const section = html.match(
    /ETF Estimated Net Issuance[\s\S]{0,800}?Millions of dollars[\s\S]*?<table\b[^>]*>([\s\S]*?)<\/table>/i
  );
  if (!section) throw new MarketError("NO DATA");
  const rows = [...section[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => plain(m[1]).split(" "));
  const dates = rows[0].map((d) => Date.parse(d + " UTC"));
  if (dates.length < 2 || !dates.every((d, i) => Number.isFinite(d) && (!i || d < dates[i - 1])))
    throw new MarketError("NO DATA");
  const values = buckets.map((label) => {
    const row = rows.find((r) => r[0] === label);
    if (!row || row.length !== dates.length + 1) throw new MarketError("NO DATA");
    return row.slice(1).map((cell) => {
      if (!/^-?\d+(,\d{3})*$/.test(cell)) throw new MarketError("NO DATA");
      return Number(cell.replaceAll(",", ""));
    });
  });
  return { dates, values };
}

export async function issuance() {
  const data = parseFlows(await source("https://www.ici.org/research/stats/etf_flows"));
  if (data.dates[0] > Date.now() || Date.now() - data.dates[0] > 21 * 86400000) throw new MarketError("STALE");
  return data;
}

// Resolve a published wall-clock time in its own zone, independent of host DST.
export function zoned(date: string, hour: number, minute: number, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const noon = Date.parse(date + "T12:00Z");
  const [h, m] = fmt.format(noon).split(":").map(Number);
  return noon + ((hour - h) * 60 + minute - m) * 60000;
}

export const calendars = {
  CPI: "https://www.bls.gov/schedule/news_release/cpi.htm",
  NFP: "https://www.bls.gov/schedule/news_release/empsit.htm",
  FOMC: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
  ECB: "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html"
};
export type Calendar = keyof typeof calendars;
const ny = "America/New_York";
export function releases(name: Calendar, html: string) {
  const dates: number[] = [];
  if (name === "ECB") {
    for (const m of html.matchAll(
      /(\d\d)\/(\d\d)\/(\d{4})\s*<\/dt>\s*<dd>\s*Governing Council of the ECB: monetary policy meeting[^<]*?\(Day 2\)/gi
    )) {
      dates.push(zoned(`${m[3]}-${m[2]}-${m[1]}`, 14, 15, "Europe/Berlin"));
    }
  } else if (name === "FOMC") {
    for (const block of html.split(/(?=\d{4} FOMC Meetings)/)) {
      const year = block.match(/^(\d{4}) FOMC Meetings/)?.[1];
      if (!year) continue;
      for (const m of block.matchAll(
        /fomc-meeting__month[^>]*>\s*<strong>([^<]+)<\/strong>[\s\S]{0,180}?fomc-meeting__date[^>]*>\s*\d+-(\d+)/g
      )) {
        const date = Date.parse(m[1].split("/").at(-1)!.trim() + " " + m[2] + ", " + year + " UTC");
        if (Number.isFinite(date)) dates.push(zoned(new Date(date).toISOString().slice(0, 10), 14, 0, ny));
      }
    }
  } else {
    const table = plain(html).split("Reference Month Release Date Release Time")[1]?.split("Subscribe")[0] ?? "";
    for (const m of table.matchAll(/([A-Z][a-z]+)\.? (\d{1,2}), (\d{4}) (\d{2}):(\d{2}) (AM|PM)/g)) {
      const day = new Date(m[1] + " " + m[2] + ", " + m[3] + " UTC").toISOString().slice(0, 10);
      dates.push(zoned(day, (Number(m[4]) % 12) + (m[6] === "PM" ? 12 : 0), Number(m[5]), ny));
    }
  }
  return dates.sort((a, b) => a - b);
}

export async function nextRelease(name: Calendar) {
  return releases(name, await source(calendars[name])).find((v) => v > Date.now());
}

export function earningsInfo(html: string) {
  const raw = html.replaceAll('\\"', '"');
  const next = raw.match(/"earningsDate":\[\{"raw":\d+,"fmt":"(\d{4}-\d\d-\d\d)"/)?.[1];
  const estimate = raw.match(/"currentQuarterEstimate":\{"raw":(-?[\d.]+)/)?.[1];
  const last = [
    ...raw.matchAll(
      /"actual":\{"raw":(-?[\d.]+)[^}]*\},"estimate":\{"raw":(-?[\d.]+)[^}]*\}.{0,420}?"reportedDate":\{"raw":\d+,"fmt":"(\d{4}-\d\d-\d\d)"/g
    )
  ].at(-1);
  return { next, estimate, last: last && { actual: last[1], estimate: last[2], date: last[3] } };
}

export async function earnings(symbol: string) {
  return earningsInfo(await source("https://finance.yahoo.com/quote/" + encodeURIComponent(symbol) + "/"));
}

export async function exchange() {
  const { data } = JSON.parse(await source("https://api.nasdaq.com/api/market-info", 5));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ny }).format(Date.now());
  if (!data || data.clndr_dt?.slice(0, 10) !== today) throw new MarketError("STALE");
  return {
    state: data.isTradingHours ? "OPEN" : "CLOSED",
    next: data.isTradingHours
      ? data.closeRaw?.slice(11, 16) + " ET"
      : String(data.nextTradeDate ?? "").split(",")[0]
  };
}
