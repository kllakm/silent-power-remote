import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { getWakeStatus, stopWakeCheck, subscribeWake } from "@/components/remote/wake-session";

export function useWakeStatus(id: string) {
  return useSyncExternalStore(subscribeWake, () => getWakeStatus(id), () => null);
}

export function WakeFeedback({ id }: { id: string }) {
  const status = useWakeStatus(id);
  if (!status) return null;
  return <div className="mt-3 rounded-xl border border-border p-3">
    <div role="status" aria-live="polite" aria-atomic="true">
      <p className={`text-sm font-medium ${status.phase === "online" ? "text-success" : ""}`}>{status.title}</p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{status.detail}</p>
    </div>
    {status.phase === "waiting" && <Button variant="secondary" className="mt-3 h-11 w-full rounded-xl" onClick={() => stopWakeCheck(id)}>Stop checking</Button>}
  </div>;
}