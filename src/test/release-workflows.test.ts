import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = (name: string) => readFileSync(`${process.cwd()}/.github/workflows/${name}`, "utf8");

describe("release automation", () => {
  for (const [name, asset] of [
    ["build-windows-agent.yml", "pc-agent/Output/SilentPowerSetup.exe"],
    ["build-android.yml", "android/app/build/outputs/apk/debug/SilentPowerRemote.apk"],
    ["build-linux-agent.yml", "pc-agent/release/SilentPowerLinux-amd64.tar.gz"],
  ] as const) {
    it(`${name} builds and attaches the published release's own tag`, () => {
      const source = workflow(name);
      expect(source).toMatch(/release:\s*types: \[published\]/);
      expect(source).toContain("ref: ${{ github.event.release.tag_name || github.ref }}");
      expect(source).toContain("tag_name: ${{ env.RELEASE_TAG }}");
      expect(source).toContain(asset);
    });
  }
  it("Linux releases target x86-64 without CGO and include their checksum", () => {
    const source = workflow("build-linux-agent.yml");
    expect(source).toMatch(/GOARCH: amd64/);
    expect(source).toMatch(/GOOS: linux/);
    expect(source).toMatch(/CGO_ENABLED: "0"/);
    expect(source).toContain("pc-agent/release/SilentPowerLinux-amd64.sha256");
  });
});