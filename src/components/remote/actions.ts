import { Lock, Moon, Power, RotateCcw, Zap } from "lucide-react";
import { toast } from "sonner";
import { PowerCommandError, sendPower, type PairedPC } from "@/lib/pcs";
import { wakePC } from "@/components/remote/wake-session";
import type { QuickAction } from "@/lib/settings";
import { recordActivity } from "@/lib/activity";

export const ACTION_META: Record<
  Exclude<QuickAction, "none">,
  { label: string; icon: typeof Power }
> = {
  wake: { label: "Wake", icon: Zap },
  sleep: { label: "Sleep", icon: Moon },
  shutdown: { label: "Shut Down", icon: Power },
  restart: { label: "Restart", icon: RotateCcw },
  lock: { label: "Lock", icon: Lock },
};

export async function tapFeedback(enabled: boolean): Promise<void> {
  if (!enabled) return;
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return;
    const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
    await Haptics.impact({ style: ImpactStyle.Medium });
  } catch {
    /* no haptics available */
  }
}

/** Runs an action and reports the outcome with a toast. */
export async function runAction(
  pc: PairedPC,
  action: Exclude<QuickAction, "none">,
  native: boolean,
): Promise<void> {
  const label = ACTION_META[action].label;
  if (action === "wake") {
    if (!native) {
      const detail =
        "Wake requires the Android app on the PC's local network. No wake packet was sent.";
      void recordActivity(pc, { action: "wake", kind: "wake_failed", source: "app", detail });
      toast.error("Waking needs the Android app", {
        description: "Browsers can't send the wake signal across your local network.",
      });
      return;
    }
    void wakePC(pc);
    return;
  }
  try {
    const via = await sendPower(pc, action);
    const kind = via === "cloud" ? "request_forwarded" : "request_accepted";
    void recordActivity(pc, { action, kind, source: "app", via });
    toast.success(
      via === "cloud"
        ? `${label} request forwarded to ${pc.name} via Cloud`
        : `${label} request accepted by ${pc.name}`,
    );
  } catch (e) {
    const detail =
      e instanceof Error && e.message !== "Failed to fetch"
        ? e.message
        : `Couldn't reach ${pc.name}.`;
    const unconfirmed = e instanceof PowerCommandError && e.outcome === "unconfirmed";
    const via = e instanceof PowerCommandError ? e.via : undefined;
    void recordActivity(pc, {
      action,
      kind: unconfirmed ? "request_unconfirmed" : "request_rejected",
      source: "app",
      detail,
      ...(via ? { via } : {}),
    });
    if (unconfirmed) {
      toast.warning(`${label} outcome not confirmed`, {
        description: `${detail} The command may have been delivered. Check the PC before trying again.`,
      });
    } else {
      toast.error(detail);
    }
  }
}
