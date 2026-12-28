import { activeTheme, onThemeChange } from "./theme.ts";
import streamDeck, {
  type KeyAction, type KeyDownEvent, type SendToPluginEvent, SingletonAction,
  type PropertyInspectorDidAppearEvent, type WillAppearEvent, type WillDisappearEvent
} from "@elgato/streamdeck";
import { MarketError } from "../api/providers.ts";
import { getReading, radarViews } from "../api/radar.ts";
import { radarSvg } from "../render/radar.ts";
import { buildMessageSvg } from "../render/tiles.ts";

type Settings = { view?: number; pinned?: boolean };
type Tile = { action: KeyAction<Settings>; view: number; pinned: boolean; revision: number; image?: string };

export class RiskRadar extends SingletonAction<Settings> {
  override readonly manifestId = "com.exension.stocks.v2.radar";
  private readonly visible = new Map<string, Tile>();

  constructor() {
    super();
    const refresh = () => {
      for (const tile of this.visible.values()) this.refresh(tile);
    };
    onThemeChange(refresh);
    setInterval(refresh, 15 * 60_000).unref();
  }

  override onWillAppear(ev: WillAppearEvent<Settings>): void {
    if (!ev.action.isKey()) return;
    const view = ev.payload.settings.view ?? 0;
    const tile = {
      action: ev.action, view: Number.isInteger(view) && radarViews[view] ? view : 0,
      pinned: ev.payload.settings.pinned === true, revision: 0
    };
    this.visible.set(ev.action.id, tile);
    this.refresh(tile);
  }

  override onWillDisappear(ev: WillDisappearEvent<Settings>): void {
    this.visible.delete(ev.action.id);
  }

  override onKeyDown(ev: KeyDownEvent<Settings>): void {
    const tile = this.visible.get(ev.action.id);
    if (!tile || tile.pinned) return;
    tile.view = (tile.view + 1) % radarViews.length;
    this.save(tile);
  }

  override onPropertyInspectorDidAppear(ev: PropertyInspectorDidAppearEvent<Settings>): void {
    const tile = this.visible.get(ev.action.id);
    if (tile) this.notify(tile);
  }

  override onSendToPlugin(ev: SendToPluginEvent<Settings, Settings>): void {
    const tile = this.visible.get(ev.action.id);
    if (!tile || !ev.payload) return;
    const {view, pinned} = ev.payload;
    if (typeof view === "number" && Number.isInteger(view) && radarViews[view]) tile.view = view;
    else if (typeof pinned === "boolean") tile.pinned = pinned;
    else return;
    this.save(tile);
  }

  private notify(tile: Tile): void {
    if (streamDeck.ui.action?.id !== tile.action.id) return;
    const {view, pinned, image} = tile;
    void streamDeck.ui.sendToPropertyInspector({ view, pinned, image })
      .catch(() => streamDeck.logger.warn("Radar inspector unavailable"));
  }

  private save(tile: Tile): void {
    void tile.action.setSettings({ view: tile.view, pinned: tile.pinned })
      .catch(() => streamDeck.logger.warn("Radar view not saved"));
    tile.image = undefined;
    this.notify(tile);
    this.refresh(tile);
  }

  private refresh(tile: Tile): void {
    const revision = ++tile.revision;
    const {action, view} = tile;
    const [title, field] = radarViews[view];
    void activeTheme().then(theme => getReading(field)
      .then(snapshot => radarSvg(snapshot, view, theme))
      .catch(error => buildMessageSvg(title, error instanceof MarketError ? error.message : "OFFLINE", theme)))
      .then(svg => {
        if (tile.revision !== revision || this.visible.get(action.id) !== tile) return;
        tile.image = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        this.notify(tile);
        return action.setImage(tile.image);
      })
      .catch(() => streamDeck.logger.warn("Radar image not sent"));
  }
}
