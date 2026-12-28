import { activeTheme, onThemeChange } from "./theme.ts";
import streamDeck, {
  type DidReceiveSettingsEvent, type KeyAction, type KeyDownEvent,
  type PropertyInspectorDidAppearEvent, type SendToPluginEvent, SingletonAction,
  type TitleParametersDidChangeEvent, type WillAppearEvent, type WillDisappearEvent
} from "@elgato/streamdeck";
import { getQuote, getSeries, MarketError, type Provider } from "../api/providers.ts";
import { buildMessageSvg, buildTileSvg } from "../render/tiles.ts";
import { readKey, saveKey } from "./credentials.ts";

type Settings = {
  symbol: string;
  provider: Provider;
  keyId: string;
  view: number;
  displayTitle: string;
};
type Stored = Partial<Settings> & { apiKey?: string; apikey?: string };
type Tile = {
  action: KeyAction<Stored>;
  settings: Settings;
  pending: Promise<void>;
  revision: number;
  preview?: { image: string; timestamp: number; notice: string };
};

const ranges = [undefined, undefined, "day", "month", "year"] as const;
const clean = (value: unknown) => typeof value === "string" ? value.trim() : "";

function normalize(input: Stored): Settings {
  return {
    symbol: clean(input.symbol).toUpperCase(),
    provider: input.provider === "finnhub" || (!input.provider && (input.symbol || input.apiKey || input.apikey))
      ? "finnhub" : "yahoo",
    keyId: clean(input.keyId),
    view: typeof input.view === "number" && ranges[input.view] ? input.view : 1,
    displayTitle: clean(input.displayTitle)
  };
}

export class StocksAction extends SingletonAction<Stored> {
  override readonly manifestId = "com.exension.stocks.v2.symbol";
  private readonly visible = new Map<string, Tile>();

  constructor() {
    super();
    const refresh = () => {
      for (const tile of this.visible.values()) {
        if (tile.settings.symbol && tile.preview) this.refresh(tile);
      }
    };
    onThemeChange(refresh);
    setInterval(refresh, 5 * 60_000).unref();
  }

  override onWillAppear(ev: WillAppearEvent<Stored>): void {
    if (!ev.action.isKey()) return;
    this.visible.set(ev.action.id, {
      action: ev.action, settings: normalize(ev.payload.settings), pending: Promise.resolve(), revision: 0
    });
    this.restore(ev.action.id, ev.payload.settings);
  }

  override onWillDisappear(ev: WillDisappearEvent<Stored>): void {
    this.visible.delete(ev.action.id);
  }

  override onDidReceiveSettings(ev: DidReceiveSettingsEvent<Stored>): void {
    this.restore(ev.action.id, ev.payload.settings);
  }

  private restore(id: string, stored: Stored): void {
    this.update(id, async (tile) => {
      const next = normalize(stored);
      if (stored.apiKey !== undefined || stored.apikey !== undefined) {
        const token = clean(stored.apiKey) || clean(stored.apikey);
        if (token) next.keyId = await saveKey("", token);
        if (this.visible.get(id) !== tile) return;
        await tile.action.setSettings(next);
      }
      tile.settings = next;
    });
  }

  override onKeyDown(ev: KeyDownEvent<Stored>): void {
    this.update(ev.action.id, (tile) => this.persist(tile, { view: tile.settings.view % 4 + 1 }));
  }

  override onTitleParametersDidChange(ev: TitleParametersDidChangeEvent<Stored>): void {
    const displayTitle = clean(ev.payload.title);
    this.update(ev.action.id, async (tile) => {
      if (tile.settings.displayTitle !== displayTitle) await this.persist(tile, { displayTitle });
    });
  }

  override onPropertyInspectorDidAppear(ev: PropertyInspectorDidAppearEvent<Stored>): void {
    const tile = this.visible.get(ev.action.id);
    if (tile) void tile.pending.then(() => this.notifyInspector(tile)).catch(() => {
      streamDeck.logger.warn("Inspector unavailable");
    });
  }

