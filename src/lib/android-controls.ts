import { RELAY_URL } from "@/config/links";
import { loadPCs } from "@/lib/pcs";
import { loadSettings } from "@/lib/settings";
import type { QuickAction } from "@/lib/settings";
import type { ActivityEvent } from "@/lib/activity";

export interface TileAssignment {
  slot: number;
  deviceId: string;
  action: Exclude<QuickAction, "none">;
}
interface NativeControls {
  getAppearance(): Promise<{ dark: boolean; reducedMotion: boolean }>;
  addListener(
    event: "appearanceChanged",
    callback: (appearance: { dark: boolean; reducedMotion: boolean }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
  sync(options: {
    pcs: ReturnType<typeof loadPCs>;
    confirmPower: boolean;
    theme: string;
    relayUrl: string;
    relayEnabled: boolean;
  }): Promise<void>;
  getTiles(): Promise<{ tiles: TileAssignment[] }>;
  setTile(options: TileAssignment): Promise<void>;
  clearTile(options: { slot: number }): Promise<void>;
  requestTile(options: { slot: number }): Promise<{ result: string }>;
  requestWidget(options: { full: boolean }): Promise<{ supported: boolean }>;
  recordActivity(options: { event: ActivityEvent }): Promise<void>;
  getActivity(): Promise<{ events: ActivityEvent[] }>;
  clearActivity(options: { pcId: string }): Promise<void>;
  discover(options: { pc: ReturnType<typeof loadPCs>[number] }): Promise<{ address?: unknown }>;
}
let controls: NativeControls | undefined;

export async function androidControls(): Promise<NativeControls | null> {
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (Capacitor.getPlatform() !== "android") return null;
  if (!controls) {
    const plugin = registerPlugin<NativeControls>("RemoteControls");
    // A Capacitor proxy exposes arbitrary properties, including `then`; never return it from an async function.
    controls = {
      getAppearance: () => plugin.getAppearance(),
      addListener: (event, callback) => plugin.addListener(event, callback),
      sync: (options) => plugin.sync(options),
      getTiles: () => plugin.getTiles(),
      setTile: (options) => plugin.setTile(options),
      clearTile: (options) => plugin.clearTile(options),
      requestTile: (options) => plugin.requestTile(options),
      requestWidget: (options) => plugin.requestWidget(options),
      recordActivity: (options) => plugin.recordActivity(options),
      getActivity: () => plugin.getActivity(),
      clearActivity: (options) => plugin.clearActivity(options),
      discover: (options) => plugin.discover(options),
    };
  }
  return controls;
}

/** Browser pairing remains the source of truth; Android receives an encrypted, device-only snapshot. */
export async function syncAndroidControls(): Promise<void> {
  const plugin = await androidControls();
  if (!plugin) return;
  const settings = loadSettings();
  await plugin.sync({
    pcs: loadPCs(),
    confirmPower: settings.confirmPower,
    theme: settings.theme,
    relayUrl: RELAY_URL,
    relayEnabled: settings.relayEnabled,
  });
}
