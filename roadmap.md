# Roadmap

## Current
- [x] Polish tour entrance and directional step transitions, respect reduced motion and direct PC installation to the main website
- [x] Check tour navigation, website instructions and animations in simulated Android at phone and desktop sizes; all 185 tests pass
- [x] Add the approved four-screen Android first-launch tour with PC-side installation instructions, Skip, Back and pairing entry
- [x] Add Replay tour in Settings and check first-launch persistence, navigation and small-screen layouts; 185 tests and simulated Android browser checks pass
- [x] Remove browser remote access and landing-page references, keeping Android controls and relay fallback
- [x] Verify browser redirects, simulated Android access and landing downloads; 175 tests pass
- [x] Replace plus icons on Android shortcut fold-outs with state-aware chevrons; settings tests and browser checks pass
- [x] Scroll expanded Technical information into view above the bottom navigation; phone-sized browser checks pass with smooth and reduced-motion scrolling
- [x] Replace the Technical information navigation arrow with a down/up fold-out chevron
- [x] Choose the desktop settings layout: keep settings left and pairing right, no sidebar
- [ ] Apply the approved desktop visual refresh in the two-column layout; requires the user's go-ahead
- [x] Apply the approved remote refresh: PC list, controls, grouped settings, bottom navigation and swipe previews
- [x] Check saved choices, confirmations, navigation and dark/light layouts; keep the landing demo aligned (167 tests and phone/desktop browser checks pass)
- [x] Fix Android unit-test JSON exceptions and provide real JSON operations for local JVM tests; testDebugUnitTest and assembleDebug pass with Java 21 and Android 36 (temporary web shell for native assembly verification)
- [x] Add signed local broadcast discovery and retry on Android before any relay fallback, including native controls
- [x] Open only local-subnet UDP discovery access in the Windows/Linux installers
- [x] Remove Wake sending/waiting popups while retaining inline progress and final outcomes
- [x] Run all 159 app tests, Go tests/vet, Windows test compilation and 21 native JVM tests; real Wi-Fi/IP-change verification remains with the user's hardware
- [ ] Verify a real IP change and UDP broadcast between the updated PC app and Android phone; requires the user's hardware and next release

- [x] Diagnose the GitHub Android APK build failure as dependency resolution before compilation; verified the same dependencies resolve locally and no build configuration changed
- [ ] Re-run failed GitHub Android job 49299161605 and confirm the APK artifact; requires the user to retry the GitHub run
- [x] Expire stale relay connections using recent PC heartbeats and cover the timeout with relay tests
- [x] Distinguish uncertain power-command outcomes from definite rejection in app, shortcuts and event history
- [x] Verify relay tests, all app tests and phone-sized browser flows for offline status, relay errors and forwarding
- [ ] Deploy the updated Cloudflare relay and verify the next APK on a paired phone, requires the user's deployment and hardware
- [x] Confirm local status and commands return without touching the relay when LAN responds; CLOUD means the local attempt failed
- [ ] Scan the current PC pairing QR after its IP change and rerun local Test connection; requires the user's PC and phone
- [x] Assess automatic PC address refresh across web, Android and native controls after the user's DHCP concern
- [x] Add signed automatic local-address refresh via the relay for web, Android and native controls
- [ ] Confirm the relay auto-deployed from GitHub, install v1.1.7 PC app and APK, then verify an IP change on real hardware; requires the user

- [x] Add bounded, cancellable in-app Wake feedback shared by PC controls and swipes
- [x] Add read-only Test connection results with truthful pairing and hardware limits
- [x] Verify diagnostics and Wake states with tests and the running remote
- [ ] Verify real PC Wake progress on Android hardware, requires the next APK installed on a paired phone

- [x] Refresh the GitHub README with logo, live badges, safe interface screenshots and current setup/security guidance

- [x] Use Kumalabs in desktop/installer company metadata and verify Windows packaging and agent resources
- [x] Check desktop updates on launch and verify newer/current/offline behaviour and download action
- [x] Prepare v1.1.4 tag, title and notes

- [x] Keep desktop status and pairing reads working when the signed-in user can read but not write the service config

- [x] Show Windows QR pairing and service status without UAC; reserve elevation for reset and relay changes
- [x] Preserve actionable PowerShell failure details and correct elevated-helper argument construction
- [ ] Run the elevated-helper recording-agent regression on GitHub's Windows runner — requires the next Windows build
- [x] Supply required Windows packaging author metadata and verify versioned Windows packaging

