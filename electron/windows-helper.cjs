const fs = require("node:fs/promises");
const path = require("node:path");

// Electron can read ASAR files; external PowerShell cannot. Stage only the
// bundled, trusted script into the per-action private temporary directory.
async function stageWindowsHelper(source, directory) {
  const helper = path.join(directory, "agent-action.ps1");
  await fs.writeFile(helper, await fs.readFile(source), { mode: 0o600, flag: "wx" });
  return helper;
}

function windowsActionNeedsElevation(action) {
  return action === "reset" || action === "relay" || action === "clear-history";
}

function actionErrorMessage(error) {
  if (error?.killed) return "The service action timed out. Check the service status and try again.";
  const detail = [error?.stderr, error?.stdout]
    .filter((value) => typeof value === "string" && value.trim())
    .map((value) => value.trim())
    .join("\n");
  if (detail) return detail;
  if (error?.code === 1) return "The action was cancelled or failed. Check the service status and try again.";
  return error?.message || "The service action failed.";
}

module.exports = { stageWindowsHelper, actionErrorMessage, windowsActionNeedsElevation };
