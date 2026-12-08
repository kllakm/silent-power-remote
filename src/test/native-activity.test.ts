import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const activity = readFileSync(
  "android/app/src/main/java/app/silentpower/remote/ControlActionActivity.java",
  "utf8",
);
const store = readFileSync(
  "android/app/src/main/java/app/silentpower/remote/ActivityStore.java",
  "utf8",
);
const plugin = readFileSync(
  "android/app/src/main/java/app/silentpower/remote/RemoteControlsPlugin.java",
  "utf8",
);

describe("Android shortcut activity", () => {
  it("records accepted power requests and Wake packets separately", () => {
    expect(activity).toContain('action.equals("wake") ? "wake_sent" : "request_accepted"');
  });
  it("records failed shortcuts without relabelling them accepted", () => {
    expect(activity).toContain('action.equals("wake") ? "wake_failed" : "request_rejected"');
  });
  it("keeps a bounded, credential-free native history", () => {
    expect(store).toContain("private static final int LIMIT = 100");
    expect(store).not.toContain("token");
    expect(store).not.toContain("commandKey");
  });
  it("exposes native history reads and per-PC clearing to the remote", () => {
    expect(plugin).toContain("public void getActivity(PluginCall call)");
    expect(plugin).toContain("ActivityStore.clear(getContext(), pcId)");
  });
});
