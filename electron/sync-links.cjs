// Generate packaged desktop configuration from the app's single link source.
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../src/config/links.ts"), "utf8");
const repo = source.match(/export const GITHUB_REPO = "([^"]+)";/)?.[1];
if (!repo || !/^[\w-]+\/[\w.-]+$/.test(repo)) throw new Error("Invalid release repository in links.ts");
function link(name) {
  const value = source.match(new RegExp(`export const ${name} = \x60([^\x60]+)\x60;`))?.[1];
  if (!value) throw new Error(`Missing ${name} in links.ts`);
  return value.replaceAll("${GITHUB_REPO}", repo);
}
fs.writeFileSync(path.join(__dirname, "release-links.json"), JSON.stringify({
  repo,
  windows: link("WINDOWS_SETUP_URL"),
  linux: link("LINUX_AGENT_URL"),
}, null, 2) + "\n");