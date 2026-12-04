import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { ping, sendPower, type PairedPC } from "@/lib/pcs";
import { DEFAULT_SETTINGS, saveSettings } from "@/lib/settings";
import { RELAY_URL } from "@/config/links";

// The local-only switch only exists in the Android app, so the tests that exercise it
// have to say they are running there; the browser path always keeps the relay.
const mocks = vi.hoisted(() => ({ native: false }));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => mocks.native,
    getPlatform: () => "web",
  },
  registerPlugin: () => ({}),
}));

const pc: PairedPC = { id: "test-device", name: "Test PC", ip: "192.168.1.20", port: 8765, token: "fictional-test-token", mac: "AA:BB:CC:DD:EE:FF" };
const request = vi.fn<typeof fetch>();

describe("relay preference across status and commands", () => {
  beforeEach(() => {
    localStorage.clear();
    request.mockReset();
    mocks.native = true;
    vi.stubGlobal("fetch", request);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("never requests relay status when local-only mode cannot reach the PC", async () => {
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    request.mockRejectedValue(new Error("LAN unreachable"));
    expect(await ping(pc)).toEqual({ online: false, mode: "offline" });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toBe("http://192.168.1.20:8765/ping");
  });

  it("never sends relay commands when local-only mode cannot reach the PC", async () => {
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    request.mockRejectedValue(new Error("LAN unreachable"));
    await expect(sendPower(pc, "sleep")).rejects.toThrow("Relay fallback is turned off");
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toBe("http://192.168.1.20:8765/power?action=sleep");
  });

  it("keeps local status and power controls working with the relay disabled", async () => {
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    request.mockResolvedValue(new Response(null, { status: 200 }));
    expect(await ping(pc)).toEqual({ online: true, mode: "lan" });
    expect(await sendPower(pc, "lock")).toBe("lan");
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls.every(([url]) => String(url).startsWith("http://192.168.1.20:8765/"))).toBe(true);
  });

  it("preserves relay status fallback by default for existing users", async () => {
    request.mockRejectedValueOnce(new Error("LAN unreachable"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ online: true })));
    expect(await ping(pc)).toEqual({ online: true, mode: "cloud" });
    expect(request.mock.calls[1]?.[0]).toBe(`${RELAY_URL}/status?id=test-device`);
  });

  it("restores relay commands when the setting is turned back on", async () => {
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: true });
    request.mockRejectedValueOnce(new Error("LAN unreachable"))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await sendPower(pc, "sleep")).toBe("cloud");
    expect(request.mock.calls[1]?.[0]).toBe(`${RELAY_URL}/power`);
  });

  it("rechecks the preference after a LAN attempt still in progress", async () => {
    request.mockImplementationOnce(async () => {
      saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
      throw new Error("LAN unreachable");
    });
    await expect(sendPower(pc, "sleep")).rejects.toThrow("Relay fallback is turned off");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("uses the relay in a browser even when the stored preference says local-only", async () => {
    mocks.native = false;
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    request.mockRejectedValueOnce(new Error("LAN unreachable"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ online: true })));
    expect(await ping(pc)).toEqual({ online: true, mode: "cloud" });
    expect(request.mock.calls[1]?.[0]).toBe(`${RELAY_URL}/status?id=test-device`);
  });

  it("sends browser commands through the relay even when the stored preference says local-only", async () => {
    mocks.native = false;
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    request.mockRejectedValueOnce(new Error("LAN unreachable"))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await sendPower(pc, "sleep")).toBe("cloud");
    expect(request.mock.calls[1]?.[0]).toBe(`${RELAY_URL}/power`);
  });
});
