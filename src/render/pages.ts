import { adjustedCloses, dailyBars, type Bar } from "../api/providers.ts";
import { sessionDates } from "../api/radar.ts";
import { instruments, problem } from "../api/wall.ts";
import { alerts, getHealth, move, portfolio, rotation, technical } from "../api/research.ts";
import {
  buckets,
  calendars,
  earnings,
  exchange,
  issuance,
  nextRelease,
  rates,
  treasury,
  type Calendar
} from "../api/briefing.ts";
import { type Config, type View } from "../api/desk-config.ts";
import { amount, card, candles, pct, stamp, tone, type Card, type Tone } from "./desk.ts";

export type State = { view: View; cursor: number; range: number; shape: number; hidden: boolean };
export const initial = (): State => ({ view: "Home", cursor: 0, range: 0, shape: 0, hidden: true });
export type Command =
  | View
  | "theme"
  | "silent"
  | "privacy"
  | "range"
  | "next"
  | "shape"
  | "previous"
  | "more"
  | { symbol: string }
  | { ack: string };
export type Key = Card & { cmd?: Command };
const key = (cmd: Command, c: Card): Key => ({ ...c, cmd });
const home = () => key("Home", card("MENU", "Home", "RETURN", "gold"));
const more = (page: number, total: number) => key("next", card("MORE", page + 1 + "/" + total, "NEXT"));
const safe = async (name: string, get: () => Promise<Key>): Promise<Key> => {
  try {
    return await get();
  } catch (e) {
    return card(name, problem(e), "RETRY", "gold");
  }
};
const gauge = (name: string, value: number, sub: string): Key => ({
  ...card(name, String(value), sub, value >= 60 ? "up" : value <= 40 ? "down" : "gold"),
  gauge: value
});
const dateTime = (t: number) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    .format(t)
    .replace(",", "");
export function countdown(t: number, now = Date.now()) {
  const mins = Math.max(0, Math.ceil((t - now) / 60000));
  return mins >= 1440
    ? Math.floor(mins / 1440) + "d " + Math.floor((mins % 1440) / 60) + "h"
    : Math.floor(mins / 60) + "h " + (mins % 60) + "m";
}

async function healthKeys() {
  const names = ["HEALTH", "TREND", "BREADTH", "CREDIT", "VOL"];
  try {
    const h = await getHealth();
    const subs = [stamp(h.date), pct(h.trend), h.breadth + "/11 UP", pct(h.credit), h.vol.toFixed(3)];
    return [h.score, ...h.parts].map((n, i) => key("Health", gauge(names[i], n, subs[i])));
  } catch (e) {
    return names.map((n) => key("Health", card(n, problem(e), "INCOMPLETE", "gold")));
  }
}
async function scan(config: Config) {
  const result = await alerts(config.watch, config.threshold, config.spread);
  return { ...result, signals: result.signals.filter((s) => !config.ack.includes(s.id)) };
}
async function main(config: Config, state: State) {
  const [scores, events, market] = await Promise.all([
    healthKeys(),
    scan(config),
    safe("NASDAQ", async () => {
      const m = await exchange();
      return card("NASDAQ", m.state, m.next, m.state === "OPEN" ? "up" : "blue");
    })
  ]);
  return [
    ...scores,
    key("Rotation", card("SECTORS", "Rotate", "VS SPY", "up")),
    key("Macro", card("GLOBAL", "Macro", "13 SERIES")),
    key(
      "Alerts",
      card(
        "ALERTS",
        String(events.signals.length),
        events.missing ? "PARTIAL" : config.silent ? "SILENT" : "UNREAD",
        events.signals.length && !config.silent ? "gold" : "blue"
      )
    ),
    key("Calendar", card("EVENTS", "Agenda", "FED + EPS")),
    key("Portfolio", card("PRIVATE", "Portfolio", state.hidden ? "HIDDEN" : "VISIBLE", "gold")),
    key("Flows", card("ETF", "Flows", "WEEKLY", "up")),
    key("Charts", card("CANDLES", "Charts", config.watch[0])),
    key("theme", card("THEME", config.theme, "CHANGE")),
    key("Calendar", market)
  ];
}

async function rotations(state: State) {
  const spy = await adjustedCloses("SPY");
  const dates = sessionDates(spy, [spy], Date.now(), 20);
  const colors: Record<string, Tone> = { Leading: "up", Improving: "blue", Lagging: "down", Weakening: "gold" };
  const momentum = state.range % 2 === 1;
  const keys = await Promise.all(
    instruments.slice(0, 11).map(([s]) =>
      safe(s, async () => {
        const prices = await adjustedCloses(s);
        sessionDates(spy, [prices], Date.now(), 20);
        const r = rotation(dates.map((d) => prices.get(d)! / spy.get(d)!));
        return key(
          { symbol: s },
          card(
            s,
            r.state,
            momentum ? (r.momentum > 0 ? "+" : "") + r.momentum.toFixed(2) + " pp" : pct(r.strength),
            colors[r.state],
            r.values
          )
        );
      })
    )
  );
  return [
    key("range", card("ROTATE", momentum ? "Accel" : "20D", "vs SPY", "gold")),
    key("range", card("METRIC", momentum ? "5D - 5D" : "Ratio", stamp(dates.at(-1)!))),
    ...keys,
    home()
  ];
}

