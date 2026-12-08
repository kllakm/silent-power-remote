import { probePC } from "@/lib/connection-check";
import type { PairedPC, PingResult } from "@/lib/pcs";

export type WakeOutcome = "online" | "unconfirmed" | "cancelled";

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); signal.removeEventListener("abort", done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
    if (signal.aborted) done();
  });
}

/** Wait at most a minute, including slow requests, without resending wake packets. */
export async function observeWake(pc: PairedPC, options: {
  signal: AbortSignal;
  probe?: (pc: PairedPC, signal: AbortSignal) => Promise<PingResult>;
  timeoutMs?: number;
  intervalMs?: number;
}): Promise<WakeOutcome> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  options.signal.addEventListener("abort", cancel, { once: true });
  if (options.signal.aborted) cancel();
  const deadline = setTimeout(cancel, options.timeoutMs ?? 60_000);
  try {
    while (!controller.signal.aborted) {
      try {
        const result = await (options.probe ?? probePC)(pc, controller.signal);
        if (!controller.signal.aborted && result.online) return "online";
      } catch { /* a temporary failure is not proof that wake failed */ }
      if (!controller.signal.aborted) await pause(options.intervalMs ?? 3000, controller.signal);
    }
    return options.signal.aborted ? "cancelled" : "unconfirmed";
  } finally {
    clearTimeout(deadline);
    options.signal.removeEventListener("abort", cancel);
  }
}