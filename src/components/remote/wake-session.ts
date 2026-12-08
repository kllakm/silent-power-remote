import { toast } from "sonner";
import { sendWakeOnLan } from "@/lib/wol";
import { observeWake } from "@/lib/wake-monitor";
import type { PairedPC } from "@/lib/pcs";
import { markSeen } from "@/lib/settings";
import { recordActivity } from "@/lib/activity";

export interface WakeStatus {
  phase: "sending" | "waiting" | "online" | "unconfirmed" | "cancelled" | "error";
  title: string;
  detail: string;
}
const statuses = new Map<string, WakeStatus>();
const active = new Map<string, AbortController>();
const listeners = new Set<() => void>();
export const getWakeStatus = (id: string) => statuses.get(id) ?? null;
export function subscribeWake(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function stopWakeCheck(id: string) {
  active.get(id)?.abort();
}
function report(id: string, status: WakeStatus) {
  statuses.set(id, status);
  listeners.forEach((listener) => listener());
}

/** Shared by detail controls and PC-list swipes; repeated taps do not send duplicate packets. */
export async function wakePC(pc: PairedPC): Promise<void> {
  if (active.has(pc.id)) return;
  const controller = new AbortController();
  active.set(pc.id, controller);
  const toastId = `wake-${pc.id}`;
  const stop = { label: "Stop checking", onClick: () => stopWakeCheck(pc.id) };
  report(pc.id, {
    phase: "sending",
    title: "Sending wake signal…",
    detail: "Sending a local-network wake packet.",
  });
  toast.loading(`Sending wake signal to ${pc.name}…`, { id: toastId });
  let sent = false;
  try {
    await sendWakeOnLan(pc.mac, pc.ip);
    sent = true;
    void recordActivity(pc, { action: "wake", kind: "wake_sent", source: "app" });
    report(pc.id, {
      phase: "waiting",
      title: "Waiting for your PC…",
      detail:
        "Wake signal sent. Checking for up to one minute. This does not guarantee the PC will start.",
    });
    toast.loading(`Waiting for ${pc.name}…`, {
      id: toastId,
      description: "Wake signal sent. Checking for up to one minute.",
      action: stop,
    });
    const outcome = await observeWake(pc, { signal: controller.signal });
    if (outcome === "online") {
      try {
        markSeen(pc.id);
      } catch {
        /* storage failure must not contradict observed connectivity */
      }
      void recordActivity(pc, { action: "wake", kind: "reachable", source: "app" });
      report(pc.id, {
        phase: "online",
        title: "PC is online",
        detail:
          "Your PC is reachable. This confirms connectivity, not that the desktop is unlocked or fully loaded.",
      });
      toast.success(`${pc.name} is online`, {
        id: toastId,
        description: "PC connectivity confirmed.",
        action: undefined,
        duration: 5000,
      });
    } else if (outcome === "cancelled") {
      report(pc.id, {
        phase: "cancelled",
        title: "Stopped checking",
        detail:
          "The wake signal was already sent. Stopping this check does not stop the PC from starting.",
      });
      toast.message("Stopped checking", {
        id: toastId,
        description: "The wake signal was already sent.",
        action: undefined,
        duration: 5000,
      });
    } else {
      const detail =
        "The wake signal was sent, but your PC did not become reachable within one minute. It may still start. Use Test connection, check the local network and the PC's Wake-on-LAN settings.";
      void recordActivity(pc, {
        action: "wake",
        kind: "startup_unconfirmed",
        source: "app",
        detail,
      });
      report(pc.id, { phase: "unconfirmed", title: "Startup not confirmed", detail });
      toast.message(`Couldn't confirm ${pc.name} is online`, {
        id: toastId,
        description:
          "The wake signal was sent. Check the local network and PC's Wake-on-LAN settings.",
        action: undefined,
        duration: 8000,
      });
    }
  } catch (error) {
    if (sent) {
      const detail =
        "The wake signal was sent, but the connection check could not finish. Use Test connection to try again.";
      void recordActivity(pc, {
        action: "wake",
        kind: "startup_unconfirmed",
        source: "app",
        detail,
      });
      report(pc.id, { phase: "unconfirmed", title: "Startup not confirmed", detail });
      toast.message(detail, { id: toastId, action: undefined, duration: 8000 });
    } else {
      const detail = error instanceof Error ? error.message : "Couldn't send the wake signal.";
      void recordActivity(pc, { action: "wake", kind: "wake_failed", source: "app", detail });
      report(pc.id, { phase: "error", title: "Wake signal not sent", detail });
      toast.error(detail, { id: toastId, action: undefined, duration: 8000 });
    }
  } finally {
    active.delete(pc.id);
  }
}
