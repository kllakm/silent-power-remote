import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, formatLastSeen, needsConfirm, parseSettings, resolveTheme } from "@/lib/settings";

describe("remote settings", () => {
  it("keeps relay fallback on for existing and malformed settings", () => {
    expect(parseSettings(null).relayEnabled).toBe(true);
    expect(parseSettings('{"theme":"light"}').relayEnabled).toBe(true);
    expect(parseSettings('{"relayEnabled":"false"}').relayEnabled).toBe(true);
  });
  it("preserves an explicit local-network-only preference", () => {
    expect(parseSettings('{"relayEnabled":false}').relayEnabled).toBe(false);
  });
  it("uses dark by default, including existing settings without a theme", () => {
    expect(parseSettings(null).theme).toBe("dark");
    expect(parseSettings('{"haptics":false}').theme).toBe("dark");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("keeps light selected regardless of the system theme", () => {
    expect(parseSettings('{"theme":"light"}').theme).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
  });
  it("follows both light and dark system themes only in system mode", () => {
    expect(parseSettings('{"theme":"system"}').theme).toBe("system");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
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
