import { RELAY_URL } from "@/config/links";
import { loadSettings } from "@/lib/settings";
import { isNative } from "@/lib/platform";
import { createSignedCommand, PC_UPDATE_MESSAGE, validCommandKey, verifyAddressReport } from "@/lib/command-auth";

export interface PairedPC {
  os?: "windows" | "linux";
  id: string;
  name: string;
  token: string;
  commandKey?: string;
  ip: string;
  port: number;
  mac: string;
}

export type PowerAction = "shutdown" | "restart" | "sleep" | "lock";

export const STORAGE_KEY = "paired_pcs";
export const DEFAULT_PORT = 8765;

export function loadPCs(): PairedPC[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as PairedPC[]) : [];
  } catch {
    return [];
  }
}

export function savePCs(pcs: PairedPC[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pcs));
  window.dispatchEvent(new Event("paired-pcs-changed"));
}

/** Insert or replace a PC by id. */
export function upsertPC(list: PairedPC[], pc: PairedPC): PairedPC[] {
  const i = list.findIndex((p) => p.id === pc.id);
  if (i === -1) return [...list, pc];
  const next = [...list];
  const previous = next[i];
  // Scanning an older QR must not silently downgrade an upgraded pairing.
  next[i] = { ...pc, ...(pc.commandKey ? {} : previous?.commandKey ? { commandKey: previous.commandKey } : {}) };
  return next;
}

export function hasPairingParams(params: URLSearchParams): boolean {
  return Boolean(params.get("id") && params.get("token"));
}

/** Build a PC from URL params; returns null when id, token or ip is missing. */
export function pcFromParams(params: URLSearchParams, fragment?: URLSearchParams): PairedPC | null {
  const id = params.get("id")?.trim();
  const token = params.get("token")?.trim();
  const ip = params.get("ip")?.trim();
  if (!id || !token || !ip) return null;
  const rawKey = fragment?.get("commandKey") ?? params.get("commandKey");
  const commandKey = rawKey?.trim() || undefined;
  if (commandKey !== undefined && !validCommandKey(commandKey)) return null;
  const port = Number(params.get("port"));
  return {
    id,
    token,
    ip,
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_PORT,
    mac: normalizeMac(params.get("mac") ?? ""),
    name: params.get("name")?.trim() || ip,
    os: params.get("os") === "linux" ? "linux" : "windows",
    ...(commandKey ? { commandKey } : {}),
  };
}

