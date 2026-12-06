import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { stageWindowsHelper } = require("../../electron/windows-helper.cjs") as {
  stageWindowsHelper: (source: string, directory: string) => Promise<string>;
};

describe("packaged Windows management helper", () => {
  it("stages the exact bundled script into a real path outside the app archive, including spaces", async () => {
    const directory = await mkdtemp(join(tmpdir(), "SilentPower settings "));
    try {
      const source = join(process.cwd(), "electron/agent-action.ps1");
      const helper = await stageWindowsHelper(source, directory);
      expect(helper).toBe(join(directory, "agent-action.ps1"));
      expect((await stat(helper)).isFile()).toBe(true);
      expect(await readFile(helper, "utf8")).toBe(await readFile(source, "utf8"));
      // A collision must not overwrite an existing script.
      await expect(stageWindowsHelper(source, directory)).rejects.toMatchObject({ code: "EEXIST" });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
