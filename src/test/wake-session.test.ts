import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PairedPC } from "@/lib/pcs";
import { getWakeStatus, stopWakeCheck, wakePC } from "@/components/remote/wake-session";
import { runAction } from "@/components/remote/actions";

const mocks = vi.hoisted(() => ({ send: vi.fn(), observe: vi.fn(), loading: vi.fn(), success: vi.fn(), message: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/wol", () => ({ sendWakeOnLan: mocks.send }));
vi.mock("@/lib/wake-monitor", () => ({ observeWake: mocks.observe }));
vi.mock("sonner", () => ({ toast: { loading: mocks.loading, success: mocks.success, message: mocks.message, error: mocks.error } }));
const pc: PairedPC = { id: "wake-demo", name: "Demo PC", ip: "192.168.1.20", port: 8765, mac: "AA:BB:CC:DD:EE:FF", token: "fictional-token" };

describe("shared in-app Wake feedback", () => {
  beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); mocks.send.mockResolvedValue(undefined); mocks.observe.mockResolvedValue("online"); });
  afterEach(() => { stopWakeCheck(pc.id); });
  it("sends once, waits, then confirms connectivity", async () => {
    await wakePC(pc);
    expect(mocks.send).toHaveBeenCalledExactlyOnceWith(pc.mac, pc.ip);
    expect(mocks.observe).toHaveBeenCalledTimes(1);
    expect(mocks.loading).not.toHaveBeenCalled();
    expect(getWakeStatus(pc.id)?.phase).toBe("online");
    expect(JSON.parse(localStorage.getItem("pc_last_seen") ?? "{}")[pc.id]).toBeGreaterThan(0);
  });
  it("keeps sending and waiting progress on the screen without loading popups", async () => {
    await wakePC(pc);
    expect(mocks.loading).not.toHaveBeenCalled();
    expect(mocks.success).toHaveBeenCalled();
  });
  it("prevents duplicate packets while waiting", async () => {
    let finish: (value: string) => void = () => {};
    mocks.observe.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const first = wakePC(pc);
    await Promise.resolve();
    expect(getWakeStatus(pc.id)?.phase).toBe("waiting");
    await wakePC(pc);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    finish("unconfirmed"); await first;
    expect(getWakeStatus(pc.id)?.phase).toBe("unconfirmed");
    expect(mocks.success).not.toHaveBeenCalled();
  });
  it("reports sending failure without starting observation", async () => {
    mocks.send.mockRejectedValueOnce(new Error("No local network"));
    await wakePC(pc);
    expect(getWakeStatus(pc.id)?.phase).toBe("error");
    expect(mocks.observe).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
  });
  it("stops observation but never sends another packet", async () => {
    mocks.observe.mockImplementation((_pc: PairedPC, options: { signal: AbortSignal }) => new Promise((resolve) => options.signal.addEventListener("abort", () => resolve("cancelled"), { once: true })));
    const first = wakePC(pc); await Promise.resolve();
    stopWakeCheck(pc.id); await first;
    expect(getWakeStatus(pc.id)?.phase).toBe("cancelled");
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });
  it("keeps browser Wake blocked", async () => {
    await runAction(pc, "wake", false);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.observe).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalled();
  });
  it("does not call a sent wake packet unsent if observation fails", async () => {
    mocks.observe.mockRejectedValueOnce(new Error("Observation failed"));
    await wakePC(pc);
    expect(getWakeStatus(pc.id)?.phase).toBe("unconfirmed");
    expect(mocks.error).not.toHaveBeenCalled();
  });
  it("does not lose confirmed connectivity when last-seen storage is unavailable", async () => {
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
    try {
      await wakePC(pc);
      expect(getWakeStatus(pc.id)?.phase).toBe("online");
      expect(mocks.success).toHaveBeenCalled();
      expect(mocks.error).not.toHaveBeenCalled();
    } finally { write.mockRestore(); }
  });
});