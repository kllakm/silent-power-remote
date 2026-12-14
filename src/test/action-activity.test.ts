import { beforeEach, describe, expect, it, vi } from "vitest";
import { runAction } from "@/components/remote/actions";
import { PowerCommandError, type PairedPC } from "@/lib/pcs";

const mocks = vi.hoisted(() => ({ send: vi.fn(), record: vi.fn(async () => undefined) }));
vi.mock("@/lib/pcs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/pcs")>()),
  sendPower: mocks.send,
}));
vi.mock("@/lib/activity", () => ({ recordActivity: mocks.record }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const pc: PairedPC = {
  id: "desk",
  name: "Desk PC",
  ip: "192.168.1.20",
  port: 8765,
  token: "fictional-token",
  mac: "AA:BB:CC:DD:EE:FF",
};

describe("power command activity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it("records acceptance only after the PC accepts a signed local request", async () => {
    mocks.send.mockResolvedValue("lan");
    await runAction(pc, "shutdown", true);
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith(pc, {
      action: "shutdown",
      kind: "request_accepted",
      source: "app",
      via: "lan",
    });
  });
  it("records relay forwarding without claiming the PC accepted it", async () => {
    mocks.send.mockResolvedValue("cloud");
    await runAction(pc, "shutdown", true);
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith(pc, {
      action: "shutdown",
      kind: "request_forwarded",
      source: "app",
      via: "cloud",
    });
  });
  it("records a relay server error as unconfirmed rather than rejected", async () => {
    mocks.send.mockRejectedValue(
      new PowerCommandError("The cloud relay could not confirm delivery (500).", "unconfirmed", "cloud"),
    );
    await runAction(pc, "shutdown", true);
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith(pc, {
      action: "shutdown",
      kind: "request_unconfirmed",
      source: "app",
      via: "cloud",
      detail: "The cloud relay could not confirm delivery (500).",
    });
  });
  it("records rejection with the actual error and never calls it accepted", async () => {
    mocks.send.mockRejectedValue(new Error("The PC is offline."));
    await runAction(pc, "restart", true);
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith(pc, {
      action: "restart",
      kind: "request_rejected",
      source: "app",
      detail: "The PC is offline.",
    });
    expect(mocks.record).not.toHaveBeenCalledWith(
      pc,
      expect.objectContaining({ kind: "request_accepted" }),
    );
  });
});
