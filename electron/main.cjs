const { app, BrowserWindow, ipcMain, shell, Menu } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { stageWindowsHelper, actionErrorMessage, windowsActionNeedsElevation } = require("./windows-helper.cjs");
const { checkForUpdate } = require("./updates.cjs");

const execFileAsync = promisify(execFile);
const PORT = 20000 + ([...app.getName()].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % 12000);
const HOST = `127.0.0.1:${PORT}`;
const ROOT = path.join(__dirname, "renderer");
let actionRunning = false;
let availableUpdate = null;
let updateCheck;

function agentPath() {
  if (process.platform === "linux") return "/usr/local/lib/silentpower/SilentPowerAgent";
  if (process.platform === "win32") return path.join(process.env.ProgramFiles || "C:\\Program Files", "SilentPowerAgent", "SilentPowerAgent.exe");
  throw new Error("This settings app supports Windows and Linux.");
}

async function runAgent(action, relayEnabled) {
  if (actionRunning) throw new Error("Another service action is still running.");
  const args = action === "status" ? ["--status"]
    : action === "history" ? ["--history"]
    : action === "clear-history" ? ["--clear-history"]
    : action === "pair" ? ["--pair"]
    : action === "reset" ? ["--reset-pairing"]
    : action === "relay" ? ["--set-relay", relayEnabled ? "on" : "off"]
    : [];
  if (args.length === 0) throw new Error("Unknown service action.");
  actionRunning = true;
  let directory;
  try {
    directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), "silentpower-settings-"), { mode: 0o700 });
    const output = path.join(directory, "result.json");
    args.push("--management-output", output);
    if (process.platform === "linux") {
      await execFileAsync("pkexec", [agentPath(), ...args], { timeout: 120000, windowsHide: true });
    } else if (!windowsActionNeedsElevation(action)) {
      // Pairing and status only read the configuration created by the installer.
      // Running directly avoids a pointless UAC prompt and lets the agent write
      // into the same user's private temporary directory.
      await execFileAsync(agentPath(), args, { timeout: 120000, windowsHide: true });
    } else {
      const helper = await stageWindowsHelper(path.join(__dirname, "agent-action.ps1"), directory);
      await execFileAsync("powershell.exe", [
        "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", helper,
        "-Exe", agentPath(), "-Action", action, "-Output", output, "-Relay", relayEnabled ? "on" : "off",
      ], { timeout: 120000, windowsHide: true });
    }
    const result = JSON.parse(await fs.promises.readFile(output, "utf8"));
    if (typeof result.name !== "string" || typeof result.serviceRunning !== "boolean" || typeof result.relayEnabled !== "boolean") {
      throw new Error("The service returned an invalid response.");
    }
    return result;
  } catch (error) {
    throw new Error(actionErrorMessage(error));
  } finally {
    actionRunning = false;
    if (directory) await fs.promises.rm(directory, { recursive: true, force: true }).catch(() => {});
  }
}

ipcMain.handle("silentpower:action", (_event, action, relayEnabled) => runAgent(action, relayEnabled));
ipcMain.handle("silentpower:updates", async () => {
  updateCheck ??= checkForUpdate(app.getVersion(), process.platform).then((update) => { availableUpdate = update; return update; });
  return { installedVersion: app.getVersion(), update: await updateCheck };
});
ipcMain.handle("silentpower:open", (_event, page) => {
  if (page === "download-update") return availableUpdate ? shell.openExternal(availableUpdate.downloadUrl) : undefined;
  const urls = {
    donate: "https://www.buymeacoffee.com/enufstyle",
  };
  const url = urls[page];
  if (url) return shell.openExternal(url);
  return undefined;
});

const server = http.createServer(async (req, res) => {
  if (req.headers.host !== HOST) return res.writeHead(403).end();
  try {
    const pathname = decodeURIComponent(new URL(req.url, `http://${HOST}`).pathname);
    const file = path.join(ROOT, pathname === "/" ? "index.html" : pathname);
    if (!file.startsWith(ROOT + path.sep) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml" };
    res.writeHead(200, {
      "Content-Type": types[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'",
    });
    fs.createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});

function createWindow() {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: "#0a0a0a",
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#0a0a0a", symbolColor: "#a3a3a3", height: 36 },
    title: "SilentPower",
    icon: path.join(__dirname, "renderer", "icon.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, "preload.cjs") },
  });
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== `http://${HOST}/`) event.preventDefault();
  });
  win.loadURL(`http://${HOST}/`);
}

if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", (_event, argv) => {
  const [win] = BrowserWindow.getAllWindows();
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
  if (argv.includes("--pair")) win.webContents.send("silentpower:open", "pair");
  if (argv.includes("--reset")) win.webContents.send("silentpower:open", "reset");
});
app.on("window-all-closed", () => app.quit());
app.whenReady().then(() => {
  server.once("error", (error) => app.quit());
  server.listen(PORT, "127.0.0.1", createWindow);
});
