import { describe, expect, it } from "vitest";
import { isNewerVersion } from "@/lib/app-update";

describe("isNewerVersion", () => {
  it("offers a newer release", () => expect(isNewerVersion("v1.0.20", "1.0.19")).toBe(true));
  it("compares numerically, not as text", () => expect(isNewerVersion("v1.0.10", "1.0.9")).toBe(true));
  it("does not offer the same version", () => expect(isNewerVersion("v1.0.19", "1.0.19")).toBe(false));
  it("does not offer an older version", () => expect(isNewerVersion("v1.0.18", "1.0.19")).toBe(false));
  it("ignores dev builds", () => expect(isNewerVersion("v1.0.20", "0.0.0-dev.12")).toBe(false));
});
