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

/** Sends the magic packet over UDP broadcast. Only works inside the Android app. */
export async function sendWakeOnLan(mac: string): Promise<void> {
  const packet = buildMagicPacket(mac);
  const { UDP } = await import("@frontall/capacitor-udp");
  const { socketId } = await UDP.create({ properties: {} });
  try {
    await UDP.bind({ socketId, address: "0.0.0.0", port: 0 });
    await UDP.setBroadcast({ socketId, enabled: true });
    const buffer = toBase64(packet);
    for (const port of [9, 7]) {
      await UDP.send({ socketId, address: "255.255.255.255", port, buffer });
    }
  } finally {
    await UDP.close({ socketId }).catch(() => undefined);
  }
}
