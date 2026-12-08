import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { observeWake } from "@/lib/wake-monitor";
import type { PairedPC, PingResult } from "@/lib/pcs";

const pc: PairedPC = { id: "demo", name: "Demo PC", ip: "192.168.1.20", port: 8765, mac: "AA:BB:CC:DD:EE:FF", token: "fictional-token" };
const offline: PingResult = { online: false, mode: "offline" };

describe("honest bounded Wake observation", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("confirms online only after a reachability check succeeds", async () => {
    const probe = vi.fn().mockResolvedValueOnce(offline).mockResolvedValueOnce({ online: true, mode: "lan" });
    const promise = observeWake(pc, { signal: new AbortController().signal, probe });
    await vi.advanceTimersByTimeAsync(3000);
    expect(await promise).toBe("online");
    expect(probe).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("does not call a minute without replies a failed wake", async () => {
    const probe = vi.fn().mockResolvedValue(offline);
    const promise = observeWake(pc, { signal: new AbortController().signal, probe });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await promise).toBe("unconfirmed");
    expect(probe).toHaveBeenCalledTimes(20);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("allows stopping checks and cleans up timers", async () => {
    const controller = new AbortController();
    const probe = vi.fn().mockResolvedValue(offline);
    const promise = observeWake(pc, { signal: controller.signal, probe });
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    expect(await promise).toBe("cancelled");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("interrupts an in-flight probe on deadline", async () => {
    const probe = vi.fn((_pc: PairedPC, signal: AbortSignal) => new Promise<PingResult>((resolve) => signal.addEventListener("abort", () => resolve(offline), { once: true })));
    const promise = observeWake(pc, { signal: new AbortController().signal, probe });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await promise).toBe("unconfirmed");
    expect(probe).toHaveBeenCalledTimes(1);
  });
  it("retries temporary probe errors", async () => {
    const probe = vi.fn().mockRejectedValueOnce(new Error("Temporary network error")).mockResolvedValueOnce({ online: true, mode: "cloud" });
    const promise = observeWake(pc, { signal: new AbortController().signal, probe });
    await vi.advanceTimersByTimeAsync(3000);
    expect(await promise).toBe("online");
  });
  it("never probes when already cancelled", async () => {
    const controller = new AbortController(); controller.abort();
    const probe = vi.fn();
    expect(await observeWake(pc, { signal: controller.signal, probe })).toBe("cancelled");
    expect(probe).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});