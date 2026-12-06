import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const setup = readFileSync(`${process.cwd()}/pc-agent/setup.iss`, "utf8");

describe("Windows installer firewall", () => {
  it("allows the agent only from local subnets on Private and Domain profiles", () => {
    expect(setup).toContain("localport=8765");
    expect(setup).toContain("remoteip=localsubnet");
    expect(setup).toContain("profile=private,domain");
    expect(setup).toContain('program=""{app}\\SilentPowerAgent.exe""');
    expect(setup).not.toMatch(/add rule[^\n]*profile=public/i);
  });

  it("replaces the old broad rule on upgrade and removes its rule on uninstall", () => {
    const run = setup.split("[Run]")[1]?.split("[UninstallRun]")[0] ?? "";
    const uninstall = setup.split("[UninstallRun]")[1] ?? "";
    expect(run).toContain('delete rule name=""SilentPower Agent""');
    expect(run).toContain('add rule name=""SilentPower Agent""');
    expect(uninstall).toContain('delete rule name=""SilentPower Agent""');
  });
});
