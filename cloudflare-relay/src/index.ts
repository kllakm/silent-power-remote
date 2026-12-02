import { DurableObject } from "cloudflare:workers";
import { canRegister } from "./registration";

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
      const online = await env.PC_ROOM.get(env.PC_ROOM.idFromName(id)).isOnline();
      return json({ online });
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
      return json({ status: "sent" });
    }

    return json({ error: "not found" }, 404);
  },
};

/** One room per PC. Uses the WebSocket Hibernation API so idle sockets cost no duration. */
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
    // Answered by the runtime without waking the object.
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    return new Response(null, { status: 101, webSocket: client });
  }

  async isOnline(): Promise<boolean> {
    return this.ctx.getWebSockets().length > 0;
  }

  async sendAction(token: string, action: string): Promise<"sent" | "unauthorized" | "offline"> {
    const stored = await this.ctx.storage.get<string>("token");
    if (!stored || stored !== token) return "unauthorized";
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) return "offline";
    const msg = JSON.stringify({ action });
    for (const ws of sockets) ws.send(msg);
    return "sent";
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (message === "ping") ws.send("pong");
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      /* already closed */
    }
  }
}
