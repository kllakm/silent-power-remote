#!/bin/sh
set -eu
if [ "$(id -u)" != "0" ]; then
  echo "Run: sudo ./uninstall.sh" >&2
  exit 1
fi
/usr/local/lib/silentpower/SilentPowerAgent --uninstall