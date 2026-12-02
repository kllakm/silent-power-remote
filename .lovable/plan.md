# PC Power Remote: landing page, web remote, Windows agent, build pipeline

## What gets built

1. **Landing page (/)**: dark, mobile-first product page.
   - Hero with "Launch Web Remote" (goes to /app) and "Download" (smooth-scrolls to #download).
   - Four feature cards: Zero System Tray Clutter, Instant QR Pairing, Local-First & Zero Accounts, True Wake-on-LAN.
   - #download section with two cards:
     - Windows Silent Service (SilentPowerSetup.exe): 3-step quick start (Run installer → Scan popup QR code → Control PC) and the SmartScreen note ("More info → Run anyway").
     - Android App (.apk / Google Play): notes that it unlocks full Wake-on-LAN over Wi-Fi.
   - Smart routing: when the page has `?id=&token=`, or runs inside the Android app, it sends you to /app and keeps the query.

2. **Remote dashboard (/app)**
   - Paired PCs saved in the browser under `paired_pcs` (id, name, token, ip, port, mac). No database.
   - Auto-pairs from URL params, saves the PC, then removes the params from the address bar.
   - "Scan QR" modal (camera) and a manual pairing form; each PC can be removed.
   - Online/offline dot per PC, refreshed every 3 seconds.
   - Shut Down, Restart, Sleep and Lock buttons; Shut Down and Restart ask for confirmation first.
   - Wake PC button: sends a magic packet from the Android app; in a browser it explains that waking needs the Android app.
   - A small link back to the download page.
   - Safe-area padding for Android edge-to-edge screens.

3. **Repository files**
   - `capacitor.config.ts` with the settings you specified.
   - `pc-agent/go.mod`, `pc-agent/main.go`, `pc-agent/setup.iss`.
   - `.github/workflows/build-windows-agent.yml`.
   - `public/_redirects` containing `/* /index.html 200`.

## Technical details

- Routes: `src/routes/index.tsx` (landing page) and `src/routes/app.tsx` (dashboard), each with its own head() title and description. Root head gets `viewport-fit=cover`; the dark theme goes on `<html class="dark">` with tokens in `src/styles.css` (near-black background, electric-green "power" accent, display and mono fonts).
- `src/config/links.ts` exports `WINDOWS_SETUP_URL`, `ANDROID_APK_URL` and `GOOGLE_PLAY_URL` as GitHub Releases placeholders (`https://github.com/OWNER/REPO/releases/latest/download/...`).
- `src/lib/pcs.ts`: localStorage helpers, URL-param parsing, `ping(pc)` (fetch with a 2s AbortController timeout), `sendPower(pc, action)` (POST with Bearer token).
- `src/lib/wol.ts`: builds the magic packet (6×0xFF + 16×MAC) and sends it to 255.255.255.255:9 through `@frontall/capacitor-udp`, loaded with a dynamic import only when `Capacitor.isNativePlatform()` is true.
- QR scanner: `html5-qrcode`, loaded only in the browser inside the modal; it accepts either a pairing URL or JSON.
- Everything that reads `window` or localStorage runs in effects, so server-side rendering stays safe.
- Packages: `@capacitor/core`, `@capacitor/cli`, `@frontall/capacitor-udp`, `html5-qrcode`, `qrcode` (only for the docs; the agent renders the QR code itself).
- Go agent: uses `golang.org/x/sys/windows` and `windows/svc`, built with CGO_ENABLED=0. It exposes the HTTP API on :8765 (`GET /ping` → `{id,name,mac}`, `POST /power?action=shutdown|restart|sleep|lock` with Bearer check) and sends CORS headers, including `Access-Control-Allow-Private-Network`. Config lives in `C:\ProgramData\SilentPowerAgent\config.json` (id, random token, name, port, mac). `--install` and `--uninstall` manage the service, and `--pair` writes an HTML page with an embedded QR code (`github.com/skip2/go-qrcode`) that opens in the browser. The QR code links to `<WEB_APP_URL>/?id&token&ip&port&mac&name`. Lock runs `rundll32 user32.dll,LockWorkStation` in the active session through WTSGetActiveConsoleSessionId → WTSQueryUserToken → CreateProcessAsUser. Shutdown, restart and sleep go through ExitWindowsEx / SetSuspendState with privilege adjustment.
- Inno Setup: installs to Program Files, adds a netsh firewall rule for TCP 8765, enables Wake on Magic Packet with PowerShell `Set-NetAdapterAdvancedProperty`, plus `powercfg /deviceenablewake` where supported, then runs `--install` and `--pair`. The uninstaller removes the service and the firewall rule.
- Workflow: runs on windows-latest with setup-go. It builds the exe with `-ldflags="-s -w -H=windowsgui"`, compiles it with `choco install innosetup` + `iscc`, uploads the artifact, and on `v*` tags publishes the release with `softprops/action-gh-release`.

## Known limitation (important)

The published web app is served over HTTPS, and browsers block an HTTPS page from calling `http://192.168.x.x:8765`. Because of that, the browser version shows the controls and explains why, and the full remote works in the Android app, which serves the page over `http://` with cleartext allowed. Your capacitor config already does this. Capacitor's `webDir: 'dist'` may also need to point at the client output folder of this framework; the plan sets it to whatever the build actually produces and adds a comment explaining it.