- [x] Fix the packaged Windows helper and verify desktop controls in a landscape layout
- [x] Verify Linux's direct agent path with a safe agent double and prepare the 1.1.1 hotfix version
- [ ] Verify Windows elevation and service actions on the user's PC — requires the corrected installer

- [x] Repair the platform-dependent replay-persistence test blocking PC builds and verify both platform targets
- [x] Fix Linux firewall-state directory creation and verify tests without administrator privileges

- [x] Landing page, /app remote, Capacitor config, Go agent, Inno Setup, workflow
- [x] Cloudflare relay (cloudflare-relay/) + LAN→Cloud failover in web app and Go agent
- [x] Landing redesign with live demo + honest LAN-first/relay copy
- [x] Android project, power-icon assets, APK release workflow and download documentation
- [x] Windows agent executable, installer, Apps & Programs entry and pairing shortcut power icon
- [x] Center Android/Windows icons and give pairing/reset distinct shortcut icons
- [x] Repair Android Wake PC socket creation and broadcast sequence
- [x] Honour the explicit IPv4 bind address in the Android UDP plugin to prevent unsupported-address wake failures
- [x] Replace Android download footer with a centered donation button opening the browser
- [x] Harden first relay registration with token-derived IDs, retain existing registrations, and verify agent/relay compatibility
- [x] App-style remote: title bar, filters, PC detail page, swipe quick actions, settings; landing demo matches

- [x] Mobile accessibility: spacious PC menus, larger tap targets, accessible swipe selectors and scrollable dialogs
- [x] Android header power icon and system Back navigation to the PC list
- [x] Android Back gesture exits from the main PC list, including after returning from Settings or PC controls
- [x] Android page transitions and Dark / Light / System themes
- [x] Configurable Android Quick Settings tiles with action icons
- [x] Single-action and all-controls Android widgets with device selection
- [x] Validate browser/native-preview settings, compile native Android package, test safeguards and document setup
- [x] Add optional relay fallback setting across remote status/actions and native tiles/widgets without changing release numbering
- [x] Showcase Android widgets, Quick Settings tiles and appearance options on the landing page with theme-switchable phone mock-ups
- [ ] Phone verification of Quick Settings, widget placement and actual PC commands — needs the new release APK installed on a real Android device

- [x] Shared Go agent and Linux x86-64 systemd service, installer and pairing
- [x] Linux download, OS-aware pairing and remote icons
- [x] Automatic Linux/Windows/Android release assets and documentation
- [x] Verify Linux service packaging, agent APIs, Windows cross-build and remote flows with safe power-command stubs
- [ ] Real Linux install, desktop lock, suspend and Wake-on-LAN verification — needs a systemd desktop PC and phone
- [ ] First GitHub release build — needs a new v* release tag on the updated code
- [x] Narrow Windows firewall access to the local subnet automatically during install/update
- [x] Configure active Linux firewalls automatically, with an installer opt-out and clean uninstall
- [x] Require signed, replay-protected commands across Windows, Linux, the relay, web remote and Android native controls while preserving existing pairings
- [x] Prompt updated Android/web users to reinstall over an older PC agent, then scan one upgrade QR; never uninstall or reset pairing
- [x] Add bounded per-source command rate limits and oversized-request/connection safeguards without affecting normal taps
- [x] Verify strict signed-command migration, replay rejection, rate limits, firewall scripts and all platform builds
- [x] Include a lightweight shared Windows/Linux Electron settings app in this release: QR pairing, confirmed reset, relay on/off, service status and Donate; remove old pairing/reset shortcuts
- [x] Add useful desktop extras: local IP/port and Check for updates
- [x] Package and test the settings app in both Windows and Linux release workflows
- [x] Landing page security section: signed commands, relay-blind signing, automatic firewall and rate limits

- [x] Add per-PC remote event history with accepted, rejected and reachability states, local persistence and Clear
- [x] Add separate PC-side event history to Windows/Linux settings, stored locally with truthful command outcomes
- [x] Verify activity history on web and desktop, with native logic tests and no false shutdown confirmation
- [ ] Verify Android history in the next APK build and on a paired phone, requires the Android SDK and hardware

## Parked (later)
- [ ] iOS app: held off by the user's choice, stay Android-only. No iOS project exists, the vendored UDP plugin's iOS code is an empty placeholder, and iOS has no equivalent of Quick Settings tiles or home screen widgets. A build needs a Mac with Xcode; TestFlight on a $99/year Apple Developer account is the practical distribution route.