const markets = [
  ["DXY", "DX-Y.NYB"],
  ["GOLD", "GC=F"],
  ["SILVER", "SI=F"],
  ["COPPER", "HG=F"],
  ["WTI", "CL=F"],
  ["GAS", "NG=F"],
  ["BTC", "BTC-USD"],
  ["ETH", "ETH-USD"],
  ["EUR/USD", "EURUSD=X"]
];
async function macro(state: State) {
  const n = [1, 5, 20][state.range % 3];
  const yields = treasury();
  const prices = markets.map(([name, s]) =>
    safe(name, async () => {
      const bars = await dailyBars(s);
      if (bars.length <= n) return card(name, "NO DATA");
      const last = bars.at(-1)!;
      const change = move(last.close, bars.at(-1 - n)!.close);
      return card(
        name + " " + stamp(last.date),
        amount(last.close, last.close < 2 ? 4 : 2),
        n + "D " + pct(change),
        tone(change),
        bars.slice(-21).map((b) => b.close)
      );
    })
  );
  const bonds = rates.map((name, i) =>
    safe(name, async () => {
      const rows = await yields;
      const last = rows.at(-1)!;
      const bp = Math.round(100 * (last.values[i] - rows.at(-1 - n)!.values[i]));
      return card(
        name + " " + stamp(last.date),
        i === 3 ? Math.round(last.values[i] * 100) + "bp" : last.values[i].toFixed(2) + "%",
        n + "D " + (bp > 0 ? "+" : "") + bp + "bp",
        tone(bp),
        rows.slice(-21).map((r) => r.values[i])
      );
    })
  );
  return [...(await Promise.all([prices[0], ...bonds, ...prices.slice(1)])).map((c) => key("range", c)), home()];
}

async function agenda(config: Config, state: State) {
  const eventKeys = await Promise.all(
    (Object.keys(calendars) as Calendar[]).map((name) =>
      safe(name, async () => {
        const t = await nextRelease(name);
        return t ? card(name, countdown(t), dateTime(t), "gold") : card(name, "TBD", "SCHEDULE");
      })
    )
  );
  const last = !!(state.range % 2);
  const eq = await Promise.all(
    config.watch.map((s) =>
      safe(s, async () => {
        const e = await earnings(s);
        if (last && e.last)
          return card(
            s + " " + stamp(e.last.date),
            Number(e.last.actual).toFixed(2),
            "EST " + Number(e.last.estimate).toFixed(2),
            tone(+e.last.actual - +e.last.estimate)
          );
        if (last || !e.next || Date.parse(e.next) + 86400000 < Date.now()) return card(s, "TBD", "EPS");
        return card(s, stamp(e.next), e.estimate ? "EPS~ " + Number(e.estimate).toFixed(2) : "EST DATE");
      })
    )
  );
  return [
    ...eventKeys,
    key("range", card("EARNINGS", last ? "Last" : "Next", last ? "ACT / EST" : "ESTIMATES", "gold")),
    ...eq.map((c) => key("range", c)),
    ...Array.from({ length: 8 - eq.length }, () => card("WATCH", "+", "INSPECTOR")),
    home()
  ];
}

async function flows(config: Config, state: State) {
  if (state.range % 2) {
    const imported = config.flows.map((f) => card(f.symbol, amount(f.millions) + "M", f.date, tone(f.millions)));
    const page = state.cursor % Math.max(1, Math.ceil(imported.length / 11));
    return [
      key("range", card("LOCAL", "ETF", "USD M")),
      more(page, Math.max(1, Math.ceil(imported.length / 11))),
      ...imported.slice(page * 11, page * 11 + 11),
      ...(!imported.length ? [card("CSV", "Import", "INSPECTOR")] : []),
      home()
    ];
  }
  const link = key("range", card("ETF", "Import", "LOCAL CSV"));
  try {
    const { dates, values } = await issuance();
    const week = state.cursor % dates.length;
    return [
      key("next", card("ICI EST", stamp(new Date(dates[week]).toISOString()), "USD WEEK", "gold")),
      ...buckets.map((name, i) =>
        key(
          "next",
          card(
            name,
            amount(values[i][week] / 1000) + "B",
            "USD",
            tone(values[i][week]),
            values[i].slice().reverse()
          )
        )
      ),
      more(week, dates.length),
      link,
      key("Home", card("SOURCE", "ICI", "NET ISSUE")),
      home()
    ];
  } catch (e) {
    return [card("ICI", problem(e)), link, home()];
  }
}

