import { normalizeMac } from "./pcs";

/** Magic packet: 6 × 0xFF followed by the MAC repeated 16 times (102 bytes). */
export function buildMagicPacket(mac: string): Uint8Array {
  const norm = normalizeMac(mac);
  if (!norm) throw new Error("This PC has no valid MAC address saved.");
  const bytes = norm.split(":").map((h) => parseInt(h, 16));
  const packet = new Uint8Array(102);
  packet.fill(0xff, 0, 6);
  for (let i = 0; i < 16; i++) packet.set(bytes, 6 + i * 6);
  return packet;
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}

export async function isNative(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const { Capacitor } = await import("@capacitor/core");
  return Capacitor.isNativePlatform();
}

/** Broadcast targets: the global broadcast plus the PC's own /24 subnet broadcast, which many routers and Android handle more reliably. */
export function wakeTargets(ip?: string): string[] {
  const targets = ["255.255.255.255"];
  const m = ip?.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m && m.slice(1).every((o) => Number(o) <= 255)) targets.push(`${m[1]}.${m[2]}.${m[3]}.255`);
  return targets;
}

/** Sends the magic packet over UDP broadcast. Only works inside the Android app. Succeeds if any target accepts it. */
export async function sendWakeOnLan(mac: string, ip?: string): Promise<void> {
  const packet = buildMagicPacket(mac);
  const { UDP } = await import("@frontall/capacitor-udp");
  const { socketId } = await UDP.create({ properties: {} });
  try {
    await UDP.bind({ socketId, address: "0.0.0.0", port: 0 });
    await UDP.setBroadcast({ socketId, enabled: true });
    const buffer = toBase64(packet);
    let sent = 0;
    let firstError: unknown = null;
    for (const address of wakeTargets(ip)) {
      for (const port of [9, 7]) {
        try {
          await UDP.send({ socketId, address, port, buffer });
          sent++;
        } catch (e) {
          firstError ??= e;
        }
      }
    }
    if (sent === 0) throw firstError instanceof Error ? firstError : new Error("Couldn't send the wake signal.");
  } finally {
    await UDP.close({ socketId }).catch(() => undefined);
  }
}
