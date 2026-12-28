import streamDeck, {
  type KeyAction,
  type KeyDownEvent,
  type PropertyInspectorDidAppearEvent,
  type SendToPluginEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { writeDesk } from "./credentials.ts";
import { configSaved, loadConfig } from "./theme.ts";
import { configure, defaults, describeConfig, views, type Config, type View } from "../api/desk-config.ts";
import { alerts, validSymbol } from "../api/research.ts";
import { problem } from "../api/wall.ts";
import { initial, page, type Command, type Key, type State } from "../render/pages.ts";
import { card, themes, tile } from "../render/desk.ts";

type Slot = {
  action: KeyAction<{}>;
  row: number;
  column: number;
  command?: Command;
  image?: string;
  sensitive?: boolean;
};
type Board = {
  keys: Map<string, Slot>;
  state: State;
  revision: number;
  timer?: NodeJS.Timeout;
  symbol?: string;
  offset: number;
  notice: string;
};

export function visibleKeys(keys: Key[], size: number, offset: number, view: View): Key[] {
  const home: Key = { ...card("MENU", "Home", "RETURN", "gold"), cmd: "Home" };
  if (view !== "Home" && keys.at(-1)?.cmd === "Home") home.sub = keys.at(-1)!.sub;
  const items = view !== "Home" && keys.at(-1)?.cmd === "Home" ? keys.slice(0, -1) : keys;
  const capacity = size - (view === "Home" ? 0 : 1);
  if (size < 3) return view === "Home" ? items.slice(0, size) : [...items.slice(0, capacity), home];
  const pages = items.length > capacity ? Math.ceil(items.length / (capacity - 1)) : 1;
  const start = (offset % pages) * (capacity - 1);
  const shown = items.slice(start, start + (pages > 1 ? capacity - 1 : capacity));
  while (shown.length < capacity - (pages > 1 ? 1 : 0)) shown.push(card("", ""));
  if (pages > 1) shown.push({ ...card("PAGE", (offset % pages) + 1 + "/" + pages, "NEXT"), cmd: "more" });
  if (view !== "Home") shown.push(home);
  return shown;
}

export class MarketDesk extends SingletonAction {
  override readonly manifestId = "com.exension.stocks.v2.desk";
  private readonly boards = new Map<string, Board>();
  private config = defaults;
  private loaded?: Promise<void>;
  private updates = Promise.resolve();

  constructor() {
    super();
    setInterval(() => {
      for (const b of this.boards.values()) if (b.state.view === "Calendar") this.schedule(b);
    }, 60000).unref();
    setInterval(() => {
      for (const b of this.boards.values()) this.schedule(b);
    }, 5 * 60000).unref();
  }

  private load() {
    return (this.loaded ??= loadConfig()
      .then((config) => {
        this.config = config;
      })
      .catch((error) => {
        this.loaded = undefined;
        throw error;
      }));
  }

  override onWillAppear(ev: WillAppearEvent) {
    if (!ev.action.isKey() || !ev.action.coordinates) return;
    const id = ev.action.device.id;
    const board: Board = this.boards.get(id) ?? {
      keys: new Map(),
      state: initial(),
      revision: 0,
      offset: 0,
      notice: ""
    };
    this.boards.set(id, board);
    board.keys.set(ev.action.id, { action: ev.action, ...ev.action.coordinates });
    this.schedule(board);
  }

  override onWillDisappear(ev: WillDisappearEvent) {
    const board = this.boards.get(ev.action.device.id);
    if (!board || !board.keys.delete(ev.action.id)) return;
    board.state.hidden = true;
    this.schedule(board);
    if (!board.keys.size) this.boards.delete(ev.action.device.id);
  }

  override onPropertyInspectorDidAppear(ev: PropertyInspectorDidAppearEvent) {
    const b = this.boards.get(ev.action.device.id);
    if (b)
      void this.load()
        .then(() => this.notify(b))
        .catch(() => streamDeck.logger.warn("Desk settings unavailable"));
  }

  override onKeyDown(ev: KeyDownEvent) {
    const b = this.boards.get(ev.action.device.id);
    const cmd = b?.keys.get(ev.action.id)?.command;
    if (b && cmd) this.select(b, cmd);
  }

  override onSendToPlugin(
    ev: SendToPluginEvent<{ view?: string; field?: string; value?: string; index?: number; edit?: boolean }, {}>
  ) {
    const b = this.boards.get(ev.action.device.id);
    if (!b?.keys.has(ev.action.id) || !ev.payload) return;
    const { view, field, value, index, edit } = ev.payload;
    if (typeof view === "string" && views.includes(view as View)) this.select(b, view as View);
    else if (typeof index === "number") {
      const cmd = this.sorted(b)[index]?.command;
      if (cmd) this.select(b, cmd);
    } else if (typeof field === "string" && typeof value === "string") {
      this.update(b, (c) => configure(c, field, value));
    } else
      void this.load()
        .then(() => this.notify(b, edit === true))
        .catch(() => streamDeck.logger.warn("Desk settings unavailable"));
  }

  private watch(b: Board) {
    return b.symbol ? [b.symbol, ...this.config.watch.filter((s) => s !== b.symbol)] : this.config.watch;
  }

  private select(b: Board, cmd: Command) {
    b.notice = "";
    if (typeof cmd === "object") {
      if ("ack" in cmd)
        return this.update(b, (c) => ({ ...c, ack: [...new Set([...c.ack, cmd.ack])].slice(-150) }));
      if (!validSymbol(cmd.symbol)) return;
      b.symbol = cmd.symbol;
      b.state = { ...initial(), view: "Charts" };
      b.offset = 0;
    } else if (cmd === "theme") {
      return this.update(b, (c) => ({ ...c, theme: themes[(themes.indexOf(c.theme) + 1) % themes.length] }));
    } else if (cmd === "silent") {
      return this.update(b, (c) => ({ ...c, silent: !c.silent }));
    } else if (cmd === "privacy") b.state.hidden = !b.state.hidden;
    else if (cmd === "shape") b.state.shape++;
    else if (cmd === "range") {
      b.state.range++;
      b.state.cursor = 0;
    } else if (cmd === "more") b.offset++;
    else if (cmd === "previous")
      b.state.cursor = (b.state.cursor + this.watch(b).length - 1) % this.watch(b).length;
    else if (cmd === "next") b.state.cursor++;
    else {
      b.symbol = undefined;
      b.offset = 0;
      b.state = { ...initial(), view: cmd };
    }
    this.schedule(b);
  }

  private update(b: Board, change: (c: Config) => Config) {
    this.updates = this.updates
      .then(async () => {
        await this.load();
        const next = change(this.config);
        await writeDesk(JSON.stringify(next));
        if (next.positions !== this.config.positions)
          for (const board of this.boards.values()) board.state.hidden = true;
        configSaved(this.config, next);
        this.config = next;
        b.notice = "OK";
        this.notify(b);
        b.notice = "";
        for (const board of this.boards.values()) this.schedule(board);
      })
      .catch(() => {
        b.notice = "ERROR";
        this.notify(b);
      });
  }

  private sorted(b: Board) {
    return [...b.keys.values()].sort((a, z) => a.row - z.row || a.column - z.column);
  }

  private notify(b: Board, edit = false) {
    const id = streamDeck.ui.action?.id;
    if (!id || !b.keys.has(id)) return;
    const keys = this.sorted(b);
    const images = keys.map((k) => ({ x: k.column, y: k.row, image: k.sensitive ? "" : (k.image ?? "") }));
    void streamDeck.ui
      .sendToPropertyInspector({
        ...describeConfig(this.config, edit),
        edit,
        view: b.state.view,
        views: [...views],
        images,
        notice: b.notice
      })
      .catch(() => streamDeck.logger.warn("Desk inspector unavailable"));
  }

  private schedule(b: Board) {
    clearTimeout(b.timer);
    const revision = ++b.revision;
    if (!b.keys.size) return;
    if (b.state.hidden)
      for (const key of b.keys.values()) {
        if (!key.sensitive) continue;
        key.image = undefined;
        key.command = undefined;
        void key.action.setImage().catch(() => streamDeck.logger.warn("Unable to clear key"));
      }
    b.timer = setTimeout(() => {
      void this.paint(b, revision).catch(() => streamDeck.logger.warn("Desk refresh unavailable"));
    }, 95);
  }

  private async paint(b: Board, revision: number) {
    const keys = this.sorted(b);
    const state = { ...b.state };
    const grid =
      keys.length === 14 && keys.slice(0, 10).every((k, i) => k.row === Math.floor(i / 5) && k.column === i % 5);
    let cards: Key[];
    try {
      await this.load();
      if (b.revision !== revision) return;
      const config = this.config;
      cards = await page(config, state, this.watch(b), grid);
      if (state.view !== "Home" && state.view !== "Alerts" && state.view !== "Portfolio" && !config.silent) {
        const { signals } = await alerts(config.watch, config.threshold, config.spread);
        const unread = signals.filter((s) => !config.ack.includes(s.id)).length;
        if (unread && cards.at(-1)?.cmd === "Home") cards.at(-1)!.sub = unread + " ALERTS";
      }
    } catch (e) {
      cards = [
        { ...card(state.view, problem(e), "RETRY", "gold"), cmd: state.view },
        { ...card("MENU", "Home"), cmd: "Home" }
      ];
    }
    if (b.revision !== revision) return;
    const visible = visibleKeys(cards, keys.length, b.offset, state.view);
    await Promise.all(
      keys.map(async (k, i) => {
        const entry = visible[i] ?? card("", "");
        k.command = entry.cmd;
        k.sensitive = state.view === "Portfolio" && !state.hidden;
        const image = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(tile(entry, this.config.theme));
        if (k.image === image) return;
        k.image = image;
        try {
          await k.action.setImage(image);
        } catch (error) {
          if (k.image === image) k.image = undefined;
          throw error;
        }
      })
    );
    if (b.revision === revision) this.notify(b);
  }
}
