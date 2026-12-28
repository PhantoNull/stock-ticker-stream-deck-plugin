import { randomUUID } from "node:crypto";
import streamDeck from "@elgato/streamdeck";

type Globals = { finnhubKeys?: Record<string, string>; desk?: string };
let loading: Promise<Globals> | undefined;

function load(): Promise<Globals> {
  if (!loading) {
    loading = new Promise<Globals>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Settings timeout")), 5000);
      streamDeck.settings.getGlobalSettings<Globals>()
        .then(resolve, reject)
        .finally(() => clearTimeout(timer));
    }).catch((error) => {
      loading = undefined;
      throw error;
    });
  }
  return loading;
}

export async function readKey(id: string): Promise<string> {
  if (!id) return "";
  const keys = (await load()).finnhubKeys;
  return keys && Object.hasOwn(keys, id) ? keys[id] : "";
}

// Serialize read-modify-write when multiple legacy keys appear together.
let pending = Promise.resolve();
// Keep private dashboard inputs out of exported action settings. Use the same
// write queue as credentials, so concurrent updates never lose a key.
export async function readDesk() {
  return (await load()).desk;
}

export function writeDesk(desk: string) {
  const operation = pending.then(async () => {
    const globals = await load();
    await streamDeck.settings.setGlobalSettings({ ...globals, desk });
    globals.desk = desk;
  });
  pending = operation.catch(() => {});
  return operation;
}
export function saveKey(id: string, token: string): Promise<string> {
  const operation = pending.then(async () => {
    const globals = await load();
    const keys = { ...globals.finnhubKeys };
    if (token) {
      // A profile may contain many buttons with the same legacy token.
      if (!id) {
        const saved = Object.keys(keys).find((key) => keys[key] === token);
        if (saved) return saved;
      }
      id ||= randomUUID();
      keys[id] = token;
    } else {
      delete keys[id];
    }
    await streamDeck.settings.setGlobalSettings({ ...globals, finnhubKeys: keys });
    globals.finnhubKeys = keys;
    return token ? id : "";
  });
  pending = operation.then(() => {}, () => {});
  return operation;
}
