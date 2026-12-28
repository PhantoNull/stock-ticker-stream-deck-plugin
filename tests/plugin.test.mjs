import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { defaults } from "../src/api/desk-config.ts";
import { palettes } from "../src/render/style.ts";
import { WebSocketServer } from "ws";

const dir = "com.exension.stocks.v2.sdPlugin";
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json")));
const action = manifest.Actions[0].UUID;

test("manifest and package agree on the release version", () => {
  const pkg = JSON.parse(readFileSync("package.json"));
  assert.equal(manifest.Version, pkg.version + ".0");
});

test("SDK handshake, secret migration, chart fallback and stale key events", {timeout: 15000}, async t => {
  const cwd = mkdtempSync(join(tmpdir(), "stocks-test-"));
  copyFileSync(join(dir, "manifest.json"), join(cwd, "manifest.json"));
  const server = new WebSocketServer({port: 0, host: "127.0.0.1"});
  await once(server, "listening");
  const connected = once(server, "connection");
  const info = {application: {version: "7.1.0.0", language: "en"}, devices: [{id: "device", type: 0}]};
  const child = spawn(process.execPath, [
    "--import", new URL("mock-market.mjs", import.meta.url).href,
    resolve(dir, manifest.CodePath), "-port", String(server.address().port),
    "-pluginUUID", manifest.UUID, "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)
  ], {cwd, windowsHide: true});
  const closed = once(child, "close");
  t.after(async () => {
    child.kill();
    for (const client of server.clients) client.terminate();
    server.close();
    await closed;
    rmSync(cwd, {recursive: true, force: true});
  });
  let logs = "";
  for (const pipe of [child.stdout, child.stderr]) pipe.on("data", chunk => { logs += chunk; });
  const [socket] = await Promise.race([connected, closed.then(() => { throw Error("Plugin exited during startup"); })]);
  const messages = [];
  socket.on("message", data => messages.push(JSON.parse(data)));
  const send = (event, payload = {}, context = "key") =>
    socket.send(JSON.stringify({event, payload, context, action, device: "device"}));
  const appear = (settings, context) => send("willAppear", {
    controller: "Keypad", coordinates: {row: 0, column: 0}, settings
  }, context);
  async function waitFor(event, match = () => true) {
    for (let i = 0; i < 300; i++) {
      const message = messages.find(m => m.event === event && match(m));
      if (message) return message;
      await delay(10);
    }
    assert.fail("Missing " + event + " after " + messages.map(m => m.event).join(", "));
  }
  const image = m => decodeURIComponent(m.payload.image ?? "");
  await waitFor("registerPlugin");
  const apiKey = "simulated-private-key";
  appear({symbol: "AAPL", apiKey, provider: "finnhub", view: 2});
  appear({symbol: "OTHER", apikey: apiKey, provider: "yahoo"}, "other");
  const request = await waitFor("getGlobalSettings");
  socket.send(JSON.stringify({event: "didReceiveGlobalSettings", id: request.id, payload: {settings: {desk: JSON.stringify({...defaults, theme:"Ocean"})}}}));
  const globals = await waitFor("setGlobalSettings");
  const migrated = await waitFor("setSettings", m => m.context === "key");
  assert.equal(globals.payload.finnhubKeys[migrated.payload.keyId], apiKey);
  const other = await waitFor("setSettings", m => m.context === "other");
  assert.equal(other.payload.keyId, migrated.payload.keyId);
  const fallback = await waitFor("setImage", m => image(m).includes("ACCESS"));
  assert.match(image(fallback), /110\.00/);
  assert.ok(image(fallback).includes(palettes.Ocean.base), "Startup before Desk is visible");
  send("propertyInspectorDidAppear");
  await waitFor("sendToPropertyInspector", m => m.payload.hasKey);
  send("keyDown", {settings: {}});
  send("keyDown", {settings: {}});
  await waitFor("setSettings", m => m.payload.view === 4);
  send("sendToPlugin", {symbol: "SLOW", provider: "yahoo"});
  await waitFor("setSettings", m => m.payload.symbol === "SLOW");
  send("sendToPlugin", {symbol: "FAST"});
  const latest = await waitFor("setImage", m => image(m).includes("FAST"));
  assert.match(image(latest), />Y<\/text>/);
  send("sendToPlugin", {symbol: "FAIL"});
  await waitFor("setImage", m => image(m).includes("OFFLINE"));
  send("sendToPlugin", {apiKey: ""});
  await waitFor("sendToPropertyInspector", m => !m.payload.hasKey);
  await waitFor("setGlobalSettings", m => Object.keys(m.payload.finnhubKeys).length === 0);
  send("sendToPlugin", {apiKey});
  const restored = await waitFor("setGlobalSettings", m =>
    Object.values(m.payload.finnhubKeys).includes(apiKey) && !m.payload.finnhubKeys[migrated.payload.keyId]);
  send("sendToPlugin", {symbol: "SLOW"});
  send("willDisappear", {controller: "Keypad"});
  await delay(400);
  assert.ok(!messages.some(m => m.event === "setImage" && image(m).includes("SLOW")));
  const radar = (event, settings) => socket.send(JSON.stringify({
    action: manifest.Actions[1].UUID, event, context: "radar", device: "device",
    payload: {controller: "Keypad", coordinates: {row: 0, column: 2}, settings}
  }));
  radar("willAppear", {});
  await waitFor("setImage", m => m.context === "radar" && image(m).includes("MIX"));
  radar("keyDown", {});
  radar("keyDown", {});
  await waitFor("setImage", m => m.context === "radar" && image(m).includes("SPY / GLD"));
  await waitFor("setSettings", m => m.context === "radar" && m.payload.view === 2);
  const configure = patch => socket.send(JSON.stringify({
    action: manifest.Actions[1].UUID, event: "sendToPlugin", context: "radar", device: "device", payload: patch
  }));
  radar("propertyInspectorDidAppear", {});
  configure({view: 7});
  await waitFor("setImage", m => m.context === "radar" && image(m).includes("355 bp"));
  configure({pinned: true});
  await waitFor("sendToPropertyInspector", m => m.payload.view === 7 && m.payload.pinned && m.payload.image);
  radar("keyDown", {});
  configure({view: 11});
  await waitFor("setImage", m => m.context === "radar" && image(m).includes("HYG / IEF"));
  assert.ok(!messages.some(m => m.event === "setSettings" && m.context === "radar" && m.payload.view === 8));
  configure({pinned: false});
  radar("keyDown", {});
  await waitFor("setSettings", m => m.context === "radar" && m.payload.view === 0 && !m.payload.pinned);
  const wall = (event, column, settings = {}) => socket.send(JSON.stringify({
    action: manifest.Actions[2].UUID, event, context: "wall" + column, device: "device",
    payload: event === "sendToPlugin" ? settings : {controller: "Keypad", coordinates: {row: 0, column}, settings}
  }));
  const displayed = (column, text) => waitFor("setImage", m => m.context === "wall" + column && image(m).includes(text));
  for (const column of [3,0,2,1]) wall("willAppear", column);
  await displayed(0, "SPY");
  await displayed(1, "RISING");
  await displayed(3, "XLK");
  wall("propertyInspectorDidAppear", 3);
  await waitFor("sendToPropertyInspector", m => m.payload.images?.length === 3);
  wall("keyDown", 3);
  await displayed(0, "XLK");
  wall("keyDown", 2);
  await displayed(1, "BEAT SPY");
  wall("keyDown", 0);
  await displayed(0, "40D");
  wall("sendToPlugin", 3, {days: 5});
  await waitFor("setSettings", m => m.context === "wall1" && m.payload.days === 5 && m.payload.relative);
  await displayed(0, "5D");
  wall("willDisappear", 1);
  await waitFor("sendToPropertyInspector", m => m.payload.images?.length === 1 && m.payload.size === 3);
  await displayed(2, "XLK");
  for (const column of [0,2,3]) wall("willDisappear", column);
  const desk = (event,index,body) => socket.send(JSON.stringify({
    action:manifest.Actions[3].UUID, event, context:"desk"+index, device:"device",
    payload:body??{controller:"Keypad", coordinates:{row:Math.floor(index/5),column:index%5}, settings:{}}
  }));
  for(let i=0;i<14;i++) desk("willAppear",i);
  await waitFor("setImage",m=>m.context==="desk5" && image(m).includes("Rotate"));
  desk("propertyInspectorDidAppear",5);
  await waitFor("sendToPropertyInspector",m=>m.payload.images?.length===14);
  // Keep different action types visible, including a quote that is still in flight.
  wall("willAppear", 0);
  await displayed(0, palettes.Ocean.base);
  appear({symbol: "LATE", provider:"yahoo"}, "late");
  await delay(30);
  const mark = messages.length;
  desk("keyDown",12); // Ocean -> Night
  for (const id of ["desk5", "desk12", "other", "late", "radar", "wall0"]) {
    await waitFor("setImage", m => m.context === id && messages.indexOf(m) >= mark && image(m).includes(palettes.Night.base));
  }
  assert.ok(!messages.slice(mark).some(m => m.event === "setImage" && m.context === "late" && image(m).includes(palettes.Ocean.base)));
  wall("willDisappear", 0);
  desk("sendToPlugin",5,{field:"theme",value:"Mono"});
  await waitFor("setImage", m => m.context === "desk12" && image(m).includes(">Mono<"));
  wall("willAppear", 0);
  await displayed(0, palettes.Mono.base);
  wall("willDisappear", 0);
  desk("keyDown",5);
  await waitFor("setImage",m=>m.context==="desk2" && image(m).includes("XLK"));
  desk("sendToPlugin",5,{field:"positions",value:"MOCK,2,111.22,TECH"});
  const saved=await waitFor("setGlobalSettings",m=>JSON.parse(m.payload.desk).positions.length);
  assert.deepEqual(saved.payload.finnhubKeys,restored.payload.finnhubKeys);
  desk("sendToPlugin",5,{view:"Portfolio"});
  await waitFor("setImage",m=>m.context==="desk0" && image(m).includes("Reveal"));
  assert.ok(!messages.some(m=>m.event!=="setGlobalSettings" && JSON.stringify(m).includes("111.22")));
  for(let i=0;i<14;i++) desk("willDisappear",i);
  for (const m of messages.filter(m => m.event !== "setGlobalSettings")) {
    assert.ok(!JSON.stringify(m).includes(apiKey), "Credential leaked to " + m.event);
  }
  for (const file of readdirSync(join(cwd, "logs"))) logs += readFileSync(join(cwd, "logs", file), "utf8");
  assert.match(logs, /OFFLINE/);
  assert.ok(!logs.includes(apiKey), "Credential leaked to logs");
});
