import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
type Update = { version: string; downloadUrl: string };
const { isNewerVersion, selectUpdate, checkForUpdate } = require("../../electron/updates.cjs") as {
  isNewerVersion: (latest: string, installed: string) => boolean;
  selectUpdate: (release: unknown, installed: string, platform: string) => Update | null;
  checkForUpdate: (installed: string, platform: string, fetcher: typeof fetch) => Promise<Update | null>;
};
const links = require("../../electron/release-links.json") as { repo: string };
const release = (name = "SilentPowerSetup.exe") => ({
  tag_name: "v1.1.5", draft: false, prerelease: false,
  assets: [{ name, size: 100, browser_download_url: `https://github.com/${links.repo}/releases/download/v1.1.5/${name}` }],
});

describe("desktop startup updates", () => {
  it.each([
    ["v1.1.5", "1.1.4", true], ["v1.10.0", "1.9.9", true],
    ["v2.0.0", "1.99.99", true], ["v1.1.4", "1.1.4", false],
    ["v1.1.3", "1.1.4", false], ["v.1.1.5", "1.1.4", false],
    ["v1.1.5-beta", "1.1.4", false],
  ])("compares %s against installed %s", (latest, installed, expected) => {
    expect(isNewerVersion(latest, installed)).toBe(expected);
  });
  it.each([["win32", "SilentPowerSetup.exe"], ["linux", "SilentPowerLinux-amd64.tar.gz"]])(
    "offers the uploaded %s download", (platform, name) => {
      expect(selectUpdate(release(name), "1.1.4", platform)).toEqual({
        version: "1.1.5", downloadUrl: release(name).assets[0]?.browser_download_url,
      });
    },
  );
  it("never prompts for the installed or an older release", () => {
    expect(selectUpdate(release(), "1.1.5", "win32")).toBeNull();
    expect(selectUpdate(release(), "1.1.6", "win32")).toBeNull();
  });
  it("ignores drafts and prereleases", () => {
    expect(selectUpdate({ ...release(), draft: true }, "1.1.4", "win32")).toBeNull();
    expect(selectUpdate({ ...release(), prerelease: true }, "1.1.4", "win32")).toBeNull();
  });
  it("waits until this platform's file is uploaded", () => {
    expect(selectUpdate(release("SilentPowerLinux-amd64.tar.gz"), "1.1.4", "win32")).toBeNull();
    expect(selectUpdate({ ...release(), assets: [] }, "1.1.4", "win32")).toBeNull();
  });
  it("rejects download URLs outside the exact repository release asset", () => {
    const data = release();
    data.assets[0]!.browser_download_url = "https://example.com/SilentPowerSetup.exe";
    expect(selectUpdate(data, "1.1.4", "win32")).toBeNull();
  });
  it("checks the public GitHub release without downloading or installing the file", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => release() });
    expect(await checkForUpdate("1.1.4", "win32", fetcher)).toMatchObject({ version: "1.1.5" });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(`https://api.github.com/repos/${links.repo}/releases/latest`, expect.objectContaining({ signal: expect.anything() }));
  });
  it("fails quietly when offline or GitHub is unavailable", async () => {
    expect(await checkForUpdate("1.1.4", "win32", vi.fn().mockRejectedValue(new Error("offline")))).toBeNull();
    expect(await checkForUpdate("1.1.4", "win32", vi.fn().mockResolvedValue({ ok: false }))).toBeNull();
  });
});