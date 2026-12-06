const fs = require("node:fs/promises");
const path = require("node:path");

// Electron can read ASAR files; external PowerShell cannot. Stage only the
// bundled, trusted script into the per-action private temporary directory.
async function stageWindowsHelper(source, directory) {
  const helper = path.join(directory, "agent-action.ps1");
  await fs.writeFile(helper, await fs.readFile(source), { mode: 0o600, flag: "wx" });
  return helper;
}

module.exports = { stageWindowsHelper };