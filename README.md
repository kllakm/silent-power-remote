# Silent Power Remote

Build a dark-mode, mobile-first PC Power Remote web app with both a public marketing landing page and a functional remote control dashboard, and also generate the supporting Windows Service agent, GitHub Actions build workflow, and Capacitor config files in the repository:

Public Landing Page (/):

Design a clean, modern dark-mode product landing page advertising the app's key selling points: Zero System Tray Clutter (runs silently as a native Windows Service), Instant QR Pairing (no manual IP/firewall/MAC hunting), Local-First & Zero Accounts (instant Wi-Fi control with no cloud latency or subscriptions), and True Wake-on-LAN via the Android app.

Include a primary "Launch Web Remote" CTA button navigating to /app and a "Download" button that smooth-scrolls to a dedicated #download section on the page.

Build the #download section with two clean download cards:

Windows Silent Service (SilentPowerSetup.exe): Linking to the GitHub Releases download URL, with a brief 3-step quick-start note (Run installer → Scan popup QR code → Control PC) and a subtle note about clicking "More info → Run anyway" if Windows SmartScreen appears.

Android App (.apk / Google Play): Linking to the GitHub Releases APK download URL (placeholder/configurable constant in a src/config/links.ts file so release URLs are easy to update in one place) and noting it unlocks full Wake-on-LAN over Wi-Fi.

Smart Routing: If / is opened with pairing query parameters (?id=...&token=...) OR if Capacitor.isNativePlatform() is true, automatically redirect straight to /app (preserving query parameters) so mobile app users and QR-code scans land directly on the remote control interface.

Remote Control Dashboard (/app in src/):

Store paired PCs in localStorage under paired_pcs (id, name, token, ip, port, mac) with no backend database.

Auto-pair when opened with URL query params (?id=...&token=...&ip=...&port=...&mac=...&name=...), save to localStorage, and clean the URL.

Include a QR code scanner modal (html5-qrcode) and manual pairing form, plus a subtle link back to the landing/download page (/).

Poll GET http://{ip}:{port}/ping every 3 seconds to show online/offline status.

Provide Shut Down, Restart, Sleep, and Lock buttons (with confirmation for Shut Down/Restart) that send POST http://{ip}:{port}/power?action={action} with Authorization: Bearer {token}.

Provide a Wake PC (Wake-on-LAN) button that uses Capacitor's UDP plugin when Capacitor.isNativePlatform() is true, and explains the Android app requirement when viewed in a mobile browser.

Include viewport-fit=cover and env(safe-area-inset-*) padding for Android edge-to-edge compliance.

Capacitor Config (capacitor.config.ts):

Configure Capacitor with webDir: 'dist', server: { androidScheme: 'http', cleartext: true }, and plugins: { CapacitorHttp: { enabled: true } }.

Windows Background Service (pc-agent/):

Create pc-agent/go.mod, pc-agent/main.go (a CGO-free Go Windows Service with zero UI/tray icon that listens on port 8765, stores config in C:\ProgramData\SilentPowerAgent\config.json, supports --install, --uninstall, and --pair, and uses WTSQueryUserToken + CreateProcessAsUser to lock the active desktop session), and pc-agent/setup.iss (Inno Setup script that opens firewall port 8765, enables Wake-on-Magic-Packet, installs the service, and opens the pairing QR code).

GitHub Actions (.github/workflows/build-windows-agent.yml):

Add a workflow running on windows-latest that compiles SilentPowerAgent.exe (-ldflags="-s -w -H=windowsgui"), builds SilentPowerSetup.exe with Inno Setup, and uploads it as a build artifact and GitHub Release asset on version tags (v*).

Quick Tip for Cloudflare Pages Routing
Because this uses client-side routing (/ and /app), make sure Lovable includes a public/_redirects file containing:

Plaintext
/* /index.html 200

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/49c23029-c183-4edc-a605-8851d1ab28e4).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
