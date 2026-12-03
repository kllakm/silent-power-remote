# SilentPower build patch

This is `@frontall/capacitor-udp` 0.3.4 (MIT), vendored so the Android app builds with current Capacitor and Gradle.

SilentPower packaging changes:

- Replaced the retired `jcenter()` repository with `mavenCentral()`.
- Removed the plugin's outdated standalone Android Gradle Plugin declaration.
- Updated Android DSL, Java and SDK compatibility for the parent project.
- Widened the Capacitor Core peer range to include Capacitor 9.

SilentPower runtime fixes:

- Accept missing socket properties instead of failing with `create error`.
- Detect active IPv4-only interfaces, and do not require a multicast interface to create a broadcast socket.
- Open an IPv4 datagram channel for IPv4 Wake-on-LAN broadcasts.
- Honour the requested bind address so `0.0.0.0` explicitly binds an IPv4 socket instead of a wildcard IPv6 address.

The JavaScript API remains compatible with upstream: https://github.com/brugsel/capacitor-udp
