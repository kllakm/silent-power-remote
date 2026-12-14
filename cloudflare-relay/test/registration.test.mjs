import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { build } from "esbuild";
import { Miniflare } from "miniflare";

// All credentials in this test are synthetic; never contact the live relay.
const token = "0123456789abcdef".repeat(4);
const id = "sp2_a8ae6e6ee929abea3afcfc5258c8ccd6f85273e0d4626d26c7279f3250f77c8e";

test("hardened relay registers, reconnects, delivers commands, and preserves legacy storage", async () => {
  const directory = await mkdtemp(join(tmpdir(), "silentpower-relay-test-"));
  const options = {
    rootPath: directory,
    modules: true,
    compatibilityDate: "2024-11-01",
    durableObjects: { PC_ROOM: { className: "PcRoom", useSQLite: true } },
    durableObjectsPersist: join(directory, "storage"),
  };
  // Seed a pre-upgrade room in an isolated Worker before loading production
  // code. The test-only initializer is never bundled into the deployed relay.
  const fixture = `
    import { DurableObject } from "cloudflare:workers";
    export class PcRoom extends DurableObject {
      async fetch() {
        await this.ctx.storage.put("token", "existing-key");
        return new Response("seeded");
      }
    }
    export default { fetch(req, env) {
      return env.PC_ROOM.get(env.PC_ROOM.idFromName("legacy-room")).fetch(req);
    }};
  `;
  const mf = new Miniflare({ ...options, script: fixture });
  const sockets = [];
  const connect = (room, key) => mf.dispatchFetch(`http://localhost/ws?id=${room}&token=${key}`, {
    headers: { Upgrade: "websocket" },
  });
  const power = (room, key, action) => mf.dispatchFetch("http://localhost/power", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceId: room, token: key, action }),
  });
  const accept = (response) => {
    assert.equal(response.status, 101);
    assert.ok(response.webSocket);
    response.webSocket.accept();
    sockets.push(response.webSocket);
    return response.webSocket;
  };
  try {
    assert.equal((await mf.dispatchFetch("http://localhost/seed")).status, 200);
    const bundle = join(directory, "relay.mjs");
    await build({
      entryPoints: [fileURLToPath(new URL("../src/index.ts", import.meta.url))],
      bundle: true,
      format: "esm",
      platform: "browser",
      external: ["cloudflare:workers"],
      outfile: bundle,
    });
    await mf.setOptions({ ...options, script: await readFile(bundle, "utf8") });

    // An ID-only attacker cannot poison storage before the legitimate agent.
    assert.equal((await connect(id, "a".repeat(64))).status, 401);
    assert.equal((await connect("unclaimed-legacy", "existing-key")).status, 401);
    accept(await connect(id, token));
    assert.deepEqual(await (await mf.dispatchFetch(`http://localhost/status?id=${id}`)).json(), { online: true, address: null });
    assert.equal((await connect(id, "a".repeat(64))).status, 401);

    // A rejected request must not close the agent; reconnection must work.
    const socket = accept(await connect(id, token));
    const received = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("command not delivered")), 5000);
      socket.addEventListener("message", (event) => {
        clearTimeout(timer);
        resolve(JSON.parse(event.data));
      }, { once: true });
    });
    assert.equal((await power(id, "a".repeat(64), "lock")).status, 401);
    assert.equal((await power(id, token, "lock")).status, 200);
    assert.deepEqual(await received, { action: "lock" });
    assert.equal((await power(id, token, "run-program")).status, 400);

    // Existing credentials survive a deployment, with no reset or re-pairing.
    accept(await connect("legacy-room", "existing-key"));
    assert.equal((await connect("legacy-room", token)).status, 401);
    assert.equal((await power("legacy-room", "existing-key", "lock")).status, 200);
  } finally {
    for (const socket of sockets) socket.close();
    await mf.dispose();
    await rm(directory, { recursive: true, force: true });
  }
});