/** Accept a scanned QR payload: a pairing URL, a bare query string or JSON. */
export function pcFromQrText(text: string): PairedPC | null {
  const t = text.trim();
  if (t.startsWith("{")) {
    try {
      const o = JSON.parse(t) as Record<string, unknown>;
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(o)) if (v != null) p.set(k, String(v));
      return pcFromParams(p);
    } catch {
      return null;
    }
  }
  try {
    const url = new URL(t);
    return pcFromParams(url.searchParams, new URLSearchParams(url.hash.replace(/^#/, "")));
  } catch {
    return pcFromParams(new URLSearchParams(t.replace(/^\?/, "")));
  }
}

export function normalizeMac(mac: string): string {
  const hex = mac.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
  if (hex.length !== 12) return "";
  return hex.match(/.{2}/g)?.join(":") ?? "";
}

const base = (pc: PairedPC) => `http://${pc.ip}:${pc.port}`;
const relay = () => RELAY_URL.replace(/\/+$/, "");

export type ConnectionMode = "lan" | "cloud" | "offline";
export interface PingResult {
  online: boolean;
  mode: ConnectionMode;
}

export type PowerFailureOutcome = "rejected" | "unconfirmed";

/** A transport or server failure can occur after delivery, so it is not proof of rejection. */
export class PowerCommandError extends Error {
  readonly outcome: PowerFailureOutcome;
  readonly via?: "lan" | "cloud";

  constructor(message: string, outcome: PowerFailureOutcome, via?: "lan" | "cloud") {
    super(message);
    this.name = "PowerCommandError";
    this.outcome = outcome;
    if (via) this.via = via;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 1500): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The local-only switch only exists in the Android app: a browser page loaded over
 * HTTPS cannot reach a PC's plain-HTTP address at all, so there it would leave no
 * working path. Read fresh at each use so a change mid-request still applies.
 */
async function relayAllowed(): Promise<boolean> {
  if (!(await isNative())) return true;
  return loadSettings().relayEnabled;
}

/**
 * Called only after the saved local address failed and discovery or the relay answered:
 * if the PC's signed report shows a new LAN address, save it so the next attempt goes local again.
 * Returns true when the saved address changed.
 */
export async function applyAddressReport(pc: PairedPC, report: unknown): Promise<boolean> {
  const verified = await verifyAddressReport(pc, report).catch(() => null);
  if (!verified || (verified.ip === pc.ip && verified.port === pc.port)) return false;
  if (typeof window === "undefined") return false;
  const list = loadPCs();
  if (!list.some((p) => p.id === pc.id)) return false;
  savePCs(list.map((p) => (p.id === pc.id ? { ...p, ip: verified.ip, port: verified.port } : p)));
  pc.ip = verified.ip;
  pc.port = verified.port;
  return true;
}

/**
 * Android-only local discovery. The native side broadcasts only the public PC ID
 * and a random nonce; both native and web layers verify the signed response.
 */
export async function discoverLocalAddress(pc: PairedPC, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted || !(await isNative())) return false;
  try {
    const { androidControls } = await import("@/lib/android-controls");
    const controls = await androidControls();
    if (!controls || signal?.aborted) return false;
    const result = await controls.discover({ pc });
    return !signal?.aborted && result.address ? applyAddressReport(pc, result.address) : false;
  } catch {
    return false;
  }
}

/** Direct LAN, signed local discovery and retry, then optional relay fallback. */
export async function ping(pc: PairedPC): Promise<PingResult> {
  try {
    const res = await fetchWithTimeout(`${base(pc)}/ping`);
    if (res.ok) return { online: true, mode: "lan" };
  } catch {
    /* try local discovery before relay */
  }
  if (await discoverLocalAddress(pc)) {
    try {
      const res = await fetchWithTimeout(`${base(pc)}/ping`);
      if (res.ok) return { online: true, mode: "lan" };
    } catch {
      /* relay is the last resort */
    }
  }
  if (!(await relayAllowed())) return { online: false, mode: "offline" };
  try {
    const res = await fetchWithTimeout(`${relay()}/status?id=${encodeURIComponent(pc.id)}`, {}, 4000);
    if (res.ok) {
      const data = (await res.json()) as { online?: boolean; address?: unknown };
      if (data.online && (await relayAllowed())) {
        await applyAddressReport(pc, data.address);
        return { online: true, mode: "cloud" };
      }
    }
  } catch {
    /* offline */
  }
  return { online: false, mode: "offline" };
}

/** Sends one signed command over LAN, reusing that exact envelope for relay fallback. */
export async function sendPower(pc: PairedPC, action: PowerAction): Promise<"lan" | "cloud"> {
  const command = await createSignedCommand(pc, action);
  const body = JSON.stringify(command);
  let lanRes: Response | null = null;
  try {
    lanRes = await fetchWithTimeout(`${base(pc)}/v2/power`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
  } catch {
    lanRes = null; // The request may have been delivered despite the missing response.
  }
  if (!lanRes && (await discoverLocalAddress(pc))) {
    try {
      // The exact same nonce makes this retry safe if the first request was delivered.
      lanRes = await fetchWithTimeout(`${base(pc)}/v2/power`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
    } catch {
      lanRes = null;
    }
  }
  if (lanRes) {
    if (lanRes.status === 404 || lanRes.status === 410)
      throw new PowerCommandError(PC_UPDATE_MESSAGE, "rejected", "lan");
    if (lanRes.status === 401)
      throw new PowerCommandError(
        "The PC rejected the security signature. Scan its newest QR code.",
        "rejected",
        "lan",
      );
    if (lanRes.status === 429)
      throw new PowerCommandError("Too many commands. Wait a moment and try again.", "rejected", "lan");
    if (!lanRes.ok)
      throw new PowerCommandError(
        `The PC answered with an error (${lanRes.status}).`,
        lanRes.status >= 500 ? "unconfirmed" : "rejected",
        "lan",
      );
    return "lan";
  }
  if (!(await relayAllowed())) {
    throw new PowerCommandError(
      `Couldn't reach ${pc.name} on your local network. Relay fallback is turned off.`,
      "unconfirmed",
    );
  }
  let res: Response;
  try {
    res = await fetchWithTimeout(
      `${relay()}/v2/power`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: pc.id, token: pc.token, command }),
      },
      8000,
    );
  } catch {
    throw new PowerCommandError(
      `Couldn't confirm delivery to ${pc.name} on your local network or through the cloud.`,
      "unconfirmed",
      "cloud",
    );
  }
  if (!res.ok) {
    const message =
      res.status === 409
        ? PC_UPDATE_MESSAGE
        : res.status === 401
          ? "The PC rejected the pairing token. Pair it again."
          : res.status === 404
            ? `${pc.name} is offline.`
            : res.status === 429
              ? "Too many commands. Wait a moment and try again."
              : `The cloud relay could not confirm delivery (${res.status}).`;
    // The earlier LAN attempt may already have succeeded even when the relay rejects its fallback.
    throw new PowerCommandError(message, "unconfirmed", "cloud");
  }
  try {
    const data = (await res.json()) as { address?: unknown };
    await applyAddressReport(pc, data.address);
  } catch {
    /* older relays reply without an address */
  }
  return "cloud";
}
