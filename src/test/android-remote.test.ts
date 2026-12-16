import { isRedirect } from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireAndroidRemote } from "@/lib/android-remote";
import { isNative } from "@/lib/platform";
import { Route as dashboard } from "@/routes/app";
import { Route as pc } from "@/routes/app_.pc.$id";
import { Route as history } from "@/routes/app_.pc.$id_.activity";
import { Route as settings } from "@/routes/app_.settings";
import { Route as swipe } from "@/routes/app_.settings_.swipe";

vi.mock("@/lib/platform", () => ({ isNative: vi.fn() }));

beforeEach(() => vi.mocked(isNative).mockReset());

describe("Android-only remote", () => {
  it("redirects browser visitors to marketing without pairing data", async () => {
    vi.mocked(isNative).mockResolvedValue(false);
    const result: unknown = await requireAndroidRemote().catch((error: unknown) => error);
    expect(isRedirect(result)).toBe(true);
    expect(result).toMatchObject({ options: { to: "/", replace: true, search: {}, hash: "" } });
  });

  it("allows the APK to continue to its remote controls", async () => {
    vi.mocked(isNative).mockResolvedValue(true);
    await expect(requireAndroidRemote()).resolves.toBeUndefined();
  });

  it.each([dashboard, pc, history, settings, swipe])("guards each remote route", (route) => {
    expect(route.options.beforeLoad).toBe(requireAndroidRemote);
  });
});
