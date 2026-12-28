// Preloaded only in the simulated plugin process. No external requests.
import { setTimeout as delay } from "node:timers/promises";

globalThis.fetch = async (url, init) => {
  if (url.hostname === "fred.stlouisfed.org") {
    const dates = Array.from({length: 42}, (_, i) =>
      new Date(Date.now() - (42 - i) * 86400000).toISOString().slice(0, 10));
    return new Response(["observation_date,BAMLH0A0HYM2", ...dates.map(d => d + ",3.55")].join("\n"));
  }
  if (url.hostname === "finnhub.io") {
    if (url.searchParams.has("token") || !init.headers["X-Finnhub-Token"]) {
      throw new Error("Invalid credential transport");
    }
    if (url.pathname.endsWith("/quote")) return Response.json({c: 110, pc: 100});
    if (url.pathname.endsWith("/market-status")) return Response.json({session: "regular"});
    return new Response(null, {status: 403});
  }
  if (/\/(SLOW|LATE)$/.test(url.pathname)) await delay(250);
  if (url.pathname.endsWith("/FAIL")) throw new Error("simulated-private-key");
  if (url.searchParams.get("range") === "3mo") {
    const today = Math.floor(Date.now() / 86_400_000) * 86_400;
    const timestamp = Array.from({length: 44}, (_, i) => today + (i - 43) * 86400 + 15 * 3600);
    return Response.json({chart: {result: [{
      meta: {currentTradingPeriod: {regular: {start: today + 14 * 3600, end: today + 21 * 3600}}},
      timestamp, indicators: {adjclose: [{adjclose: timestamp.map((_, i) => 100 + i)}]}
    }]}});
  }
  return Response.json({chart: {result: [{
    meta: {regularMarketPrice: 123, previousClose: 100, chartPreviousClose: 90},
    indicators: {quote: [{close: [91, 100, 123]}]}
  }]}});
};
