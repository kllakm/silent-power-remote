import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { build } from "esbuild";
import { Miniflare } from "miniflare";

// Synthetic credentials only. This test never contacts the deployed relay.
const token = "0123456789abcdef".repeat(4);
const id = "sp2_a8ae6e6ee929abea3afcfc5258c8ccd6f85273e0d4626d26c7279f3250f77c8e";

test("agent heartbeats are answered and keep a fresh connection online", async () => {
  const directory = await mkdtemp(join(tmpdir(), "relay-heartbeat-test-"));
  const bundle = join(directory, "relay.mjs");
  await build({
    entryPoints: [fileURLToPath(new URL("../src/index.ts", import.meta.url))],
    bundle: true,
    format: "esm",
    platform: "browser",
    external: ["cloudflare:workers"],
    outfile: bundle,
  });
  const mf = new Miniflare({
    rootPath: directory,
    modules: true,
    compatibilityDate: "2024-11-01",
    durableObjects: { PC_ROOM: { className: "PcRoom", useSQLite: true } },
    durableObjectsPersist: join(directory, "storage"),
    script: await readFile(bundle, "utf8"),
  });
  const sockets = [];
  const status = async () => (await (await mf.dispatchFetch(`http://localhost/status?id=${id}`)).json()).online;
  const connect = async () => {
    const response = await mf.dispatchFetch(`http://localhost/ws?id=${id}&token=${token}&protocol=2`, {
      headers: { Upgrade: "websocket" },
    });
    assert.equal(response.status, 101);
    response.webSocket.accept();
    sockets.push(response.webSocket);
    return response.webSocket;
  };
  const ping = async (socket) => {
    const pong = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("heartbeat not answered")), 2000);
      socket.addEventListener("message", (event) => {
        if (event.data !== "pong") return;
        clearTimeout(timer);
        resolve();
      }, { once: true });
    });
    socket.send("ping");
    await pong;
  };
  try {
    const socket = await connect();
    assert.equal(await status(), true, "a new agent connection starts fresh");
    await ping(socket);
    await ping(socket);
    assert.equal(await status(), true, "heartbeat replies preserve online status");
  } finally {
    for (const socket of sockets) {
      try { socket.close(); } catch { /* already closed */ }
    }
    await mf.dispose();
    await rm(directory, { recursive: true, force: true });
  }
});
