#!/bin/sh
set -u
if [ "$(id -u)" != "0" ]; then
  echo "Run: sudo ./uninstall.sh" >&2
  exit 1
fi
status=0
/usr/local/lib/silentpower/SilentPowerAgent --uninstall || status=$?
rm -rf /usr/local/lib/silentpower/Settings
rm -f /usr/share/applications/silentpower-settings.desktop
rm -f /usr/local/share/icons/hicolor/256x256/apps/silentpower.png
exit "$status"
