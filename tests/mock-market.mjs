// Preloaded only in the simulated plugin process. No external requests.
import { setTimeout as delay } from "node:timers/promises";

globalThis.fetch = async (url, init) => {
  if (url.hostname === "finnhub.io") {
    if (url.searchParams.has("token") || !init.headers["X-Finnhub-Token"]) {
      throw new Error("Invalid credential transport");
    }
    if (url.pathname.endsWith("/quote")) return Response.json({c: 110, pc: 100});
    if (url.pathname.endsWith("/market-status")) return Response.json({session: "regular"});
    return new Response(null, {status: 403});
  }
  if (url.pathname.endsWith("/SLOW")) await delay(250);
  if (url.pathname.endsWith("/FAIL")) throw new Error("simulated-private-key");
  return Response.json({chart: {result: [{
    meta: {regularMarketPrice: 123, previousClose: 100, chartPreviousClose: 90},
    indicators: {quote: [{close: [91, 100, 123]}]}
  }]}});
};
