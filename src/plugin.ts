import streamDeck from "@elgato/streamdeck";

import { StocksAction } from "./actions/stocks.ts";
import { RiskRadar } from "./actions/radar.ts";
streamDeck.logger.setLevel("info");
streamDeck.actions.registerAction(new StocksAction());
streamDeck.actions.registerAction(new RiskRadar());
void streamDeck.connect().catch(() => {
  streamDeck.logger.error("Failed to connect to Stream Deck");
  process.exitCode = 1;
});
