# SilentPower Remote

Turn your Windows or Linux PC off, restart it, put it to sleep or lock it — from your phone.

SilentPower is a tiny Windows or Linux systemd service plus a mobile-friendly web remote. Install it once, scan a QR code, and your phone becomes a power button for your PC. No tray icon, no accounts, no subscriptions.

**Website & web remote:** https://silentpower.kumalabs.cc

## Features

- **Invisible background service** — runs on Windows or Linux with no tray icon; a small offline settings app is available when you need it.
- **Desktop settings app** — QR pairing, confirmed reset, PC relay on/off, service status, local address, updates and Donate on Windows and Linux.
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
| Linux (x86-64, systemd)       | `SilentPowerLinux-amd64.tar.gz` — [download from the website](https://silentpower.kumalabs.cc/#download) |
| Android                       | [SilentPowerRemote.apk](https://github.com/kllakm/silent-power-remote/releases/latest/download/SilentPowerRemote.apk) |

If Windows SmartScreen appears, click **More info → Run anyway**.

## Quick start

1. Run `SilentPowerSetup.exe` on your PC.
2. Scan the QR code that opens with your phone.
3. Use Shut Down, Restart, Sleep or Lock from the remote.

Need to pair another phone? Open **SilentPower** from the Start menu and choose **Show pairing QR**.

Lost a phone or want to start fresh? Choose **Reset pairing** in the same app. It asks for confirmation, unpairs every phone and browser at once, and shows a new QR code to scan. The app also shows service status, local IP/port, a PC-side relay on/off switch, and links to updates and Donate.

### Linux quick start

Download and extract `SilentPowerLinux-amd64.tar.gz`, open a terminal in the extracted folder, and run `sudo ./install.sh`. Scan the terminal QR code. Supported target: Intel/AMD 64-bit Ubuntu, Debian, Fedora and Linux Mint with systemd (not ARM). The archive includes installation/removal scripts, the service unit and detailed instructions; see [Linux instructions](pc-agent/linux/README.md).

Linux power actions use systemd; Lock uses logind's lock-sessions signal and requires a supporting desktop such as GNOME/KDE. Wake and suspend depend on hardware/firmware support. The installer automatically scopes active UFW/firewalld access to connected local subnets, with `--no-firewall` as an administrator opt-out. No internet port forwarding is made; the outbound relay works without opening an incoming port.

Pair again with `sudo /usr/local/lib/silentpower/SilentPowerAgent --pair`; revoke every pairing with `--reset-pairing`. Re-running the installer updates the service without changing pairings. `sudo ./uninstall.sh` removes the service but retains root-only configuration in `/var/lib/silentpower/config.json`.

## How it works

### Android tiles and widgets

Open **Settings → Quick Settings**, choose one of the four slots, select a paired PC and an action, then **Save & add tile**. Android 13+ shows its standard add-tile prompt; on older Android versions, add the configured SilentPower tile from the panel's **Edit** screen. You can change or clear assignments later; Android controls tile placement and removal.

For widgets, choose **Settings → Home-screen widgets → Single action / All controls**, select the PC (and action for a single widget), then approve Android's placement prompt. You can also add them through your launcher's **Widgets → SilentPower** menu. Tap the PC name on a widget to change its assignment. The wider widget needs enough horizontal space for all five controls.

Shortcuts use a small native confirmation/status window rather than loading the full remote. Shut Down and Restart follow **Confirm shut down & restart** in Settings; cancelling sends nothing. Wake still requires the PC's local network and PC-side Wake-on-LAN support. A sent wake signal is not confirmation that the PC woke.

Pairings remain on your device. The Android app keeps an AES-GCM, Android Keystore-encrypted private snapshot for shortcuts, with backup disabled; no tokens appear in tile/widget labels or intents. Open the updated APK once to sync existing pairings. Removing a PC in the app invalidates its shortcuts.

Android native controls need a real-device check after installing a new APK, particularly launcher widget placement and manufacturer-specific Quick Settings behaviour.

### Connection path

**Android app → Settings → Connection → Relay fallback** is on by default. Turn it off to prevent this phone's remote, Quick Settings tiles and widgets from checking status or sending commands through the relay. If the PC cannot be reached directly, it appears offline and commands report a local-network connection error. Wake-on-LAN remains local-only either way. This phone-side preference does not disconnect the PC's outbound relay connection. The switch is offered in the Android app only: a browser page loaded over HTTPS cannot reach a PC's plain-HTTP address, so the web remote always relies on the relay and ignores a stored local-only preference.

To disable relay access for the PC itself, open the **SilentPower** desktop app and turn off **Relay remote access**. The service restarts with its outbound relay connection disabled; local control remains available. Turn it back on in the same app to restore remote access.

```text
 Phone (web remote / Android app)
        │  1. Try the PC directly on the local network (port 8765)
        │  2. Otherwise go through the relay, if enabled
        ▼
 Cloudflare Worker relay  ◄── outbound WebSocket ──  Windows service
```

Every power command carries HMAC-SHA256 proof from a fresh per-PC command key, a short validity window and a unique nonce. The same envelope is reused for LAN-to-relay fallback, and the agent durably rejects duplicate nonces. The relay holds only the routing token, never the command key. Local sources are limited to 12 commands per minute and relay rooms to 30; oversized requests and WebSocket messages are rejected.

### Signed-command security update

Deploy the updated relay first, preserving its Durable Object binding and storage. Then update each PC by running the new Windows installer or Linux `sudo ./install.sh` **over the current installation—do not uninstall or reset pairing**. The existing PC ID, saved pairing, settings, Quick Settings tiles and widgets remain in place.

The updated agent generates a fresh command key that the relay has never possessed. After installing the new APK or opening the updated web remote, follow its **Security update needed** prompt and scan the PC's new QR once. This updates the existing pairing in place; it does not create a duplicate PC or change tile/widget assignments. Old apps cannot send power commands to the updated agent. Wake-on-LAN is unaffected.

### Relay registration security

New installations and **Reset Pairing** generate a PC ID derived from the secret relay token. The relay verifies that fingerprint before registering a new PC, so knowing only its ID cannot claim its connection. Already-registered PCs keep their existing IDs and tokens when upgrading; the one-time QR security upgrade adds the independent command key without replacing them.

Deploy the updated relay **before** distributing the updated Windows installer. Old installers cannot register an unclaimed room on the hardened relay: install the updated agent and use **Reset Pairing**, then scan the new QR code. An existing registered room continues working without a reset. Keep the relay's existing Durable Object storage and binding when deploying.

First-registration binding protects the relay room, while signed commands prevent the relay from manufacturing power actions. A stolen QR still authorises commands, so keep QR codes and pairing links private and use Reset Pairing if one leaks.

## Repository layout

| Path                  | What it is                                                              |
| --------------------- | ----------------------------------------------------------------------- |
| `src/`                | Landing page and web remote (TanStack Start, React, Tailwind)           |
| `pc-agent/`           | Shared Go protocol, Windows service/installer, Linux systemd adapter and scripts |
| `electron/`           | Offline Windows/Linux settings app and privileged-action launcher |
| `android/`            | Native Android shell, launcher icons and dark launch screens            |
| `resources/`          | Master SilentPower icon artwork                                         |
| `cloudflare-relay/`   | Cloudflare Worker + Durable Object relay                                |
| `.github/workflows/`  | Builds Windows installer, Linux archive/checksum and Android APK for releases |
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

Release a new Windows installer, Linux archive and Android APK together: publish a release in GitHub's Releases page with a `v*` tag (for example `v1.0.1`). All three workflows then build that release's exact tag and attach their files to it — one run per platform.

Publishing the website is separate and does not trigger GitHub builds. A release points at a specific commit: use a new tag on the latest code to release changes. Pushes to `main` upload Actions artifacts only; manual runs against a `v*` tag attach release assets.

Linux assets are `SilentPowerLinux-amd64.tar.gz` and `SilentPowerLinux-amd64.sha256`; verify with `sha256sum -c SilentPowerLinux-amd64.sha256`. No Go runtime or C library dependency is required. Linux and Windows share signed LAN/relay authentication and QR pairing. QR codes include the OS and command key; pre-Linux pairings retain their Windows icon until their next QR scan.

On Android, allow installation from your browser when prompted, then open `SilentPowerRemote.apk`.

## Support the project

SilentPower is free. If it's useful to you, consider buying me a coffee:

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/enufstyle)

## License

All rights reserved unless a license file is added.
