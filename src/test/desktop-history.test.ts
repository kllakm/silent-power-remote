import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
const require = createRequire(import.meta.url);
const { windowsActionNeedsElevation } = require("../../electron/windows-helper.cjs");
const read = (file: string) => readFileSync(`${process.cwd()}/${file}`, "utf8");

describe("desktop event history management", () => {
  it.each(["status", "pair", "history"])("views %s without elevation on Windows", (action) => {
    expect(windowsActionNeedsElevation(action)).toBe(false);
  });
  it.each(["reset", "relay", "clear-history"])("protects %s with elevation", (action) => {
    expect(windowsActionNeedsElevation(action)).toBe(true);
  });
  it.each(["history", "clear-history"])("supports %s in both Windows argument paths", (action) => {
    expect(read("electron/main.cjs")).toContain(`action === "${action}" ? ["--${action}"]`);
    expect(read("electron/agent-action.ps1")).toContain(`"${action}" { @("--${action}") }`);
    expect(read("electron/agent-action.ps1")).toContain("[string[]]$agentArgs = @(switch");
  });
  it("keeps history text inert and requires confirmation to clear", () => {
    const renderer = read("electron/renderer/app.js");
    expect(renderer).toContain("description.textContent = event.message");
    expect(renderer).not.toContain("innerHTML");
    expect(renderer).toContain('$("confirm-clear-history").showModal()');
    expect(renderer).toContain("events.reverse()");
    expect(renderer).toContain("date.toLocaleString");
    expect(read("electron/renderer/index.html")).toContain("Stored only on this PC.");
  });
});
