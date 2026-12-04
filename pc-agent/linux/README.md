# SilentPower for Linux (x86-64)

For systemd-based Ubuntu, Debian, Fedora and Linux Mint on Intel/AMD 64-bit PCs.
No desktop window, account or subscription. ARM and non-systemd systems are not supported by this release.

## Install

Extract the archive, open a terminal in the extracted folder, and run:

```sh
sudo ./install.sh
```

Scan the terminal QR with the SilentPower Android app or phone camera. The pairing link printed below it also opens the web remote. Keep both private: they contain your PC's secret token. Increase the terminal window size if the QR wraps. The service starts immediately and automatically at boot.

Android uses LAN first, then the relay. The HTTPS web remote uses the relay. If a firewall is enabled, allow TCP 8765 only from your trusted local subnet, for example `sudo ufw allow from 192.168.1.0/24 to any port 8765 proto tcp` (replace with your own subnet). Fedora's firewalld can allow `8765/tcp` in a trusted home/internal zone. Do not expose the port to the internet. Relay access requires outbound HTTPS and needs no incoming port forwarding.

## Controls

Shutdown, restart and sleep use systemd. Lock requests all graphical sessions to lock through logind (GNOME/KDE and other desktops supporting its lock signal); a desktop that ignores that signal cannot be locked by this client. Sleep and Wake-on-LAN depend on your PC's hardware, firmware and network settings. Enable WoL separately in firmware and the network driver if needed; wake is sent by Android on the local network.

## Pair, update and remove

```sh
sudo /usr/local/lib/silentpower/SilentPowerAgent --pair
sudo /usr/local/lib/silentpower/SilentPowerAgent --reset-pairing
systemctl status silentpower.service
sudo journalctl -u silentpower.service
sudo ./uninstall.sh
```

Updates: extract the new release and run `sudo ./install.sh` again. Existing pairings stay valid. Reset Pairing revokes every saved pairing and generates a new ID and token. Uninstall keeps `/var/lib/silentpower` for reinstall; remove that directory manually if you want to erase pairing too.

The agent runs as root to request power and desktop-lock operations. Its service has filesystem/kernel hardening; credentials live in `/var/lib/silentpower/config.json` (root-only). A successful power request means the command was accepted, not that the hardware completed it. Delayed power failures are recorded in the journal.