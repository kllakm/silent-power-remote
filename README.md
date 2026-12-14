<div align="center">
  <img src="resources/icon.png" alt="SilentPower logo" width="96" height="96">
  <h1>SilentPower</h1>
  <p><strong>Your PC's power button. Wherever you are.</strong></p>
  <p>Shut down, restart, sleep or lock your Windows or Linux PC from your phone.<br>Wake it on your local network with the Android app. Install once. Scan once. You're paired.</p>
  <p>
    <a href="https://silentpower.kumalabs.cc">Website</a> ·
    <a href="https://silentpower.kumalabs.cc/app">Web remote</a> ·
    <a href="https://github.com/kllakm/silent-power-remote/releases/latest">Downloads</a> ·
    <a href="#quick-start">Quick start</a> ·
    <a href="#security--privacy">Security</a>
  </p>
  <p>
    <a href="https://github.com/kllakm/silent-power-remote/releases/latest"><img src="https://img.shields.io/github/v/release/kllakm/silent-power-remote?style=flat-square&amp;label=release&amp;color=2563eb" alt="Latest GitHub release"></a>
    <a href="https://github.com/kllakm/silent-power-remote/releases"><img src="https://img.shields.io/github/downloads/kllakm/silent-power-remote/total?style=flat-square&amp;color=2563eb" alt="Total release downloads"></a>
    <a href="https://github.com/kllakm/silent-power-remote/stargazers"><img src="https://img.shields.io/github/stars/kllakm/silent-power-remote?style=flat-square&amp;color=2563eb" alt="GitHub stars"></a>
  </p>
  <p>
    <a href="https://github.com/kllakm/silent-power-remote/actions/workflows/build-windows-agent.yml"><img src="https://github.com/kllakm/silent-power-remote/actions/workflows/build-windows-agent.yml/badge.svg?branch=main" alt="Windows build status"></a>
    <a href="https://github.com/kllakm/silent-power-remote/actions/workflows/build-linux-agent.yml"><img src="https://github.com/kllakm/silent-power-remote/actions/workflows/build-linux-agent.yml/badge.svg?branch=main" alt="Linux build status"></a>
    <a href="https://github.com/kllakm/silent-power-remote/actions/workflows/build-android.yml"><img src="https://github.com/kllakm/silent-power-remote/actions/workflows/build-android.yml/badge.svg?branch=main" alt="Android build status"></a>
  </p>
  <p><sub>By <a href="https://kumalabs.cc">Kumalabs</a> · No accounts · No subscriptions · Pairings stay on your device</sub></p>
</div>

---

## A remote that stays out of your way

<table>
  <tr>
    <td align="center" width="50%"><strong>All your PCs, one remote</strong><br><sub>Windows and Linux, with connection status at a glance.</sub></td>
    <td align="center" width="50%"><strong>The controls you actually need</strong><br><sub>Shut down, restart, sleep, lock and local Wake-on-LAN.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/remote-pcs.png" alt="SilentPower PC list in dark mode, showing sample Windows and Linux computers" width="280"></td>
    <td align="center"><img src="docs/screenshots/remote-controls.png" alt="SilentPower Android interface with power controls and local-network status for a sample PC" width="280"></td>
  </tr>
</table>

### A proper desktop companion

Manage pairing, check the service and choose whether your PC accepts relay access from one quiet, dark settings window. New releases appear in an automatic startup update notice, with a download only when you choose it.

<p align="center">
  <img src="docs/screenshots/desktop-settings.png" alt="SilentPower desktop settings showing service status, relay access, reset pairing and QR pairing controls" width="900">
</p>

<sub>Actual interface captures with fictional PC names, addresses and simulated connection states. Phone screens use a simulated Android bridge; the desktop image captures the shared renderer, not native Windows window controls. No real pairing credentials are shown.</sub>

## What you get

| | |
| --- | --- |
| **Scan to pair** | No typing IP addresses, finding MAC addresses or setting up accounts. Pair more than one PC or phone. |
| **Local first on Android** | Try the PC directly, find a changed address with signed local discovery, then retry locally. The relay is used only after those local paths fail. The HTTPS web remote uses the relay. |
| **Control away from home** | An outbound PC connection to a lightweight Cloudflare relay, with no router port forwarding. |
| **Your connection, your choice** | Disable relay fallback on Android, or disable relay access for the PC in its desktop settings. |
| **Wake-on-LAN** | Wake a supported PC from Android on the PC's local network. Hardware/firmware support is required. |
| **Android shortcuts** | Four configurable Quick Settings slots, single-action widgets and an all-controls widget. |
| **Make it yours** | Dark, Light or System appearance, configurable swipe actions and optional confirmations for shut down/restart. |
| **Quiet background service** | Windows service or Linux systemd agent. No persistent tray UI; open desktop settings only when needed. |
| **Signed commands** | HMAC-SHA256 authentication, short-lived commands and durable replay protection. |

## Download

