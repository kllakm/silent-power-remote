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

test("v2 forwards intact commands only to opted-in agents and preserves legacy delivery", async () => {
  const directory = await mkdtemp(join(tmpdir(), "signed-relay-test-"));
  const bundle = join(directory, "relay.mjs");
  await build({
    entryPoints: [fileURLToPath(new URL("../src/index.ts", import.meta.url))],
    bundle: true, format: "esm", platform: "browser",
    external: ["cloudflare:workers"], outfile: bundle,
  });
  const options = {
    rootPath: directory, modules: true, compatibilityDate: "2024-11-01",
    durableObjects: { PC_ROOM: { className: "PcRoom", useSQLite: true } },
    durableObjectsPersist: join(directory, "storage"),
  };
  const mf = new Miniflare({ ...options, script: `
    import { DurableObject } from "cloudflare:workers";
    export class PcRoom extends DurableObject {
      async fetch() {
        await this.ctx.storage.put("token", "existing-key");
        return new Response("seeded");
      }
    }
    export default { fetch(req, env) {
      return env.PC_ROOM.get(env.PC_ROOM.idFromName("offline-room")).fetch(req);
    }};
  ` });
  const sockets = [];
  const command = { v: 2, deviceId: id, action: "lock", ts: 1730000000,
    nonce: "test-nonce", sig: "opaque-agent-verified-signature" };
  const post = (body, path = "/v2/power") => mf.dispatchFetch(`http://localhost${path}`, {
    method: "POST", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
  const connect = async (protocol = "") => {
    const response = await mf.dispatchFetch(`http://localhost/ws?id=${id}&token=${token}${protocol}`, {
      headers: { Upgrade: "websocket" },
    });
    assert.equal(response.status, 101);
    const socket = response.webSocket;
    socket.accept();
    sockets.push(socket);
    return socket;
  };
  const nextMessage = (socket) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("command not delivered")), 3000);
    socket.addEventListener("message", (event) => {
      clearTimeout(timer);
      resolve(JSON.parse(event.data));
    }, { once: true });
  });
  try {
    await mf.dispatchFetch("http://localhost/seed");
    await mf.setOptions({ ...options, script: await readFile(bundle, "utf8") });
    const offline = { ...command, deviceId: "offline-room" };
    assert.equal((await post({ deviceId: "offline-room", token: "wrong", command: offline })).status, 401);
    assert.equal((await post({ deviceId: "offline-room", token: "existing-key", command: offline })).status, 404);

    const old = await connect();
    const oldMessages = [];
    old.addEventListener("message", (event) => oldMessages.push(JSON.parse(event.data)));
    const outdated = await post({ deviceId: id, token, command });
    assert.equal(outdated.status, 409);
    assert.deepEqual(await outdated.json(), { error: "agent_update_required" });
    const legacyReceived = nextMessage(old);
    assert.equal((await post({ deviceId: id, token, action: "lock" }, "/power")).status, 200);
    assert.deepEqual(await legacyReceived, { action: "lock" });
    assert.deepEqual(oldMessages, [{ action: "lock" }]);

    const socket = await connect("&protocol=2");
    const received = nextMessage(socket);
    assert.equal((await post({ deviceId: id, token: "wrong", command })).status, 401);
    assert.equal((await post({ deviceId: id, token, action: "lock" }, "/power")).status, 409);
    const sent = await post({ deviceId: id, token, command });
    assert.equal(sent.status, 200);
    assert.deepEqual(await sent.json(), { status: "sent", address: null });
    assert.deepEqual(await received, command);

    for (const invalid of [null, [], {}, { ...command, v: "2" },
      { ...command, deviceId: "other" }, { ...command, action: "exec" },
      { ...command, ts: 1.5 }, { ...command, ts: "123" },
      { ...command, nonce: "" }, { ...command, sig: "" }, { ...command, extra: true }]) {
      assert.equal((await post({ deviceId: id, token, command: invalid })).status, 400);
    }
    for (const invalid of [null, [], {}, { deviceId: 123, token, command }, { deviceId: id, token: [], command }]) {
      assert.equal((await post(invalid)).status, 400);
    }
    assert.equal((await post({ deviceId: id, token, command: { ...command, nonce: "x".repeat(4096) } })).status, 413);
    assert.equal((await mf.dispatchFetch("http://localhost/v2/power", { method: "POST", body: "{" })).status, 400);

    // Unknown protocol values must fail closed rather than opt into v2.
    await connect("&protocol=3");
    assert.equal((await post({ deviceId: id, token, command })).status, 409);

    // Five authenticated commands already counted in this room; the 31st is rejected.
    for (let i = 0; i < 25; i++) {
      assert.equal((await post({ deviceId: id, token, action: "lock" }, "/power")).status, 200);
    }
    assert.equal((await post({ deviceId: id, token, action: "lock" }, "/power")).status, 429);
  } finally {
    for (const socket of sockets) socket.close();
    await mf.dispose();
    await rm(directory, { recursive: true, force: true });
  }
});
