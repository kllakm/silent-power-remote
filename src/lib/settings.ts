import type { PowerAction } from "@/lib/pcs";

export type QuickAction = PowerAction | "wake" | "none";
export type RemoteTheme = "dark" | "light" | "system";
export const SETTINGS_EVENT = "remote-settings-changed";
export function resolveTheme(theme: RemoteTheme, systemDark: boolean): "dark" | "light" {
  return theme === "system" ? (systemDark ? "dark" : "light") : theme;
}

export interface RemoteSettings {
  swipeEnabled: boolean;
  swipeRight: QuickAction;
  swipeLeft: QuickAction;
  confirmPower: boolean;
  haptics: boolean;
  theme: RemoteTheme;
  relayEnabled: boolean;
}

export const SETTINGS_KEY = "remote_settings";
export const LAST_SEEN_KEY = "pc_last_seen";

export const DEFAULT_SETTINGS: RemoteSettings = {
  swipeEnabled: true,
  swipeRight: "wake",
  swipeLeft: "shutdown",
  confirmPower: true,
  haptics: true,
  theme: "dark",
  relayEnabled: true,
};

const QUICK: QuickAction[] = ["wake", "sleep", "shutdown", "restart", "lock", "none"];

/** Merge stored values over defaults, dropping anything malformed. */
export function parseSettings(raw: string | null): RemoteSettings {
  try {
    const o = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const bool = (k: keyof RemoteSettings) => (typeof o[k] === "boolean" ? (o[k] as boolean) : (DEFAULT_SETTINGS[k] as boolean));
    const act = (k: "swipeLeft" | "swipeRight") => (QUICK.includes(o[k] as QuickAction) ? (o[k] as QuickAction) : DEFAULT_SETTINGS[k]);
    return {
      swipeEnabled: bool("swipeEnabled"),
      confirmPower: bool("confirmPower"),
      haptics: bool("haptics"),
      relayEnabled: bool("relayEnabled"),
      swipeLeft: act("swipeLeft"),
      swipeRight: act("swipeRight"),
      theme: o["theme"] === "light" || o["theme"] === "system" ? o["theme"] : "dark",
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function loadSettings(): RemoteSettings {
  if (typeof window === "undefined") return { ...DEFAULT_SETTINGS };
  return parseSettings(window.localStorage.getItem(SETTINGS_KEY));
}

export function saveSettings(s: RemoteSettings): void {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

/** Shut down and restart lose work, so they ask first when confirmations are on. */
export function needsConfirm(action: QuickAction, s: RemoteSettings): boolean {
  return s.confirmPower && (action === "shutdown" || action === "restart");
}

export function loadLastSeen(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const o: unknown = JSON.parse(window.localStorage.getItem(LAST_SEEN_KEY) ?? "{}");
    return o && typeof o === "object" ? (o as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function markSeen(id: string, at = Date.now()): void {
  const all = loadLastSeen();
  all[id] = at;
  window.localStorage.setItem(LAST_SEEN_KEY, JSON.stringify(all));
}

export function formatLastSeen(at: number | undefined, now = Date.now()): string {
  if (!at) return "Never";
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 10) return "Now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}
