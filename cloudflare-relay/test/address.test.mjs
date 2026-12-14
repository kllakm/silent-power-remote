import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { build } from "esbuild";

test("address reports are shape-checked before storage", async () => {
  const directory = await mkdtemp(join(tmpdir(), "relay-address-"));
  const bundle = join(directory, "address.mjs");
  try {
    await build({ entryPoints: [new URL("../src/address.ts", import.meta.url).pathname], bundle: true, format: "esm", platform: "browser", outfile: bundle });
    const { parseAddressReport } = await import(pathToFileURL(bundle).href);
    const sig = "a".repeat(43);
    const good = { v: 1, ip: "192.168.86.42", port: 8765, ts: 5, sig };
    assert.deepEqual(parseAddressReport(JSON.stringify(good)), good);
    for (const bad of [{ ...good, ip: "evil.com" }, { ...good, port: 0 }, { ...good, v: 2 }, { ...good, sig: "x" }])
      assert.equal(parseAddressReport(JSON.stringify(bad)), null);
    assert.equal(parseAddressReport("not json"), null);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
