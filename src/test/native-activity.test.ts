import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const activity = readFileSync(
  "android/app/src/main/java/app/silentpower/remote/ControlActionActivity.java",
  "utf8",
);
const command = readFileSync(
  "android/app/src/main/java/app/silentpower/remote/ControlCommand.java",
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
    expect(activity).toContain('action.equals("wake") ? "wake_sent"');
    expect(activity).toContain('"request_accepted"');
  });
  it("records relay forwarding separately from PC acceptance", () => {
    expect(activity).toContain('"cloud".equals(via) ? "request_forwarded" : "request_accepted"');
  });
  it("records uncertain server outcomes without calling them rejected", () => {
    expect(command).toContain("Outcome.UNCONFIRMED");
    expect(activity).toContain('unconfirmed ? "request_unconfirmed" : "request_rejected"');
    expect(store).toContain('kind.equals("request_unconfirmed")');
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
