import { readDesk } from "./credentials.ts";
import { defaults, type Config } from "../api/desk-config.ts";
import { themeOf, type Theme } from "../render/style.ts";

// A profile can open on any action before a Desk key appears. Share its saved
// setting and expose only a theme name to the other three action types.
let saved: Promise<Config> | undefined;
const listeners = new Set<() => void>();

export function loadConfig() {
  return saved ??= readDesk().then(raw => {
    const config: Config = { ...defaults, ...(raw ? JSON.parse(raw) : {}) };
    config.theme = themeOf(config.theme);
    return config;
  }).catch(error => {
    saved = undefined;
    throw error;
  });
}

export async function activeTheme(): Promise<Theme> {
  try {
    return (await loadConfig()).theme;
  } catch {
    // A settings outage must not turn a valid public quote into a data error.
    return defaults.theme;
  }
}

// One listener per singleton action, never one per key or page.
export function onThemeChange(refresh: () => void) {
  listeners.add(refresh);
}

export function configSaved(previous: Config, next: Config) {
  saved = Promise.resolve(next);
  if (previous.theme !== next.theme) for (const refresh of listeners) refresh();
}
