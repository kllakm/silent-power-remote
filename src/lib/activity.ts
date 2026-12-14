import { androidControls } from "@/lib/android-controls";
import type { PairedPC } from "@/lib/pcs";
import type { QuickAction } from "@/lib/settings";

export const ACTIVITY_STORAGE_KEY = "pc_activity";
export const ACTIVITY_EVENT = "pc-activity-changed";
export const ACTIVITY_LIMIT = 100;

export type ActivityAction = Exclude<QuickAction, "none">;
export type ActivityKind =
  | "request_accepted"
  | "request_forwarded"
  | "request_rejected"
  | "request_unconfirmed"
  | "wake_sent"
  | "wake_failed"
  | "reachable"
  | "startup_unconfirmed";

export interface ActivityEvent {
  id: string;
  pcId: string;
  pcName: string;
  action: ActivityAction;
  kind: ActivityKind;
  at: number;
  source: "app" | "shortcut";
  via?: "lan" | "cloud";
  detail?: string;
}

export type ActivityInput = Pick<ActivityEvent, "action" | "kind" | "source"> &
  Partial<Pick<ActivityEvent, "via" | "detail">>;

const actions: ActivityAction[] = ["shutdown", "restart", "sleep", "lock", "wake"];
const kinds: ActivityKind[] = [
  "request_accepted",
  "request_forwarded",
  "request_rejected",
  "request_unconfirmed",
  "wake_sent",
  "wake_failed",
  "reachable",
  "startup_unconfirmed",
];
const actionLabels: Record<ActivityAction, string> = {
  shutdown: "Shut down",
  restart: "Restart",
  sleep: "Sleep",
  lock: "Lock",
  wake: "Wake",
};

function validEvent(value: unknown): value is ActivityEvent {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const event = value as Record<string, unknown>;
  return (
    typeof event["id"] === "string" &&
    event["id"].length > 0 &&
    event["id"].length <= 100 &&
    typeof event["pcId"] === "string" &&
    event["pcId"].length > 0 &&
    event["pcId"].length <= 200 &&
    typeof event["pcName"] === "string" &&
    event["pcName"].length > 0 &&
    event["pcName"].length <= 200 &&
    actions.includes(event["action"] as ActivityAction) &&
    kinds.includes(event["kind"] as ActivityKind) &&
    typeof event["at"] === "number" &&
    Number.isFinite(event["at"]) &&
    event["at"] > 0 &&
    event["at"] <= 8.64e15 &&
    (event["source"] === "app" || event["source"] === "shortcut") &&
    (event["via"] === undefined || event["via"] === "lan" || event["via"] === "cloud") &&
    (event["detail"] === undefined ||
      (typeof event["detail"] === "string" && event["detail"].length <= 500))
  );
}

function readBrowserActivity(): ActivityEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(ACTIVITY_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(validEvent).slice(0, ACTIVITY_LIMIT) : [];
  } catch {
    return [];
  }
}

function writeBrowserActivity(events: ActivityEvent[]): void {
  window.localStorage.setItem(
    ACTIVITY_STORAGE_KEY,
    JSON.stringify(events.slice(0, ACTIVITY_LIMIT)),
  );
  window.dispatchEvent(new Event(ACTIVITY_EVENT));
}

function createEvent(pc: PairedPC, input: ActivityInput): ActivityEvent {
  const id =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return {
    id,
    pcId: pc.id,
    pcName: pc.name,
    action: input.action,
    kind: input.kind,
    at: Date.now(),
    source: input.source,
    ...(input.via ? { via: input.via } : {}),
    ...(input.detail ? { detail: input.detail.slice(0, 500) } : {}),
  };
}

