import { DurableObject } from "cloudflare:workers";
import { forwardToSockets } from "./delivery";
import { heartbeatIsFresh } from "./heartbeat";
import { canRegister } from "./registration";
import { parseAddressReport, type AddressReport } from "./address";

export interface Env {
  PC_ROOM: DurableObjectNamespace<PcRoom>;
}

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS } });

const ACTIONS = new Set(["shutdown", "restart", "sleep", "lock"]);

const MAX_COMMAND_BODY_BYTES = 4096;
const ROOM_COMMAND_LIMIT = 30;
const ROOM_COMMAND_WINDOW_MS = 60_000;
type SignedCommand = {
  v: 2;
  deviceId: string;
  action: string;
  ts: number;
  nonce: string;
  sig: string;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isNonemptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

/** Bound bytes while streaming, including requests without Content-Length. */
async function readCommandBody(req: Request): Promise<unknown> {
  const reader = req.body?.getReader();
  if (!reader) throw new Error("invalid JSON");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_COMMAND_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        throw new RangeError("request body too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === "/ws" && req.method === "GET") {
      const id = url.searchParams.get("id");
      if (!id || !url.searchParams.get("token")) return json({ error: "id and token required" }, 400);
      return env.PC_ROOM.get(env.PC_ROOM.idFromName(id)).fetch(req);
    }

    if (url.pathname === "/status" && req.method === "GET") {
      const id = url.searchParams.get("id");
      if (!id) return json({ error: "id required" }, 400);
      const room = env.PC_ROOM.get(env.PC_ROOM.idFromName(id));
      const online = await room.isOnline();
      // The report is signed by the PC; clients verify it before trusting the address.
      return json(online ? { online, address: await room.address() } : { online });
    }

    if (url.pathname === "/v2/power" && req.method === "POST") {
      let body: unknown;
      try {
        body = await readCommandBody(req);
      } catch (error) {
        return json({ error: error instanceof RangeError ? "request body too large" : "invalid JSON" }, error instanceof RangeError ? 413 : 400);
      }
      if (!isObject(body) || !isNonemptyString(body.deviceId) || !isNonemptyString(body.token) || !isObject(body.command)) {
        return json({ error: "deviceId, token and command required" }, 400);
      }
      const { deviceId, token, command } = body;
      if (Object.keys(command).sort().join(",") !== "action,deviceId,nonce,sig,ts,v" ||
          command.v !== 2 || command.deviceId !== deviceId ||
          typeof command.action !== "string" || !ACTIONS.has(command.action) ||
          !Number.isSafeInteger(command.ts) ||
          !isNonemptyString(command.nonce) || !isNonemptyString(command.sig)) {
        return json({ error: "invalid command" }, 400);
      }
      const result = await env.PC_ROOM.get(env.PC_ROOM.idFromName(deviceId)).sendSignedCommand(token, command as SignedCommand);
      if (result === "unauthorized") return json({ error: "unauthorized" }, 401);
      if (result === "offline") return json({ error: "PC not connected" }, 404);
      if (result === "rate_limited") return json({ error: "too many commands" }, 429);
      if (result === "update_required") return json({ error: "agent_update_required" }, 409);
      if (result === "unconfirmed") return json({ error: "delivery_unconfirmed" }, 502);
      return json({ status: "sent", address: await env.PC_ROOM.get(env.PC_ROOM.idFromName(deviceId)).address() });
    }

    if (url.pathname === "/power" && req.method === "POST") {
      let body: { deviceId?: string; token?: string; action?: string };
      try {
        body = await req.json();
      } catch {
        return json({ error: "invalid JSON" }, 400);
      }
      const { deviceId, token, action } = body;
      if (!deviceId || !token || !action || !ACTIONS.has(action)) return json({ error: "deviceId, token and a valid action required" }, 400);
      const result = await env.PC_ROOM.get(env.PC_ROOM.idFromName(deviceId)).sendAction(token, action);
      if (result === "unauthorized") return json({ error: "unauthorized" }, 401);
      if (result === "offline") return json({ error: "PC not connected" }, 404);
      if (result === "rate_limited") return json({ error: "too many commands" }, 429);
      if (result === "update_required") return json({ error: "agent_update_required" }, 409);
      if (result === "unconfirmed") return json({ error: "delivery_unconfirmed" }, 502);
      return json({ status: "sent" });
    }

    return json({ error: "not found" }, 404);
  },
};

