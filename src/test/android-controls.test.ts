import { beforeEach, describe, expect, it, vi } from "vitest";
import { androidControls, syncAndroidControls } from "@/lib/android-controls";
import { RELAY_URL } from "@/config/links";
import { DEFAULT_SETTINGS } from "@/lib/settings";

const mock = vi.hoisted(() => ({ platform: "android", sync: vi.fn(async () => undefined), discover: vi.fn(async () => ({})) }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => mock.platform },
  registerPlugin: () =>
    new Proxy(
      { sync: mock.sync, discover: mock.discover },
      {
        get: (target, property) => {
          if (property === "sync") return target.sync;
          if (property === "discover") return target.discover;
          if (property === "then") {
            return () => {
              throw new Error("Native proxies must not be promise-assimilated");
            };
          }
          return vi.fn();
        },
      },
    ),
}));
describe("Android control snapshot", () => {
  beforeEach(() => {
    localStorage.clear();
    mock.sync.mockClear();
    mock.discover.mockClear();
    mock.platform = "android";
  });
  it("returns a plain facade, not a thenable Capacitor proxy", async () => {
    const controls = await androidControls();
    expect(controls).not.toBeNull();
    expect(Reflect.get(controls ?? {}, "then")).toBeUndefined();
  });
  it("exposes local discovery without returning a native proxy", async () => {
    const controls = await androidControls();
    await controls?.discover({ pc: { id: "test-device", name: "Test PC", ip: "192.168.1.20", port: 8765, token: "fictional-test-token", mac: "AA:BB:CC:DD:EE:FF" } });
    expect(mock.discover).toHaveBeenCalledTimes(1);
  });
  it("keeps browser users out of native shortcut storage", async () => {
    mock.platform = "web";
    expect(await androidControls()).toBeNull();
    await syncAndroidControls();
    expect(mock.sync).not.toHaveBeenCalled();
  });
  it("syncs local pairings and existing confirmation safeguards for background controls", async () => {
    const pc = {
      id: "test-device",
      name: "Test PC",
      ip: "192.168.1.20",
      port: 8765,
      token: "fictional-test-token",
      mac: "AA:BB:CC:DD:EE:FF",
    };
    localStorage.setItem("paired_pcs", JSON.stringify([pc]));
    localStorage.setItem(
      "remote_settings",
      JSON.stringify({ ...DEFAULT_SETTINGS, theme: "system", confirmPower: true }),
    );
    await syncAndroidControls();
    expect(mock.sync).toHaveBeenCalledWith({
      pcs: [pc],
      confirmPower: true,
      theme: "system",
      relayUrl: RELAY_URL,
      relayEnabled: true,
    });
  });
  it("syncs removal as an empty snapshot so shortcuts cannot keep controlling deleted PCs", async () => {
    await syncAndroidControls();
    expect(mock.sync).toHaveBeenCalledWith({
      pcs: [],
      confirmPower: true,
      theme: "dark",
      relayUrl: RELAY_URL,
      relayEnabled: true,
    });
  });
  it("syncs relay opt-out so tiles and widgets stay local-network-only", async () => {
    localStorage.setItem(
      "remote_settings",
      JSON.stringify({ ...DEFAULT_SETTINGS, relayEnabled: false }),
    );
    await syncAndroidControls();
    expect(mock.sync).toHaveBeenCalledWith(expect.objectContaining({ relayEnabled: false }));
  });
});
