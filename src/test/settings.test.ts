import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, formatLastSeen, needsConfirm, parseSettings } from "@/lib/settings";

describe("remote settings", () => {
  it("defaults to swipe right = wake, swipe left = shut down", () => {
    expect(parseSettings(null)).toMatchObject({ swipeEnabled: true, swipeRight: "wake", swipeLeft: "shutdown" });
  });
  it("drops malformed stored values", () => {
    expect(parseSettings('{"swipeLeft":"explode","haptics":"yes"}')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("not json")).toEqual(DEFAULT_SETTINGS);
  });
  it("asks before shut down and restart only when confirmations are on", () => {
    expect(needsConfirm("shutdown", DEFAULT_SETTINGS)).toBe(true);
    expect(needsConfirm("restart", DEFAULT_SETTINGS)).toBe(true);
    expect(needsConfirm("sleep", DEFAULT_SETTINGS)).toBe(false);
    expect(needsConfirm("shutdown", { ...DEFAULT_SETTINGS, confirmPower: false })).toBe(false);
  });
  it("formats last seen", () => {
    expect(formatLastSeen(undefined)).toBe("Never");
    expect(formatLastSeen(1000, 5000)).toBe("Now");
    expect(formatLastSeen(0 + 1, 3 * 60_000)).toBe("3 min ago");
  });
});
