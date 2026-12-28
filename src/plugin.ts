import streamDeck from "@elgato/streamdeck";

import { StocksAction } from "./actions/stocks.ts";
import { RiskRadar } from "./actions/radar.ts";
import { MarketWall } from "./actions/wall.ts";
import { MarketDesk } from "./actions/desk.ts";
streamDeck.logger.setLevel("info");
streamDeck.actions.registerAction(new StocksAction());
streamDeck.actions.registerAction(new RiskRadar());
streamDeck.actions.registerAction(new MarketWall());
streamDeck.actions.registerAction(new MarketDesk());
void streamDeck.connect().catch(() => {
  streamDeck.logger.error("Failed to connect to Stream Deck");
  process.exitCode = 1;
});
