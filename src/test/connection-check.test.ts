import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { probePC, testConnection } from "@/lib/connection-check";
import { DEFAULT_SETTINGS, saveSettings } from "@/lib/settings";
import { RELAY_URL } from "@/config/links";
import type { PairedPC } from "@/lib/pcs";

const platform = vi.hoisted(() => ({ native: false, discover: vi.fn(async (_pc: PairedPC) => false) }));
vi.mock("@/lib/platform", () => ({ isNative: async () => platform.native }));
vi.mock("@/lib/pcs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/pcs")>();
  return { ...actual, discoverLocalAddress: platform.discover };
});
const pc: PairedPC = { id: "demo-pc", name: "Demo PC", ip: "192.168.1.20", port: 8765, mac: "AA:BB:CC:DD:EE:FF", token: "fictional-token", commandKey: "00".repeat(32) };
const request = vi.fn<typeof fetch>();
const reply = (data: unknown) => new Response(JSON.stringify(data));

describe("safe connection diagnostics", () => {
  beforeEach(() => { localStorage.clear(); platform.native = false; platform.discover.mockReset().mockResolvedValue(false); request.mockReset(); vi.stubGlobal("fetch", request); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("uses only read-only relay status in browsers, ignoring stored local-only preferences", async () => {
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    request.mockResolvedValue(reply({ online: true }));
    const result = await testConnection(pc);
    expect(result.find((r) => r.label === "Local network")?.state).toBe("skipped");
    expect(result.find((r) => r.label === "Cloud relay")?.state).toBe("passed");
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toBe(`${RELAY_URL}/status?id=demo-pc`);
    for (const [url, options] of request.mock.calls) {
      expect(String(url)).not.toMatch(/power|wake|ws|fictional-token/);
      expect(options?.body).toBeUndefined();
      expect(options?.headers).toBeUndefined();
      expect(options?.method ?? "GET").toBe("GET");
    }
  });

  it("does not call a saved signing key verified authentication", async () => {
    request.mockResolvedValue(reply({ online: true }));
    expect((await testConnection(pc)).find((r) => r.label === "Saved pairing")?.state).toBe("skipped");
  });

  it("checks both paths on Android even when LAN succeeds", async () => {
    platform.native = true;
    request.mockResolvedValueOnce(reply({ ok: true, id: pc.id, protocol: 2 })).mockResolvedValueOnce(reply({ online: true }));
    const result = await testConnection(pc);
    expect(result.filter((r) => r.state === "passed").map((r) => r.label)).toEqual(["Local network", "Cloud relay"]);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("never queries the relay when Android fallback is disabled", async () => {
    platform.native = true;
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    request.mockRejectedValue(new Error("Unreachable"));
    const result = await testConnection(pc);
    expect(result.find((r) => r.label === "Cloud relay")?.state).toBe("skipped");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does not mistake a different PC at a reused IP address for the paired PC", async () => {
    platform.native = true;
    request.mockResolvedValueOnce(reply({ ok: true, id: "different-pc", protocol: 2 })).mockResolvedValueOnce(reply({ online: false }));
    expect((await testConnection(pc)).find((r) => r.label === "Local network")?.state).toBe("failed");
  });

  it("distinguishes an offline PC from an unreachable relay", async () => {
    request.mockResolvedValueOnce(reply({ online: false }));
    expect((await testConnection(pc)).find((r) => r.label === "Cloud relay")?.state).toBe("warning");
    request.mockRejectedValueOnce(new Error("Offline"));
    expect((await testConnection(pc)).find((r) => r.label === "Cloud relay")?.state).toBe("failed");
  });

  it("rejects invalid relay replies instead of claiming an offline PC", async () => {
    request.mockResolvedValue(reply({ online: "true" }));
    expect((await testConnection(pc)).find((r) => r.label === "Cloud relay")?.state).toBe("failed");
  });

  it("reports missing keys and MAC addresses without sending commands", async () => {
    platform.native = true;
    request.mockResolvedValueOnce(reply({ ok: true, id: pc.id, protocol: 1 })).mockResolvedValueOnce(reply({ online: false }));
    const legacy = { ...pc, mac: "invalid" }; delete legacy.commandKey;
    const result = await testConnection(legacy);
    expect(result.find((r) => r.label === "Saved pairing")?.state).toBe("failed");
    expect(result.find((r) => r.label === "Wake-on-LAN")?.state).toBe("failed");
    expect(result.find((r) => r.label === "PC agent")?.state).toBe("warning");
  });

  it("rechecks Android relay permission after a pending local check", async () => {
    platform.native = true;
    request.mockImplementationOnce(async () => {
      saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
      throw new Error("LAN unavailable");
    });
    expect((await testConnection(pc)).find((r) => r.label === "Cloud relay")?.state).toBe("skipped");
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("Wake reachability probes", () => {
  beforeEach(() => { localStorage.clear(); platform.native = true; platform.discover.mockReset().mockResolvedValue(false); request.mockReset(); vi.stubGlobal("fetch", request); });
  afterEach(() => { vi.unstubAllGlobals(); });
  it("only confirms the matching local PC", async () => {
    request.mockResolvedValue(reply({ ok: true, id: pc.id, protocol: 2 }));
    expect(await probePC(pc)).toEqual({ online: true, mode: "lan" });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("ignores the wrong PC and honours local-only mode", async () => {
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    request.mockResolvedValue(reply({ ok: true, id: "another-pc" }));
    expect(await probePC(pc)).toEqual({ online: false, mode: "offline" });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("uses permitted relay presence when LAN is unavailable", async () => {
    request.mockRejectedValueOnce(new Error("LAN unavailable")).mockResolvedValueOnce(reply({ online: true }));
    expect(await probePC(pc)).toEqual({ online: true, mode: "cloud" });
  });
  it("retries a discovered local address before considering the relay", async () => {
    platform.discover.mockImplementation(async (candidate) => {
      candidate.ip = "192.168.1.42";
      return true;
    });
    request.mockRejectedValueOnce(new Error("Old address unavailable")).mockResolvedValueOnce(reply({ ok: true, id: pc.id, protocol: 2 }));
    expect(await probePC({ ...pc })).toEqual({ online: true, mode: "lan" });
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]?.[0]).toBe("http://192.168.1.42:8765/ping");
  });
  it("does not start a request after cancellation", async () => {
    const controller = new AbortController(); controller.abort();
    expect(await probePC(pc, controller.signal)).toEqual({ online: false, mode: "offline" });
    expect(request).not.toHaveBeenCalled();
  });
});