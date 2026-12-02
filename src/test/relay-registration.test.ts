import { webcrypto } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { canRegister } from "../../cloudflare-relay/src/registration";

vi.stubGlobal("crypto", webcrypto);
afterAll(() => vi.unstubAllGlobals());

const token = "0123456789abcdef".repeat(4);
const id = "sp2_a8ae6e6ee929abea3afcfc5258c8ccd6f85273e0d4626d26c7279f3250f77c8e";

describe("first relay registration", () => {
  it("accepts an ID matching the agent's token fingerprint", async () => {
    expect(await canRegister(id, token, undefined)).toBe(true);
  });
  it("rejects an attacker claiming a known ID with another key", async () => {
    expect(await canRegister(id, "a".repeat(64), undefined)).toBe(false);
  });
  it("rejects unclaimed legacy IDs", async () => {
    expect(await canRegister("abcdef0123456789", token, undefined)).toBe(false);
  });
  it("rejects malformed keys even when their hash could be used as an ID", async () => {
    expect(await canRegister(id, "short-key", undefined)).toBe(false);
  });
  it("keeps already-registered legacy pairings valid", async () => {
    expect(await canRegister("legacy-room", "existing-key", "existing-key")).toBe(true);
  });
  it("does not overwrite a registered room with a different key", async () => {
    expect(await canRegister("legacy-room", token, "existing-key")).toBe(false);
  });
  it("does not turn an empty stored credential into an open registration", async () => {
    expect(await canRegister(id, token, "")).toBe(false);
  });
});