  override onSendToPlugin(ev: SendToPluginEvent<Stored, Stored>): void {
    const patch = ev.payload;
    if (!patch || typeof patch !== "object") return;
    this.update(ev.action.id, async (tile) => {
      const changes: Partial<Settings> = {};
      if (typeof patch.symbol === "string") changes.symbol = patch.symbol;
      if (typeof patch.view === "number" && Number.isInteger(patch.view) && patch.view >= 1 && patch.view <= 4) {
        changes.view = patch.view;
      }
      if (patch.provider === "yahoo" || patch.provider === "finnhub") changes.provider = patch.provider;
      if (typeof patch.apiKey === "string") {
        const id = tile.settings.keyId;
        changes.keyId = await saveKey(id, patch.apiKey.trim());
        for (const other of this.visible.values()) {
          if (id && other !== tile && other.settings.keyId === id) this.refresh(other);
        }
      }
      await this.persist(tile, changes);
      if (typeof patch.apiKey === "string") {
        tile.preview = undefined;
        await this.notifyInspector(tile);
      }
    });
  }

  private async notifyInspector(tile: Tile): Promise<void> {
    if (streamDeck.ui.action?.id !== tile.action.id) return;
    const hasKey = Boolean(await readKey(tile.settings.keyId));
    if (streamDeck.ui.action?.id === tile.action.id && this.visible.get(tile.action.id) === tile) {
      await streamDeck.ui.sendToPropertyInspector({ hasKey, view: tile.settings.view, ...tile.preview });
    }
  }

  private async persist(tile: Tile, patch: Partial<Settings>): Promise<void> {
    if (this.visible.get(tile.action.id) !== tile) return;
    const next = normalize({ ...tile.settings, ...patch });
    await tile.action.setSettings(next);
    tile.settings = next;
  }

  // Order settings changes per key, but never queue a tap behind a market request.
  private update(id: string, change: (tile: Tile) => Promise<void>): void {
    const tile = this.visible.get(id);
    if (!tile) return;
    const revision = ++tile.revision;
    tile.pending = tile.pending.then(async () => {
      if (this.visible.get(id) !== tile) return;
      await change(tile);
      if (tile.revision === revision) {
        tile.preview = undefined;
        this.refresh(tile);
      }
    }).catch(() => {
      streamDeck.logger.error("Unable to update key settings");
      if (this.visible.get(id) === tile && tile.revision === revision) {
        void tile.action.showAlert().catch(() => {});
        if (streamDeck.ui.action?.id === id) {
          void streamDeck.ui.sendToPropertyInspector({ notice: "SAVE ERROR" }).catch(() => {});
        }
      }
    });
  }

  private refresh(tile: Tile): void {
    const revision = ++tile.revision;
    void this.render(tile, revision).catch(() => streamDeck.logger.warn("Unable to update tile"));
  }

  private async render(tile: Tile, revision: number): Promise<void> {
    const { action, settings } = tile;
    const current = () => this.visible.get(action.id) === tile && tile.revision === revision;
    const { symbol, provider, view } = settings;
    const label = settings.displayTitle || symbol;
    let svg: string | undefined;
    let timestamp = 0;
    let notice = "";
    if (symbol) {
      try {
        const token = provider === "finnhub" ? await readKey(settings.keyId) : "";
        if (!current()) return;
        const quoteResult = await getQuote(symbol, provider, token);
        if (!current()) return;
        timestamp = quoteResult.quote.timestamp ?? 0;
        const range = ranges[view];
        let series;
        if (range) {
          try {
            series = await getSeries(symbol, provider, range, quoteResult.quote, token);
          } catch (error) {
            notice = error instanceof MarketError && error.message === "ACCESS" ? "ACCESS" : "NO CHART";
          }
        }
        svg = buildTileSvg({ symbol: label, view, quoteResult, series, warning: notice }, await activeTheme());
      } catch (error) {
        if (!current()) return;
        notice = error instanceof MarketError ? error.message : "OFFLINE";
        streamDeck.logger.warn(`${provider} view ${view} unavailable (${notice})`);
        svg = buildMessageSvg(label, notice, await activeTheme());
      }
    }
    if (!current()) return;
    const image = svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : "";
    tile.preview = { image, timestamp, notice };
    await action.setTitle(svg ? "" : undefined);
    if (current()) await action.setImage(image || undefined);
    if (current()) await this.notifyInspector(tile);
  }
}
