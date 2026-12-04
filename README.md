# SilentPower Remote

Turn your Windows PC off, restart it, put it to sleep or lock it — from your phone.

SilentPower is a tiny Windows service plus a mobile-friendly web remote. Install it once, scan a QR code, and your phone becomes a power button for your PC. No tray icon, no accounts, no subscriptions.

**Website & web remote:** https://silentpower.kumalabs.cc

## Features

- **Invisible on your PC** — runs as a native Windows service with no tray icon or window.
- **QR pairing** — scan once; no IP addresses, firewall rules or MAC hunting.
- **Wi-Fi first** — commands go straight to your PC over your home network.
- **Works away from home** — falls back to a lightweight Cloudflare relay when your phone isn't on the same network.
- **Optional relay fallback** — turn it off in the Android app's Settings for local-network-only control, including tiles and widgets.
- **No accounts** — paired PCs are stored only on your phone.
- **Wake-on-LAN** — power your PC on from the Android app.
- **Dark, Light or System appearance** — Dark by default; System follows your phone or browser's theme.
- **Android Quick Settings** — four independently configurable PC/action tiles with matching icons.
- **Android home-screen widgets** — single-action widgets or a wider widget with Wake, Sleep, Shut Down, Restart and Lock.
- **Android page transitions** — subtle forward/back movement, respecting reduced-motion settings.

## Download

| Platform                      | File                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Windows (service + installer) | [SilentPowerSetup.exe](https://github.com/kllakm/silent-power-remote/releases/latest/download/SilentPowerSetup.exe)   |
| Android                       | [SilentPowerRemote.apk](https://github.com/kllakm/silent-power-remote/releases/latest/download/SilentPowerRemote.apk) |

If Windows SmartScreen appears, click **More info → Run anyway**.

## Quick start

1. Run `SilentPowerSetup.exe` on your PC.
2. Scan the QR code that opens with your phone.
3. Use Shut Down, Restart, Sleep or Lock from the remote.

Need to pair another phone? Open **SilentPower - Pair a Phone** from the Start menu.

Lost a phone or want to start fresh? Open **SilentPower - Reset Pairing**. It unpairs every phone and browser at once and shows a new QR code to scan.

## How it works

### Android tiles and widgets

Open **Settings → Quick Settings**, choose one of the four slots, select a paired PC and an action, then **Save & add tile**. Android 13+ shows its standard add-tile prompt; on older Android versions, add the configured SilentPower tile from the panel's **Edit** screen. You can change or clear assignments later; Android controls tile placement and removal.

For widgets, choose **Settings → Home-screen widgets → Single action / All controls**, select the PC (and action for a single widget), then approve Android's placement prompt. You can also add them through your launcher's **Widgets → SilentPower** menu. Tap the PC name on a widget to change its assignment. The wider widget needs enough horizontal space for all five controls.

Shortcuts use a small native confirmation/status window rather than loading the full remote. Shut Down and Restart follow **Confirm shut down & restart** in Settings; cancelling sends nothing. Wake still requires the PC's local network and PC-side Wake-on-LAN support. A sent wake signal is not confirmation that the PC woke.

Pairings remain on your device. The Android app keeps an AES-GCM, Android Keystore-encrypted private snapshot for shortcuts, with backup disabled; no tokens appear in tile/widget labels or intents. Open the updated APK once to sync existing pairings. Removing a PC in the app invalidates its shortcuts.

Android native controls need a real-device check after installing a new APK, particularly launcher widget placement and manufacturer-specific Quick Settings behaviour.

### Connection path

**Android app → Settings → Connection → Relay fallback** is on by default. Turn it off to prevent the remote, Quick Settings tiles and widgets from checking status or sending commands through the relay. If the PC cannot be reached directly, it appears offline and commands report a local-network connection error. Wake-on-LAN remains local-only either way. The preference stays on this device; it does not disconnect the Windows service's outbound relay connection. The switch is offered in the Android app only: a browser page loaded over HTTPS cannot reach a PC's plain-HTTP address, so the web remote always relies on the relay and ignores a stored local-only preference.

```text
 Phone (web remote / Android app)
        │  1. Try the PC directly on the local network (port 8765)
        │  2. Otherwise go through the relay, if enabled
        ▼
 Cloudflare Worker relay  ◄── outbound WebSocket ──  Windows service
```

Every command carries a per-PC secret token shared only through the QR code.

### Relay registration security

New installations and **Reset Pairing** generate a PC ID derived from the secret pairing token. The relay verifies that fingerprint before registering a new PC, so knowing only its ID cannot claim its connection. Already-registered PCs keep their existing IDs and tokens when upgrading; saved phone/browser pairings remain valid.

Deploy the updated relay **before** distributing the updated Windows installer. Old installers cannot register an unclaimed room on the hardened relay: install the updated agent and use **Reset Pairing**, then scan the new QR code. An existing registered room continues working without a reset. Keep the relay's existing Durable Object storage and binding when deploying.

This protects first registration, not a stolen pairing token or a compromised relay. Keep QR codes and pairing links private.

## Repository layout

| Path                  | What it is                                                              |
| --------------------- | ----------------------------------------------------------------------- |
| `src/`                | Landing page and web remote (TanStack Start, React, Tailwind)           |
| `pc-agent/`           | Windows service in Go, power icon and Inno Setup installer script       |
| `android/`            | Native Android shell, launcher icons and dark launch screens            |
| `resources/`          | Master SilentPower icon artwork                                         |
| `cloudflare-relay/`   | Cloudflare Worker + Durable Object relay                                |
| `.github/workflows/`  | Builds and publishes the Windows installer and Android APK on `v*` tags |
| `capacitor.config.ts` | Android app wrapper config                                              |

## Development

Requires Node.js 24+ for the Android tooling.

```sh
git clone https://github.com/kllakm/silent-power-remote.git
cd silent-power-remote
npm install
npm run dev
```

Build and deploy the website to Cloudflare Workers:

```sh
npm run build
npx wrangler deploy
```

Deploy the relay:

```sh
cd cloudflare-relay
npm install
npx wrangler deploy
```

Build the Android APK locally (requires JDK 21 and the Android SDK):

```sh
ANDROID_BUILD=true npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. These builds use Android's debug signature and are intended for direct testing, not Google Play distribution.

Release a new Windows installer and Android APK together:

```sh
git tag v1.0.1
git push origin v1.0.1
```

Both files are attached to the GitHub release automatically. On Android, allow installation from your browser when prompted, then open `SilentPowerRemote.apk`.

## Support the project

SilentPower is free. If it's useful to you, consider buying me a coffee:

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/enufstyle)

## License

All rights reserved unless a license file is added.
