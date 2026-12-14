import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { build } from "esbuild";

test("heartbeat freshness expires at 70 seconds without inventing activity", async () => {
  const directory = await mkdtemp(join(tmpdir(), "relay-heartbeat-unit-"));
  const bundle = join(directory, "heartbeat.mjs");
  try {
    await build({
      entryPoints: [new URL("../src/heartbeat.ts", import.meta.url).pathname],
      bundle: true,
      format: "esm",
      platform: "browser",
      outfile: bundle,
    });
    const { heartbeatIsFresh, ONLINE_TIMEOUT_MS } = await import(pathToFileURL(bundle).href);
    const now = 1_800_000_000_000;
    assert.equal(ONLINE_TIMEOUT_MS, 70_000);
    assert.equal(heartbeatIsFresh(now - 70_000, now), true);
    assert.equal(heartbeatIsFresh(now - 70_001, now), false);
    assert.equal(heartbeatIsFresh(0, now), false, "legacy records must refresh before appearing online");
    assert.equal(heartbeatIsFresh(now + 1, now), false, "future timestamps are not heartbeats");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
