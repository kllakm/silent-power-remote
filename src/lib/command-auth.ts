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

export interface AddressReport {
  v: 1;
  ip: string;
  port: number;
  ts: number;
  sig: string;
  /** Present only in a local discovery response, binding it to one random request. */
  nonce?: string;
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
/** Reports older than this are ignored; the PC re-sends one every heartbeat. */
export const ADDRESS_REPORT_MAX_AGE_S = 600;

/**
 * Verifies a PC-signed LAN address relayed by the cloud. The relay cannot forge it
 * because only the paired PC and this device hold the command key.
 */
export async function verifyAddressReport(
  pc: PairedPC,
  report: unknown,
  nowMs = Date.now(),
): Promise<{ ip: string; port: number } | null> {
  if (!validCommandKey(pc.commandKey) || !report || typeof report !== "object") return null;
  const r = report as Record<string, unknown>;
  if (r["v"] !== 1 || typeof r["ip"] !== "string" || !IPV4.test(r["ip"])) return null;
  const port = r["port"];
  const ts = r["ts"];
  const sig = r["sig"];
  const nonce = r["nonce"];
  if (typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  if (typeof ts !== "number" || !Number.isSafeInteger(ts) || typeof sig !== "string") return null;
  if (nonce !== undefined && (typeof nonce !== "string" || !/^[A-Za-z0-9_-]{21}[AQgw]$/.test(nonce))) return null;
  const now = Math.floor(nowMs / 1000);
  if (ts > now + 120 || now - ts > ADDRESS_REPORT_MAX_AGE_S) return null;
  if (!pc.id || /[\r\n]/.test(pc.id)) return null;
  const keyBytes = new Uint8Array(new ArrayBuffer(32));
  for (let i = 0; i < keyBytes.length; i++) {
    keyBytes[i] = Number.parseInt(pc.commandKey.slice(i * 2, i * 2 + 2), 16);
  }
  const key = await globalThis.crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const text = nonce === undefined
    ? `SilentPower-address-v1\n${pc.id}\n${r["ip"]}\n${port}\n${ts}`
    : `SilentPower-discovery-v1\n${pc.id}\n${r["ip"]}\n${port}\n${ts}\n${nonce}`;
  const expected = bytesToBase64Url(new Uint8Array(await globalThis.crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text))));
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0 ? { ip: r["ip"], port } : null;
}
