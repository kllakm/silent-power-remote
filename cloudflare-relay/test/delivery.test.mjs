import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { build } from "esbuild";

test("relay delivery tolerates closing sockets and reports an uncertain result when none send", async () => {
  const directory = await mkdtemp(join(tmpdir(), "relay-delivery-test-"));
  const bundle = join(directory, "delivery.mjs");
  try {
    await build({
      entryPoints: [new URL("../src/delivery.ts", import.meta.url).pathname],
      bundle: true,
      format: "esm",
      platform: "browser",
      outfile: bundle,
    });
    const { forwardToSockets } = await import(pathToFileURL(bundle).href);
    const closing = { send() { throw new Error("closing"); } };
    const messages = [];
    const connected = { send(message) { messages.push(message); } };
    assert.equal(forwardToSockets([closing, connected], "signed-command"), "sent");
    assert.deepEqual(messages, ["signed-command"]);
    assert.equal(forwardToSockets([closing], "signed-command"), "unconfirmed");
    assert.equal(forwardToSockets([], "signed-command"), "unconfirmed");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
