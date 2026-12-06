import { describe, expect, it } from "vitest";
import { commandSigningText, createSignedCommand, PC_UPDATE_MESSAGE } from "@/lib/command-auth";
import type { PairedPC } from "@/lib/pcs";

const pc: PairedPC = {
  id: "sp2_test",
  name: "Test PC",
  token: "relay-token",
  commandKey: "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f",
  ip: "192.168.1.2",
  port: 8765,
  mac: "",
};

const options = {
  nowMs: 1770000000000,
  nonce: new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]),
};

describe("signed command protocol", () => {
  it("matches the cross-platform HMAC vector", async () => {
    const command = await createSignedCommand(pc, "lock", options);
    expect(command).toEqual({
      v: 2,
      deviceId: "sp2_test",
      action: "lock",
      ts: 1770000000,
      nonce: "AAECAwQFBgcICQoLDA0ODw",
      sig: "zKHxT9Ubzeyotjn7FDudsK_StijSxPgQxxXuSe23530",
    });
  });

  it("authenticates every replay-relevant field", async () => {
    const other = { ...pc, id: "other" };
    expect((await createSignedCommand(other, "lock", options)).sig).not.toBe(
      (await createSignedCommand(pc, "lock", options)).sig,
    );
    expect((await createSignedCommand(pc, "sleep", options)).sig).not.toBe(
      (await createSignedCommand(pc, "lock", options)).sig,
    );
    expect(commandSigningText(pc.id, "lock", 1770000000, "nonce")).toBe(
      "SilentPower-command-v2\nsp2_test\nlock\n1770000000\nnonce",
    );
  });

  it("requires a fresh 32-byte key instead of falling back to the relay token", async () => {
    const legacy = { ...pc };
    delete legacy.commandKey;
    await expect(createSignedCommand(legacy, "lock", options)).rejects.toThrow(
      PC_UPDATE_MESSAGE,
    );
    await expect(createSignedCommand({ ...pc, commandKey: pc.token }, "lock", options)).rejects.toThrow(
      PC_UPDATE_MESSAGE,
    );
  });
});
