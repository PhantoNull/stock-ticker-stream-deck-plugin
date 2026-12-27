import streamDeck, {
  type KeyAction, type KeyDownEvent, SingletonAction, type WillAppearEvent, type WillDisappearEvent
} from "@elgato/streamdeck";
import { MarketError } from "../api/providers.ts";
import { getRadar } from "../api/radar.ts";
import { radarSvg, radarViews } from "../render/radar.ts";
import { buildMessageSvg } from "../render/tiles.ts";

type Settings = { view?: number };
type Tile = { action: KeyAction<Settings>; view: number; revision: number };

export class RiskRadar extends SingletonAction<Settings> {
  override readonly manifestId = "com.exension.stocks.v2.radar";
  private readonly visible = new Map<string, Tile>();

  constructor() {
    super();
    setInterval(() => {
      for (const tile of this.visible.values()) this.refresh(tile);
    }, 15 * 60_000).unref();
  }

  override onWillAppear(ev: WillAppearEvent<Settings>): void {
    if (!ev.action.isKey()) return;
    const view = ev.payload.settings.view ?? 0;
    const tile = {action: ev.action, view: Number.isInteger(view) && radarViews[view] ? view : 0, revision: 0};
    this.visible.set(ev.action.id, tile);
    this.refresh(tile);
  }

  override onWillDisappear(ev: WillDisappearEvent<Settings>): void {
    this.visible.delete(ev.action.id);
  }

  override onKeyDown(ev: KeyDownEvent<Settings>): void {
    const tile = this.visible.get(ev.action.id);
    if (!tile) return;
    tile.view = (tile.view + 1) % radarViews.length;
    void tile.action.setSettings({ view: tile.view }).catch(() => streamDeck.logger.warn("Radar view not saved"));
    this.refresh(tile);
  }

  private refresh(tile: Tile): void {
    const revision = ++tile.revision;
    const {action, view} = tile;
    void getRadar()
      .then(snapshot => radarSvg(snapshot, view))
      .catch(error => buildMessageSvg("RADAR", error instanceof MarketError ? error.message : "OFFLINE"))
      .then(svg => {
        if (tile.revision !== revision || this.visible.get(action.id) !== tile) return;
        return action.setImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
      })
      .catch(() => streamDeck.logger.warn("Radar image not sent"));
  }
}
