import type { PairedPC, PowerAction } from "@/lib/pcs";

export const PC_UPDATE_MESSAGE =
  "Update SilentPower on this PC, then scan its new QR code. Reinstall over the current version—do not uninstall or reset pairing.";

export interface SignedCommand {
  v: 2;
  deviceId: string;
  action: PowerAction;
  ts: number;
  nonce: string;
  sig: string;
}

export function validCommandKey(value: string | undefined): value is string {
  return typeof value === "string" && /^[0-9a-fA-F]{64}$/.test(value);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function commandSigningText(deviceId: string, action: PowerAction, ts: number, nonce: string): string {
  if (!deviceId || /[\r\n]/.test(deviceId)) throw new Error("Invalid PC ID.");
  if (!Number.isSafeInteger(ts) || ts < 0) throw new Error("Invalid command timestamp.");
  return `SilentPower-command-v2\n${deviceId}\n${action}\n${ts}\n${nonce}`;
}

export async function createSignedCommand(
  pc: PairedPC,
  action: PowerAction,
  options?: { nowMs?: number; nonce?: Uint8Array },
): Promise<SignedCommand> {
  if (!validCommandKey(pc.commandKey)) throw new Error(PC_UPDATE_MESSAGE);
  if (options?.nonce && options.nonce.length !== 16) throw new Error("Invalid command nonce.");
  const nonceBytes = new Uint8Array(new ArrayBuffer(16));
  if (options?.nonce) nonceBytes.set(options.nonce);
  else globalThis.crypto.getRandomValues(nonceBytes);
  const nonce = bytesToBase64Url(nonceBytes);
  const ts = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  const canonical = commandSigningText(pc.id, action, ts, nonce);
  const keyBytes = new Uint8Array(new ArrayBuffer(32));
  for (let i = 0; i < keyBytes.length; i++) {
    keyBytes[i] = Number.parseInt(pc.commandKey.slice(i * 2, i * 2 + 2), 16);
  }
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await globalThis.crypto.subtle.sign("HMAC", key, new TextEncoder().encode(canonical));
  return { v: 2, deviceId: pc.id, action, ts, nonce, sig: bytesToBase64Url(new Uint8Array(signature)) };
}