async function holdings(config: Config, state: State) {
  const privacy = key("privacy", card("PRIVACY", state.hidden ? "Reveal" : "Hide", "HOLDINGS", "gold"));
  if (!config.positions.length) return [card("PORTFOLIO", "Empty", "ADD IN APP"), home()];
  if (state.hidden) return [privacy, home()];
  const quotes = await Promise.all(
    config.positions.map(async (p) => [p.symbol, await dailyBars(p.symbol, true)] as const)
  );
  const p = portfolio(config.positions, Object.fromEntries(quotes));
  const eur = await safe("EUR", async () => {
    const fx = (await dailyBars("EURUSD=X")).find((b) => b.date === p.date);
    return fx ? card("EUR", amount(p.value / fx.close), "EUR/USD") : card("EUR", "DATES");
  });
  const group = state.range % 2 === 1;
  const items = group
    ? p.groups.map(([name, weight]) => card(name, weight.toFixed(1) + "%", "WEIGHT"))
    : p.entries.map((pos) => card(pos.symbol, amount(pos.value), pct(pos.performance), tone(pos.profit)));
  const pages = Math.ceil(items.length / 4);
  const page = state.cursor % pages;
  const top = p.entries[0],
    bottom = p.entries.at(-1)!;
  return [
    privacy,
    card("USD", amount(p.value), stamp(p.date)),
    card("DAY", amount(p.day), "USD", tone(p.day)),
    card("COST P/L", amount(p.profit), pct(p.performance), tone(p.profit)),
    eur,
    card("BEST", top.symbol, pct(top.performance), tone(top.performance)),
    card("WORST", bottom.symbol, pct(bottom.performance), tone(bottom.performance)),
    key("range", card("VIEW", group ? "Sectors" : "Stocks", "CHANGE")),
    ...items.slice(page * 4, page * 4 + 4),
    more(page, pages),
    home()
  ];
}

export function chartKeys(bars: Bar[], symbol: string, state: State, config: Config, grid: boolean): Key[] {
  const [cols, rows] = grid
    ? [
        [3, 2],
        [2, 2],
        [5, 1]
      ][state.shape % 3]
    : [1, 1];
  const t = technical(bars, symbol, config.threshold);
  const price = card(symbol, amount(t.price), pct(t.daily), tone(t.daily));
  const details: Key[] = [
    key("next", price),
    key("shape", card("LAYOUT", cols + "x" + rows, "CHANGE")),
    card("MA50", t.ma50 ? amount(t.ma50) : "N/A", stamp(bars.at(-1)!.date)),
    card("MA200", t.ma200 ? amount(t.ma200) : "N/A", "CLOSE"),
    key("previous", card("WATCH", "Prev", "SYMBOL")),
    key("next", card("WATCH", "Next", "SYMBOL")),
    key("Alerts", card("EVENTS", String(t.signals.length), "SIGNALS", "gold")),
    card("DATE", stamp(bars.at(-1)!.date), "EOD"),
    card("VOLUME", bars.at(-1)!.volume ? amount(bars.at(-1)!.volume!) : "N/A", "LAST"),
    card("DAYS", String(Math.min(bars.length, cols * 7)), "CANDLES"),
    key("Rotation", card("SECTORS", "Rotate")),
    key("next", price)
  ];
  const keys: Key[] = [];
  candles(bars, cols, rows, config.theme).forEach((svg, i) => {
    keys[Math.floor(i / cols) * 5 + (i % cols)] = { ...key("shape", card(symbol, "Chart")), svg };
  });
  for (let i = 0; i < 13; i++) keys[i] ??= details.shift()!;
  return [...keys, home()];
}

export async function page(config: Config, state: State, watch: string[], grid: boolean): Promise<Key[]> {
  switch (state.view) {
    case "Home":
      return main(config, state);
    case "Rotation":
      return rotations(state);
    case "Calendar":
      return agenda(config, state);
    case "Macro":
      return macro(state);
    case "Portfolio":
      return holdings(config, state);
    case "Flows":
      return flows(config, state);
    case "Health":
      return [
        ...(await healthKeys()),
        key({ symbol: "SPY" }, card("TREND", "SPY", "20D")),
        key("Rotation", card("BREADTH", "11 ETFs", "20D UP")),
        key({ symbol: "HYG" }, card("CREDIT", "HYG/IEF", "20D")),
        key("Macro", card("VOL", "VIX/3M", "RATIO")),
        key("Alerts", card("ALERTS", "Review")),
        home()
      ];
    case "Charts": {
      const symbol = watch[state.cursor % watch.length];
      try {
        return chartKeys(await dailyBars(symbol), symbol, state, config, grid);
      } catch (e) {
        return [key("next", card(symbol, problem(e), "NEXT")), home()];
      }
    }
    case "Alerts": {
      const { signals, missing } = await scan(config);
      const pages = Math.max(1, Math.ceil(signals.length / 10)),
        index = state.cursor % pages;
      return [
        key("silent", card("ALERTS", config.silent ? "Silent" : "Active", "TOGGLE")),
        card("UNREAD", String(signals.length), missing ? missing + " MISSING" : "EOD", missing ? "gold" : "blue"),
        more(index, pages),
        ...signals
          .slice(index * 10, index * 10 + 10)
          .map((s) => key({ ack: s.id }, card(s.name, s.message, stamp(s.date), tone(s.direction)))),
        home()
      ];
    }
  }
}
