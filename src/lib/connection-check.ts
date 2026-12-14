import { RELAY_URL } from "@/config/links";
import { validCommandKey } from "@/lib/command-auth";
import { isNative } from "@/lib/platform";
import { loadSettings } from "@/lib/settings";
import { discoverLocalAddress, normalizeMac, type PairedPC, type PingResult } from "@/lib/pcs";

export interface ConnectionCheck {
  label: string;
  state: "passed" | "warning" | "failed" | "skipped";
  detail: string;
}

async function readStatus(url: string, timeout: number, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) controller.abort();
  const timer = setTimeout(abort, timeout);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error("Status unavailable");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid status");
    return data as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

const localStatus = (pc: PairedPC, signal?: AbortSignal) => readStatus(`http://${pc.ip}:${pc.port}/ping`, 1500, signal);
const relayStatus = (pc: PairedPC, signal?: AbortSignal) => readStatus(`${RELAY_URL.replace(/\/+$/, "")}/status?id=${encodeURIComponent(pc.id)}`, 4000, signal);

/** Read-only reachability, not proof of command authentication or a completed boot. */
export async function probePC(pc: PairedPC, signal?: AbortSignal): Promise<PingResult> {
  const native = await isNative();
  if (native && !signal?.aborted) {
    try {
      const data = await localStatus(pc, signal);
      if (data["id"] === pc.id && data["ok"] === true) return { online: true, mode: "lan" };
    } catch { /* try local discovery */ }
    if (!signal?.aborted && (await discoverLocalAddress(pc, signal))) {
      try {
        const data = await localStatus(pc, signal);
        if (data["id"] === pc.id && data["ok"] === true) return { online: true, mode: "lan" };
      } catch { /* relay is the last resort */ }
    }
  }
  if (signal?.aborted || (native && !loadSettings().relayEnabled)) return { online: false, mode: "offline" };
  try {
    const data = await relayStatus(pc, signal);
    if (!signal?.aborted && data["online"] === true && (!native || loadSettings().relayEnabled)) return { online: true, mode: "cloud" };
  } catch { /* not confirmed reachable */ }
  return { online: false, mode: "offline" };
}

/** Never sends credentials or a command. Saved key validity is deliberately not called authentication. */
export async function testConnection(pc: PairedPC, signal?: AbortSignal): Promise<ConnectionCheck[]> {
  const native = await isNative();
  const checks: ConnectionCheck[] = [];
  if (native) {
    let data: Record<string, unknown> | null = null;
    try { data = await localStatus(pc, signal); } catch { /* try local discovery */ }
    if ((!data || data["id"] !== pc.id || data["ok"] !== true) && !signal?.aborted && (await discoverLocalAddress(pc, signal))) {
      try { data = await localStatus(pc, signal); } catch { data = null; }
    }
    if (!data) {
      checks.push({ label: "Local network", state: "warning", detail: "No response after trying the saved address and local discovery. The PC may be asleep, off, on another network, or using an older PC app without discovery." });
    } else if (data["id"] !== pc.id || data["ok"] !== true) {
      checks.push({ label: "Local network", state: "failed", detail: "This address did not identify your paired PC. Open its settings app and scan the current QR code to refresh the address." });
    } else {
      checks.push({ label: "Local network", state: "passed", detail: "Your paired PC's agent responded on the local network." });
      if (data["protocol"] !== 2) checks.push({ label: "PC agent", state: "warning", detail: "Update the PC agent over your existing installation, then scan its new QR code. Do not uninstall or reset pairing." });
    }
  } else {
    checks.push({ label: "Local network", state: "skipped", detail: "The web remote uses the relay. Direct local checks require the Android app." });
  }
  if (signal?.aborted) return checks;
  if (native && !loadSettings().relayEnabled) {
    checks.push({ label: "Cloud relay", state: "skipped", detail: "Relay fallback is turned off in your app settings. Only local access will be used." });
  } else {
    try {
      const data = await relayStatus(pc, signal);
      if (native && !loadSettings().relayEnabled) {
        checks.push({ label: "Cloud relay", state: "skipped", detail: "Relay fallback was turned off during this check." });
      } else if (typeof data["online"] !== "boolean") {
        throw new Error("Invalid relay status");
      } else {
        checks.push(data["online"]
          ? { label: "Cloud relay", state: "passed", detail: "The relay received a recent heartbeat from your PC. This does not verify its signing key or prove a command will be accepted." }
          : { label: "Cloud relay", state: "warning", detail: "The relay is reachable, but your PC has not sent a recent heartbeat. It may be asleep, off, offline, or have remote access disabled in its settings app." });
      }
    } catch {
      checks.push({ label: "Cloud relay", state: "failed", detail: "Could not get a valid reply from the relay. Check this device's internet connection and try again. Local access may still work in the Android app." });
    }
  }
  checks.push({ label: "Saved pairing", state: validCommandKey(pc.commandKey) ? "skipped" : "failed", detail: validCommandKey(pc.commandKey)
    ? "A signing key is saved. This read-only check cannot verify that the PC accepts it. If commands report a pairing error, scan its newest QR code."
    : "This pairing needs a security upgrade. Update the PC agent over the existing installation, then scan its new QR code. Do not reset pairing." });
  checks.push({ label: "Wake-on-LAN", state: !native ? "skipped" : normalizeMac(pc.mac) ? "skipped" : "failed", detail: !native
    ? "Sending a wake signal requires the Android app on the PC's local network."
    : normalizeMac(pc.mac)
      ? "A valid MAC address is saved. Wake requires the same local network and Wake-on-LAN enabled on the PC. Hardware readiness cannot be checked remotely. No wake packet was sent."
      : "No valid MAC address is saved. Scan the PC's current QR code to refresh it." });
  return checks;
}