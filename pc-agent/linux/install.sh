#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
if [ "$(uname -m)" != "x86_64" ]; then
  echo "This release requires 64-bit x86 Linux (x86_64), not ARM." >&2
  exit 1
fi
if [ "$(id -u)" != "0" ]; then
  echo "Run: sudo ./install.sh" >&2
  exit 1
fi
install -d -m 755 /usr/local/lib/silentpower
rm -rf /usr/local/lib/silentpower/Settings.new
cp -R Settings /usr/local/lib/silentpower/Settings.new
rm -rf /usr/local/lib/silentpower/Settings.old
if [ -d /usr/local/lib/silentpower/Settings ]; then mv /usr/local/lib/silentpower/Settings /usr/local/lib/silentpower/Settings.old; fi
mv /usr/local/lib/silentpower/Settings.new /usr/local/lib/silentpower/Settings
rm -rf /usr/local/lib/silentpower/Settings.old
install -D -m 644 silentpower-settings.desktop /usr/share/applications/silentpower-settings.desktop
install -D -m 644 Settings/icon.png /usr/local/share/icons/hicolor/256x256/apps/silentpower.png
./SilentPowerAgent --install "$@"
printf '\nOpen SilentPower from your applications menu to pair a phone and manage remote access.\n'