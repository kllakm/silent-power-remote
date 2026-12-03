# Roadmap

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