/** History is best effort: a storage problem must never change a power command's outcome. */
export async function recordActivity(pc: PairedPC, input: ActivityInput): Promise<void> {
  if (typeof window === "undefined") return;
  const event = createEvent(pc, input);
  try {
    const plugin = await androidControls();
    if (plugin) {
      try {
        await plugin.recordActivity({ event });
        window.dispatchEvent(new Event(ACTIVITY_EVENT));
        return;
      } catch {
        // Keep a browser fallback if native history is temporarily unavailable.
      }
    }
    writeBrowserActivity([event, ...readBrowserActivity()]);
  } catch {
    // The command result remains authoritative when activity storage is unavailable.
  }
}

export async function loadActivity(pcId: string): Promise<ActivityEvent[]> {
  const browser = readBrowserActivity();
  let native: ActivityEvent[] = [];
  try {
    const plugin = await androidControls();
    if (plugin) {
      const result = await plugin.getActivity();
      native = Array.isArray(result.events) ? result.events.filter(validEvent) : [];
    }
  } catch {
    // Browser events remain available if the native store cannot be read.
  }
  return [...native, ...browser]
    .filter(
      (event, index, all) =>
        event.pcId === pcId && all.findIndex((candidate) => candidate.id === event.id) === index,
    )
    .sort((a, b) => b.at - a.at)
    .slice(0, ACTIVITY_LIMIT);
}

export async function clearActivity(pcId: string): Promise<void> {
  let nativeFailed = false;
  try {
    const plugin = await androidControls();
    if (plugin) {
      try {
        await plugin.clearActivity({ pcId });
      } catch {
        nativeFailed = true;
      }
    }
    if (typeof window !== "undefined") {
      writeBrowserActivity(readBrowserActivity().filter((event) => event.pcId !== pcId));
    }
  } catch {
    nativeFailed = true;
  }
  if (nativeFailed)
    throw new Error("Some Android shortcut events could not be cleared. Please try again.");
}

export function subscribeActivity(listener: () => void): () => void {
  window.addEventListener(ACTIVITY_EVENT, listener);
  window.addEventListener("storage", listener);
  window.addEventListener("focus", listener);
  return () => {
    window.removeEventListener(ACTIVITY_EVENT, listener);
    window.removeEventListener("storage", listener);
    window.removeEventListener("focus", listener);
  };
}

export function activityText(event: ActivityEvent): { title: string; detail: string } {
  const label = actionLabels[event.action];
  const origin =
    event.source === "shortcut"
      ? "Quick Settings or widget"
      : event.via === "cloud"
        ? "Cloud relay"
        : event.via === "lan"
          ? "Local network"
          : "SilentPower app";
  switch (event.kind) {
    case "request_accepted":
      return {
        title: `${label} request accepted`,
        detail: `${origin}. The PC accepted the request. This does not confirm that the action completed.`,
      };
    case "request_forwarded":
      return {
        title: `${label} request forwarded`,
        detail: `${origin}. The relay forwarded the signed request. PC acceptance and action completion are not confirmed.`,
      };
    case "request_rejected":
      return {
        title: `${label} request not accepted`,
        detail: event.detail || `${origin}. No successful response was received from the PC.`,
      };
    case "request_unconfirmed":
      return {
        title: `${label} outcome not confirmed`,
        detail: `${origin}. ${event.detail ? `${event.detail} ` : ""}The command may have been delivered. Check the PC before trying again.`,
      };
    case "wake_sent":
      return {
        title: "Wake signal sent",
        detail: `${origin}. A local-network wake packet was sent. Startup is not confirmed.`,
      };
    case "wake_failed":
      return {
        title: "Wake signal not sent",
        detail: event.detail || "No wake packet could be sent.",
      };
    case "reachable":
      return {
        title: "PC became reachable",
        detail:
          "Connectivity was confirmed. This does not confirm that the desktop is fully loaded or unlocked.",
      };
    case "startup_unconfirmed":
      return {
        title: "Startup not confirmed",
        detail:
          event.detail ||
          "The wake signal was sent, but the PC did not become reachable during the check. It may still start.",
      };
  }
}
