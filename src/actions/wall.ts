import { activeTheme, onThemeChange } from "./theme.ts";
import streamDeck, {
  type KeyAction, type KeyDownEvent, type PropertyInspectorDidAppearEvent, type SendToPluginEvent,
  SingletonAction, type WillAppearEvent, type WillDisappearEvent
} from "@elgato/streamdeck";
import { layout, options, problem, snapshot, symbols, tap, type WallSettings } from "../api/wall.ts";
import { wallImages } from "../render/wall.ts";
import { buildMessageSvg } from "../render/tiles.ts";

type Stored = Partial<WallSettings>;
type Tile = { action: KeyAction<Stored>; row: number; column: number; settings: Stored };
type Board = {
  tiles: Map<string, Tile>;
  pending?: NodeJS.Timeout;
  revision: number;
  preview?: { images: string[]; date: string };
};

function describe(board: Board) {
  const { keys } = layout([...board.tiles.values()], false);
  // Duplicates share the same saved state. A newly dropped blank key must
  // not reset an existing wall, regardless of SDK arrival order.
  const settings = options(keys.find(key => key.settings.days !== undefined)?.settings ?? {});
  return { ...layout(keys, settings.wide), settings };
}

export class MarketWall extends SingletonAction<Stored> {
  override readonly manifestId = "com.exension.stocks.v2.wall";
  private readonly boards = new Map<string, Board>();

  constructor() {
    super();
    const refresh = () => {
      for (const board of this.boards.values()) this.schedule(board);
    };
    onThemeChange(refresh);
    setInterval(refresh, 15 * 60_000).unref();
  }

  override onWillAppear(ev: WillAppearEvent<Stored>) {
    if (!ev.action.isKey() || !ev.action.coordinates) return;
    const id = ev.action.device.id;
    const board = this.boards.get(id) ?? { tiles: new Map<string, Tile>(), revision: 0 };
    this.boards.set(id, board);
    board.tiles.set(ev.action.id, { action: ev.action, ...ev.action.coordinates, settings: ev.payload.settings });
    this.schedule(board);
  }

  override onWillDisappear(ev: WillDisappearEvent<Stored>) {
    const id = ev.action.device.id;
    const board = this.boards.get(id);
    if (!board || !board.tiles.delete(ev.action.id)) return;
    this.schedule(board);
    if (!board.tiles.size) this.boards.delete(id);
  }

  override onKeyDown(ev: KeyDownEvent<Stored>) {
    const board = this.boards.get(ev.action.device.id);
    if (!board) return;
    const { keys, width, settings } = describe(board);
    const index = keys.findIndex(t => t.action.id === ev.action.id);
    if (index >= 0) this.save(board, tap(settings, width, index));
  }

  override onPropertyInspectorDidAppear(ev: PropertyInspectorDidAppearEvent<Stored>) {
    const board = this.boards.get(ev.action.device.id);
    if (board) this.notify(board);
  }

  override onSendToPlugin(ev: SendToPluginEvent<Stored, Stored>) {
    const board = this.boards.get(ev.action.device.id);
    if (!board?.tiles.has(ev.action.id) || !ev.payload) return;
    const { days, relative, wide, focus } = ev.payload;
    const { settings } = describe(board);
    if (days === 5 || days === 20 || days === 40) settings.days = days;
    else if (typeof relative === "boolean") settings.relative = relative;
    else if (typeof wide === "boolean") settings.wide = wide;
    else if (typeof focus === "string" && symbols.includes(focus)) settings.focus = focus;
    else return this.notify(board);
    this.save(board, settings);
  }

  private save(board: Board, settings: WallSettings) {
    for (const tile of board.tiles.values()) {
      tile.settings = settings;
      void tile.action.setSettings(settings).catch(() => streamDeck.logger.warn("Wall settings unavailable"));
    }
    this.schedule(board);
  }

  private notify(board: Board) {
    const id = streamDeck.ui.action?.id;
    if (!id || !board.tiles.has(id)) return;
    const { settings, keys, width } = describe(board);
    void streamDeck.ui.sendToPropertyInspector({
      ...settings, symbols, width, size: keys.length, ...board.preview
    }).catch(() => streamDeck.logger.warn("Wall inspector unavailable"));
  }

  private schedule(board: Board) {
    clearTimeout(board.pending);
    const revision = ++board.revision;
    board.preview = undefined;
    if (!board.tiles.size) return;
    // The host sends a separate event for each key when a page opens.
    board.pending = setTimeout(() => {
      this.notify(board);
      void this.paint(board, revision).catch(() => streamDeck.logger.warn("Wall refresh failed"));
    }, 85);
  }

  private async paint(board: Board, revision: number) {
    const { settings, keys, width } = describe(board);
    let date = "";
    let frames: string[];
    const theme = await activeTheme();
    if (board.revision !== revision) return;
    try {
      const data = await snapshot(settings, keys.length - width);
      date = data.date;
      frames = wallImages(settings, width, keys.length, data, theme);
    } catch (error) {
      frames = keys.map(() => buildMessageSvg("WALL", problem(error), theme));
    }
    if (board.revision !== revision) return;
    const images = frames.map(svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
    board.preview = { images: images.slice(0, width), date };
    this.notify(board);
    await Promise.all(keys.map(({ action }, index) => action.setImage(images[index])));
  }
}
