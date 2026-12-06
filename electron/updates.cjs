const links = require("./release-links.json");

function versionParts(value) {
  if (typeof value !== "string" || !/^v?\d+\.\d+\.\d+$/.test(value)) return null;
  const parts = value.replace(/^v/, "").split(".").map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}

function isNewerVersion(latest, installed) {
  const next = versionParts(latest);
  const current = versionParts(installed);
  if (!next || !current) return false;
  for (let index = 0; index < 3; index++) {
    if (next[index] !== current[index]) return next[index] > current[index];
  }
  return false;
}

function selectUpdate(release, installed, platform) {
  if (!release || release.draft || release.prerelease || !isNewerVersion(release.tag_name, installed)) return null;
  const download = platform === "win32" ? links.windows : platform === "linux" ? links.linux : null;
  if (!download || !Array.isArray(release.assets)) return null;
  const name = new URL(download).pathname.split("/").pop();
  const expected = `https://github.com/${links.repo}/releases/download/${release.tag_name}/${name}`;
  const asset = release.assets.find((item) => item?.name === name && item.browser_download_url === expected && item.size > 0);
  if (!asset) return null; // Release jobs may still be uploading this platform's file.
  return { version: release.tag_name.replace(/^v/, ""), downloadUrl: expected };
}

async function checkForUpdate(installed, platform, fetchRelease = fetch) {
  try {
    const response = await fetchRelease(`https://api.github.com/repos/${links.repo}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "SilentPower-Settings" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    return selectUpdate(await response.json(), installed, platform);
  } catch {
    return null; // Offline/rate-limited checks must never block local controls.
  }
}

module.exports = { isNewerVersion, selectUpdate, checkForUpdate };