/** One room per PC. Hibernation still applies between the agent's heartbeat messages. */
export class PcRoom extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
    const params = new URL(req.url).searchParams;
    const id = params.get("id") ?? "";
    const token = params.get("token") ?? "";
    // The transaction also prevents simultaneous first connections from
    // overwriting a credential while fingerprint verification is awaiting.
    const authorized = await this.ctx.storage.transaction(async (storage) => {
      const stored = await storage.get<string>("token");
      if (!(await canRegister(id, token, stored))) return false;
      if (stored === undefined) await storage.put("token", token);
      return true;
    });
    if (!authorized) return new Response("Unauthorized", { status: 401 });

    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, "replaced");
      } catch {
        /* already closed */
      }
    }

    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      protocol: params.get("protocol") === "2" ? 2 : 1,
      lastHeartbeat: Date.now(),
    });
    return new Response(null, { status: 101, webSocket: client });
  }

  private attachment(ws: WebSocket): { protocol: number; lastHeartbeat: number } {
    const value = ws.deserializeAttachment() as { protocol?: number; lastHeartbeat?: number } | undefined;
    return {
      protocol: value?.protocol === 2 ? 2 : 1,
      lastHeartbeat: typeof value?.lastHeartbeat === "number" ? value.lastHeartbeat : 0,
    };
  }

  /** Close abandoned records so the agent reconnects instead of remaining falsely online. */
  private liveSockets(): WebSocket[] {
    const now = Date.now();
    const fresh: WebSocket[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (heartbeatIsFresh(this.attachment(ws).lastHeartbeat, now)) {
        fresh.push(ws);
      } else {
        try {
          ws.close(1000, "heartbeat expired");
        } catch {
          /* already closed */
        }
      }
    }
    return fresh;
  }

  async isOnline(): Promise<boolean> {
    return this.liveSockets().length > 0;
  }

  private async allowCommand(): Promise<boolean> {
    return this.ctx.storage.transaction(async (storage) => {
      const now = Date.now();
      const current = await storage.get<{ started: number; count: number }>("command-rate");
      if (!current || now - current.started >= ROOM_COMMAND_WINDOW_MS) {
        await storage.put("command-rate", { started: now, count: 1 });
        return true;
      }
      if (current.count >= ROOM_COMMAND_LIMIT) return false;
      await storage.put("command-rate", { started: current.started, count: current.count + 1 });
      return true;
    });
  }

  async sendAction(token: string, action: string): Promise<"sent" | "unauthorized" | "offline" | "rate_limited" | "update_required" | "unconfirmed"> {
    const stored = await this.ctx.storage.get<string>("token");
    if (!stored || stored !== token) return "unauthorized";
    if (!(await this.allowCommand())) return "rate_limited";
    const sockets = this.liveSockets();
    if (sockets.length === 0) return "offline";
    const legacy = sockets.filter((ws) => this.attachment(ws).protocol !== 2);
    if (legacy.length === 0) return "update_required";
    return forwardToSockets(legacy, JSON.stringify({ action }));
  }

  async sendSignedCommand(token: string, command: SignedCommand): Promise<"sent" | "unauthorized" | "offline" | "update_required" | "rate_limited" | "unconfirmed"> {
    const stored = await this.ctx.storage.get<string>("token");
    if (!stored || stored !== token) return "unauthorized";
    if (!(await this.allowCommand())) return "rate_limited";
    const sockets = this.liveSockets();
    if (sockets.length === 0) return "offline";
    const compatible = sockets.filter((ws) => this.attachment(ws).protocol === 2);
    if (compatible.length === 0) return "update_required";
    return forwardToSockets(compatible, JSON.stringify(command));
  }

  async address(): Promise<AddressReport | null> {
    return (await this.ctx.storage.get<AddressReport>("address")) ?? null;
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message === "string" && message.startsWith("addr:")) {
      const report = parseAddressReport(message.slice(5));
      if (report) await this.ctx.storage.put("address", report);
      return;
    }
    if (message !== "ping") return;
    ws.serializeAttachment({ ...this.attachment(ws), lastHeartbeat: Date.now() });
    ws.send("pong");
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      /* already closed */
    }
  }
}