| Platform | Latest release file | Requirements |
| --- | --- | --- |
| **Windows** | [Download installer](https://github.com/kllakm/silent-power-remote/releases/latest/download/SilentPowerSetup.exe) | 64-bit Windows; includes the agent and desktop settings |
| **Linux** | [Download archive](https://github.com/kllakm/silent-power-remote/releases/latest/download/SilentPowerLinux-amd64.tar.gz) | Intel/AMD 64-bit, systemd: Ubuntu, Debian, Fedora or Linux Mint |
| **Android** | [Download APK](https://github.com/kllakm/silent-power-remote/releases/latest/download/SilentPowerRemote.apk) | Allow installation from your browser when prompted |
| **Web** | [Open the web remote](https://silentpower.kumalabs.cc/app) | Modern browser; power commands through the relay, no browser Wake-on-LAN |

[All releases and checksums →](https://github.com/kllakm/silent-power-remote/releases)

> **Windows signing:** company details identify Kumalabs, but the downloads are not certificate-signed. Windows may show “Unknown publisher” or SmartScreen. Only proceed with a download from this repository's official releases; if SmartScreen offers it, choose **More info → Run anyway**.

## Quick start

### Windows + Android

1. Install **SilentPowerSetup.exe** on your PC. The installer sets up the service and local-subnet firewall access.
2. Install and open **SilentPowerRemote.apk** on your phone.
3. Open **SilentPower** on your PC and choose **Show pairing QR**. Scan it from inside the phone app.
4. Select your PC and choose a power action. Wake requires the same local network and PC-side Wake-on-LAN support.

To pair a browser instead, open the private pairing link from desktop settings. It sets up the **web remote**, not the Android app. Treat that link like the QR code: anyone who has it can pair.

### Linux

Extract the Linux archive, open a terminal in the extracted folder, then run:

```sh
sudo ./install.sh
```

Use the pairing QR shown during installation, or open the installed **SilentPower** settings app. The installer configures active UFW/firewalld access for connected local subnets; administrators can opt out with `--no-firewall`.

Linux Lock uses logind's lock-sessions signal and needs a supporting desktop such as GNOME/KDE. Suspend and Wake-on-LAN depend on your PC's hardware and firmware. ARM builds are not provided.

[Full Linux installation and removal instructions →](pc-agent/linux/README.md)

### Updating without losing your pairings

Install the new Windows installer or rerun Linux's `sudo ./install.sh` **over the existing installation**. Do not uninstall or reset pairing just to update. Update the Android APK as well.

The desktop settings app checks for a newer stable release when it opens. A banner appears only once the matching platform download is available; it opens the file in your browser and never installs automatically. Offline checks do not interrupt local controls.

If upgrading from the old unsigned-command protocol, update the PC first, then the Android app/web remote, and scan the new QR once when asked. The independent signing key upgrades the existing pairing in place, preserving settings, tile and widget assignments. Old apps cannot send power commands to the updated agent.

## Android shortcuts

**Quick Settings:** open **Settings → Quick Settings**, choose a slot, PC and action, then **Save & add tile**. Android 13+ offers an add-tile prompt; on older versions, use the panel's **Edit** screen. Tile headings show the action, with the PC name underneath where supported by the phone.

**Widgets:** open **Settings → Home-screen widgets**, choose **Single action** or **All controls**, select the PC and approve placement. You can also add widgets through your launcher's **Widgets → SilentPower** menu. Tap a widget's PC name to change its assignment.

Shortcuts use a small native confirmation/status window instead of opening the full remote. Shut Down and Restart respect **Confirm shut down & restart**. Wake stays local-only; sending a wake packet does not prove the PC woke. Appearance and placement vary by phone and launcher.

## Security & privacy

Security is designed to stay behind the scenes, not add setup steps.

- **Authenticated actions.** Each power command carries HMAC-SHA256 proof from a fresh per-PC signing key, a 60-second timestamp window and a unique nonce. The agent durably rejects replayed commands.
- **The relay cannot sign commands.** It routes requests using a pairing token, but never receives the independent signing key. That key is shared with paired devices through the private QR/link.
- **Automatic local-subnet firewall rules.** Windows limits TCP commands and signed UDP discovery to local subnets on Private/Domain networks. Linux manages supported active firewalls. Never forward port **8765** from the internet.
- **Flood safeguards.** Command rate limits, request-size limits and WebSocket limits reduce abuse without changing normal use.
- **Device-local pairings.** No account or cloud database. Android keeps an AES-GCM, Keystore-encrypted, backup-disabled private snapshot for native tiles/widgets. Removing a PC invalidates its shortcuts.
- **Revoke access in one place.** **Reset pairing** rotates the credentials and removes access from every paired phone and browser. Use it if a QR/link leaks or a device is lost.

This is not a promise of zero risk. LAN traffic uses plain HTTP, and a compromised paired device or stolen QR/link can authorise commands. Use trusted networks and keep your pairing details private.

<details>
<summary><strong>Connection paths and relay registration</strong></summary>

```text
Android remote ── saved LAN address ──────────────► PC agent :8765
       │
       ├── signed UDP discovery + LAN retry ───────► PC agent :8765/udp
       │
       └── relay fallback, when allowed ──► Relay ◄──┘ outbound WebSocket
                                              ▲
HTTPS web remote ── relay only ─────────────────┘

Android Wake-on-LAN ── local UDP broadcast ──────► PC network adapter
```

Android's **Settings → Connection → Relay fallback** controls this phone's use of the relay, including tiles and widgets. It does not disconnect the agent. The PC desktop app's **Relay remote access** switch disables the agent's outbound relay connection. The HTTPS browser remote cannot reach a PC's plain-HTTP address and never offers the local-only switch.

When the saved address fails, Android broadcasts only the public PC ID and a random nonce over local UDP. The PC replies with its current address, signed with the pairing key and bound to that nonce. The phone verifies the signature, saves the address and retries locally. No pairing token or signing key is broadcast. Local discovery works with relay fallback turned off, provided the PC has the updated app and the network permits local broadcasts.

The same signed command envelope is reused for local retry and LAN-to-relay fallback, so a repeated delivery cannot execute the action twice. A local success means the PC accepted the request; a relay success means the request was forwarded, without claiming PC acceptance or completion. Transport and server errors are treated as uncertain because delivery may already have happened.

Relay online status requires a recent PC heartbeat. Abandoned connections expire after 70 seconds of silence, so a powered-off PC is not left looking online indefinitely.

New installations and pairing resets derive the relay ID from the secret token; the relay verifies the binding before first registration. Existing registered identities remain compatible.

When deploying relay security changes, preserve the Durable Object binding and storage and deploy the updated relay before distributing new agents. First-registration protection and signed-command authentication serve different purposes; neither makes a leaked pairing QR safe.

</details>

## Development

<details>
<summary><strong>Repository layout</strong></summary>

| Path | Purpose |
| --- | --- |
| `src/` | Landing page and web remote: TanStack Start, React, Tailwind |
| `pc-agent/` | Shared Go protocol, Windows service/installer and Linux systemd adapter |
| `electron/` | Offline Windows/Linux settings app and privileged-action launcher |
| `android/` | Capacitor Android shell, native Quick Settings tiles and widgets |
| `cloudflare-relay/` | Cloudflare Worker + Durable Object relay |
| `resources/` | Master SilentPower icon artwork |
| `docs/screenshots/` | README interface captures using fictional data |
| `.github/workflows/` | Windows installer, Linux archive/checksum and Android APK builds |
| `src/config/links.ts` | Canonical download/release link configuration |

</details>

<details>
<summary><strong>Run, test and deploy</strong></summary>

Use Node.js 24+ for Android tooling. Local Android builds also need JDK 21 and the Android SDK.

```sh
git clone https://github.com/kllakm/silent-power-remote.git
cd silent-power-remote
npm install
npm run dev
npm test -- --maxWorkers=2
```

Website:

```sh
npm run build
npx wrangler deploy
```

Relay (a separate project):

```sh
cd cloudflare-relay
npm install
npx wrangler deploy
```

Android:

```sh
ANDROID_BUILD=true npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Direct APK builds use the repository's fixed debug signature; these are not Google Play distribution builds.

The CGO-free PC agent is a separate Go module. Run `go test ./...` inside `pc-agent/`. Linux and Windows share the signed protocol; platform-specific adapters handle system actions.

</details>

<details>
<summary><strong>Releases and build artifacts</strong></summary>

Publish a GitHub release with a tag such as **`v1.1.4`** (no dot after the `v`). Each platform workflow checks out that exact release tag and attaches its files. Release publishing, manual dispatch and main-branch checks are supported; tag pushes alone do not start duplicate builds.

Main-branch check builds upload test files to **Actions → workflow run → Artifacts**. Website publishing is separate and does not release desktop or Android files. Make sure the release tag points at the intended commit.

The Linux archive includes installation/removal scripts, the systemd unit and desktop settings. Verify the downloaded archive with its release checksum:

```sh
sha256sum -c SilentPowerLinux-amd64.sha256
```

QR codes include the PC's OS and independent command key. Older pairings keep their Windows icon until rescanned. Linux uninstallation retains root-only configuration in `/var/lib/silentpower/config.json`; see the Linux guide for details.

</details>

## Support SilentPower

SilentPower is free to use. If it makes your day easier, you can support its development.

[![Buy me a coffee](https://img.shields.io/badge/Buy_me_a_coffee-2563eb?style=for-the-badge&logo=buymeacoffee&logoColor=white)](https://www.buymeacoffee.com/enufstyle)

Found a problem? [Open an issue](https://github.com/kllakm/silent-power-remote/issues) with your platform, version and steps to reproduce. **Never include pairing QR codes, private pairing links, tokens or signing keys.**

## License

All rights reserved unless a license file is added. Publicly available source does not by itself grant permission to reuse or redistribute it.

---

<div align="center"><sub>SilentPower by Kumalabs · Small interface. Useful controls. No account required.</sub></div>
