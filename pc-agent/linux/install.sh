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
./SilentPowerAgent --install "$@"
/usr/local/lib/silentpower/SilentPowerAgent --pair