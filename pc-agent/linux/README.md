# SilentPower for Linux (x86-64)

For systemd-based Ubuntu, Debian, Fedora and Linux Mint on Intel/AMD 64-bit PCs.
No desktop window, account or subscription. ARM and non-systemd systems are not supported by this release.

## Install

Extract the archive, open a terminal in the extracted folder, and run:

```sh
sudo ./install.sh
```

Scan the terminal QR with the SilentPower Android app or phone camera. The pairing link printed below it also opens the web remote. Keep both private: they contain your PC's relay token and command-signing key. Increase the terminal window size if the QR wraps. The service starts immediately and automatically at boot.

Android tries the saved LAN address, signed local UDP discovery, then the discovered LAN address before using the relay. The HTTPS web remote uses the relay because browsers cannot send UDP broadcasts. The installer detects an active UFW or firewalld firewall and allows the configured TCP and UDP port (8765 by default) only from connected IPv4 subnets. UDP is used only for nonce-bound, signed address discovery. The installer does not enable a firewall, change its default policy, or alter administrator-owned rules. Its own rules are recorded in `/var/lib/silentpower/firewall.json` and removed on uninstall. Network changes may require re-running the installer to refresh the subnet list.

To leave firewall management to your administrator, run `sudo ./install.sh --no-firewall` once; later upgrades preserve that choice. Use `sudo ./install.sh --firewall` to opt back in. Do not expose port 8765 to the internet. Relay access requires outbound HTTPS and needs no incoming port forwarding.

## Controls and command security

Shutdown, restart and sleep use systemd. Lock requests all graphical sessions to lock through logind (GNOME/KDE and other desktops supporting its lock signal); a desktop that ignores that signal cannot be locked by this client. Sleep and Wake-on-LAN depend on your PC's hardware, firmware and network settings. Enable WoL separately in firmware and the network driver if needed; wake is sent by Android on the local network.

Every power command carries HMAC-SHA256 proof made with a fresh per-PC key, a 60-second validity window and a unique nonce. The agent records accepted nonces before execution and rejects replays across LAN, relay and service restarts. The relay only forwards these envelopes and never receives the command key. Local devices are limited to 12 commands per minute and relay delivery to 30 per minute; ordinary taps remain unaffected. Legacy unsigned power commands are rejected.

## Desktop settings app

Open **SilentPower** from your applications menu. It shows service status and local IP/port, displays the pairing QR, confirms pairing resets, toggles the PC's relay connection, and provides Check for updates and Donate buttons. Privileged actions use the normal PolicyKit administrator prompt. The app is bundled locally and loads no remote web content.

## Pair, update and remove

The desktop app is the normal interface. These terminal commands remain available for advanced use:

```sh
sudo /usr/local/lib/silentpower/SilentPowerAgent --pair
sudo /usr/local/lib/silentpower/SilentPowerAgent --reset-pairing
systemctl status silentpower.service
sudo journalctl -u silentpower.service
sudo ./uninstall.sh
```

Normal updates: extract the new release and run `sudo ./install.sh` again. Do not uninstall first. The existing ID, pairing, settings, Android tiles and widgets stay in place.

When upgrading from an agent without signed commands, each phone/browser must also scan the new QR once after updating the agent. This is an in-place security upgrade, not a new pairing: the PC ID and all assignments remain unchanged. The updated Android app and web remote show instructions when an older pairing needs this step. Old apps cannot send power commands to a signed-only agent.

Reset Pairing revokes every saved pairing and generates a new ID, relay token and command key. Uninstall removes the service and owned firewall rules but keeps `/var/lib/silentpower` for reinstall; remove that directory manually if you want to erase pairing and replay state too.

The agent runs as root to request power and desktop-lock operations. Its service has filesystem/kernel hardening; credentials live in `/var/lib/silentpower/config.json` (root-only). A successful power request means the command was accepted, not that the hardware completed it. Delayed power failures are recorded in the journal.
