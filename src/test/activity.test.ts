import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  activityText,
  clearActivity,
  loadActivity,
  recordActivity,
  ACTIVITY_LIMIT,
  ACTIVITY_STORAGE_KEY,
  type ActivityEvent,
} from "@/lib/activity";
import type { PairedPC } from "@/lib/pcs";

const mocks = vi.hoisted(() => ({
  platform: "web",
  record: vi.fn(async () => undefined),
  get: vi.fn(async () => ({ events: [] as unknown[] })),
  clear: vi.fn(async () => undefined),
}));
vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => mocks.platform },
  registerPlugin: () =>
    new Proxy(
      {},
      {
        get: (_target, property) =>
          property === "recordActivity"
            ? mocks.record
            : property === "getActivity"
              ? mocks.get
              : property === "clearActivity"
                ? mocks.clear
                : vi.fn(),
      },
    ),
}));

const pc: PairedPC = {
  id: "desk",
  name: "Desk PC",
  ip: "192.168.1.20",
  port: 8765,
  token: "fictional-token",
  mac: "AA:BB:CC:DD:EE:FF",
};

function storedEvent(kind: ActivityEvent["kind"]): ActivityEvent {
  return {
    id: "one",
    pcId: pc.id,
    pcName: pc.name,
    action: "sleep",
    kind,
    at: 1,
    source: "app",
    via: "lan",
  };
}

describe("local event history", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mocks.platform = "web";
    mocks.get.mockResolvedValue({ events: [] });
  });

  it("calls an accepted request accepted, never completed", async () => {
    await recordActivity(pc, {
      action: "sleep",
      kind: "request_accepted",
      source: "app",
      via: "lan",
    });
    const [event] = await loadActivity(pc.id);
    expect(event?.kind).toBe("request_accepted");
    expect(activityText(event!).title).toBe("Sleep request accepted");
    expect(activityText(event!).detail).toContain("does not confirm that the action completed");
    expect(activityText(event!).detail).not.toContain("PC slept");
  });

  it("distinguishes relay forwarding from PC acceptance", () => {
    const text = activityText({ ...storedEvent("request_forwarded"), via: "cloud" });
    expect(text.title).toBe("Sleep request forwarded");
    expect(text.detail).toContain("PC acceptance and action completion are not confirmed");
  });

  it("does not call an uncertain server outcome a rejection", () => {
    const text = activityText({
      ...storedEvent("request_unconfirmed"),
      via: "cloud",
      detail: "The cloud relay could not confirm delivery (500).",
    });
    expect(text.title).toBe("Sleep outcome not confirmed");
    expect(text.detail).toContain("may have been delivered");
    expect(text.detail).toContain("Check the PC before trying again");
  });

  it("distinguishes reachability from a fully loaded or unlocked desktop", () => {
    const text = activityText(storedEvent("reachable"));
    expect(text.title).toBe("PC became reachable");
    expect(text.detail).toContain("does not confirm");
    expect(text.detail).toContain("unlocked");
  });

  it("keeps the newest 100 valid events for the selected PC", async () => {
    const other = { ...pc, id: "other", name: "Other PC" };
    for (let i = 0; i < 105; i++)
      await recordActivity(pc, { action: "lock", kind: "request_accepted", source: "app" });
    await recordActivity(other, { action: "lock", kind: "request_accepted", source: "app" });
    expect(await loadActivity(pc.id)).toHaveLength(ACTIVITY_LIMIT - 1);
    expect(JSON.parse(localStorage.getItem(ACTIVITY_STORAGE_KEY) ?? "[]")).toHaveLength(
      ACTIVITY_LIMIT,
    );
    expect(await loadActivity(other.id)).toHaveLength(1);
  });

  it("clears only the selected PC", async () => {
    const other = { ...pc, id: "other" };
    await recordActivity(pc, {
      action: "restart",
      kind: "request_rejected",
      source: "app",
      detail: "Offline",
    });
    await recordActivity(other, { action: "restart", kind: "request_accepted", source: "app" });
    await clearActivity(pc.id);
    expect(await loadActivity(pc.id)).toEqual([]);
    expect(await loadActivity(other.id)).toHaveLength(1);
  });

  it("uses and clears the native store for Android shortcut events", async () => {
    mocks.platform = "android";
    const nativeEvent: ActivityEvent = { ...storedEvent("request_accepted"), source: "shortcut" };
    mocks.get.mockResolvedValue({ events: [nativeEvent] });
    await recordActivity(pc, {
      action: "shutdown",
      kind: "request_accepted",
      source: "app",
      via: "cloud",
    });
    expect(mocks.record).toHaveBeenCalledTimes(1);
    expect(mocks.record).toHaveBeenCalledWith({
      event: expect.objectContaining({ pcId: "desk", action: "shutdown", via: "cloud" }),
    });
    expect(activityText(nativeEvent).detail).toContain("Quick Settings or widget");
    await clearActivity(pc.id);
    expect(mocks.clear).toHaveBeenCalledTimes(1);
    expect(mocks.clear).toHaveBeenCalledWith({ pcId: pc.id });
  });

  it("does not let unavailable storage change a command outcome", async () => {
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Full");
    });
    try {
      await expect(
        recordActivity(pc, { action: "lock", kind: "request_accepted", source: "app" }),
      ).resolves.toBeUndefined();
    } finally {
      write.mockRestore();
    }
  });
});
