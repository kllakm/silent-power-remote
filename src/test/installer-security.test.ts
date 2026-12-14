import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const setup = readFileSync(`${process.cwd()}/pc-agent/setup.iss`, "utf8");
const linuxInstall = readFileSync(`${process.cwd()}/pc-agent/linux/install.sh`, "utf8");

describe("Linux settings app installation", () => {
  it("creates the app directory on fresh installs and leaves pairing to the app", () => {
    expect(linuxInstall).toContain("install -d -m 755 /usr/local/lib/silentpower");
    expect(linuxInstall).toContain("Open SilentPower from your applications menu");
    expect(linuxInstall).not.toContain("SilentPowerAgent --pair");
  });
});

describe("Windows settings app installation", () => {
  it("installs one settings shortcut and removes old pairing/reset shortcuts", () => {
    expect(setup).toContain('Name: "{autoprograms}\\SilentPower"');
    expect(setup).toContain('Settings\\SilentPower.exe');
    expect(setup).toContain('SilentPower - Pair a Phone.lnk');
    expect(setup).toContain('SilentPower - Reset Pairing.lnk');
    expect(setup).not.toContain('Name: "{autoprograms}\\SilentPower - Pair a Phone"');
    expect(setup).not.toContain('Name: "{autoprograms}\\SilentPower - Reset Pairing"');
  });
});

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

  it("opens UDP only for signed local discovery with the same subnet and profile limits", () => {
    const run = setup.split("[Run]")[1]?.split("[UninstallRun]")[0] ?? "";
    const uninstall = setup.split("[UninstallRun]")[1] ?? "";
    expect(run).toContain('add rule name=""SilentPower Discovery""');
    expect(run).toMatch(/SilentPower Discovery[^\n]*protocol=UDP[^\n]*localport=8765[^\n]*remoteip=localsubnet[^\n]*profile=private,domain/);
    expect(uninstall).toContain('delete rule name=""SilentPower Discovery""');
  });
});
