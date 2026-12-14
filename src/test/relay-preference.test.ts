import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { ping, savePCs, sendPower, type PairedPC } from "@/lib/pcs";
import { DEFAULT_SETTINGS, saveSettings } from "@/lib/settings";
import { RELAY_URL } from "@/config/links";

// The local-only switch only exists in the Android app, so the tests that exercise it
// have to say they are running there; the browser path always keeps the relay.
const mocks = vi.hoisted(() => ({ native: false, platform: "web", discover: vi.fn(async () => ({})) }));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => mocks.native,
    getPlatform: () => mocks.platform,
  },
  registerPlugin: () => ({ discover: mocks.discover }),
}));

const pc: PairedPC = { id: "test-device", name: "Test PC", ip: "192.168.1.20", port: 8765, token: "fictional-test-token", commandKey: "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", mac: "AA:BB:CC:DD:EE:FF" };
const request = vi.fn<typeof fetch>();

describe("relay preference across status and commands", () => {
  beforeEach(() => {
    localStorage.clear();
    request.mockReset();
    mocks.native = true;
    mocks.platform = "web";
    mocks.discover.mockReset().mockResolvedValue({});
    vi.stubGlobal("fetch", request);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("requires an upgraded pairing before sending any power request", async () => {
    const legacy = { ...pc };
    delete legacy.commandKey;
    await expect(sendPower(legacy, "sleep")).rejects.toThrow("scan its new QR code");
    expect(request).not.toHaveBeenCalled();
  });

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
    expect(request.mock.calls[0]?.[0]).toBe("http://192.168.1.20:8765/v2/power");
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

  it("restores relay commands when the setting is turned back on and reuses the signed envelope", async () => {
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: false });
    saveSettings({ ...DEFAULT_SETTINGS, relayEnabled: true });
    request.mockRejectedValueOnce(new Error("LAN unreachable"))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await sendPower(pc, "sleep")).toBe("cloud");
    expect(request.mock.calls[1]?.[0]).toBe(`${RELAY_URL}/v2/power`);
    const lanBody = JSON.parse(String(request.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
    const relayBody = JSON.parse(String(request.mock.calls[1]?.[1]?.body)) as { command: Record<string, unknown> };
    expect(relayBody.command).toEqual(lanBody);
  });

  it("uses a verified discovered address and retries the same signed command before relay", async () => {
    const discoveredPc = { ...pc, id: "sp2_abc", commandKey: "ab".repeat(32) };
    savePCs([discoveredPc]);
    mocks.platform = "android";
    const { createHmac } = await import("node:crypto");
    const ts = Math.floor(Date.now() / 1000);
    const nonce = "AAECAwQFBgcICQoLDA0ODw";
    const sig = createHmac("sha256", Buffer.from(discoveredPc.commandKey, "hex")).update(`SilentPower-discovery-v1\nsp2_abc\n192.168.86.42\n8765\n${ts}\n${nonce}`).digest("base64url");
    mocks.discover.mockResolvedValue({ address: { v: 1, ip: "192.168.86.42", port: 8765, ts, nonce, sig } });
    request.mockRejectedValueOnce(new Error("Old address unavailable")).mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await sendPower({ ...discoveredPc }, "sleep")).toBe("lan");
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]?.[0]).toBe("http://192.168.86.42:8765/v2/power");
    const firstBody = JSON.parse(String(request.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
    const retryBody = JSON.parse(String(request.mock.calls[1]?.[1]?.body)) as Record<string, unknown>;
    expect(retryBody).toEqual(firstBody);
  });

  it("marks a relay 500 as unconfirmed because the command may already be delivered", async () => {
    request.mockRejectedValueOnce(new Error("LAN response missing"))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));
    await expect(sendPower(pc, "shutdown")).rejects.toMatchObject({
      outcome: "unconfirmed",
      via: "cloud",
    });
  });

  it("keeps a direct PC signature rejection definitive", async () => {
    request.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(sendPower(pc, "shutdown")).rejects.toMatchObject({
      outcome: "rejected",
      via: "lan",
    });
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
    expect(request.mock.calls[1]?.[0]).toBe(`${RELAY_URL}/v2/power`);
  });
});
