import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = (name: string) => readFileSync(`${process.cwd()}/.github/workflows/${name}`, "utf8");

describe("release automation", () => {
  const names = [
    "build-windows-agent.yml",
    "build-android.yml",
    "build-linux-agent.yml",
  ] as const;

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

  it("publishing one release starts each workflow once, never on the tag too", () => {
    for (const name of names) {
      const onBlock = workflow(name).split(/^permissions:/m)[0];
      expect(onBlock).toMatch(/release:\s*types: \[published\]/);
      expect(onBlock).not.toMatch(/tags:/);
    }
  });

  it("packages the offline settings app into both PC installers", () => {
    expect(workflow("build-windows-agent.yml")).toContain("--platform=win32");
    expect(workflow("build-windows-agent.yml")).toContain("SilentPower-win32-x64");
    expect(workflow("build-linux-agent.yml")).toContain("--platform=linux");
    expect(workflow("build-linux-agent.yml")).toContain("SilentPower-linux-x64");
    for (const name of ["build-windows-agent.yml", "build-linux-agent.yml"]) {
      expect(workflow(name).split(/^permissions:/m)[0]).toContain("electron/**");
      expect(workflow(name)).toContain("--app-version=");
    }
  });

  it("Linux releases target x86-64 without CGO and include their checksum", () => {
    const source = workflow("build-linux-agent.yml");
    expect(source).toMatch(/GOARCH: amd64/);
    expect(source).toMatch(/GOOS: linux/);
    expect(source).toMatch(/CGO_ENABLED: "0"/);
    expect(source).toContain("pc-agent/release/SilentPowerLinux-amd64.sha256");
  });
});