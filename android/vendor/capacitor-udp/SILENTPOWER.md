# SilentPower build patch

This is `@frontall/capacitor-udp` 0.3.4 (MIT), vendored so the Android app builds with current Capacitor and Gradle.

SilentPower changes only the packaging:

- Replaced the retired `jcenter()` repository with `mavenCentral()`.
- Removed the plugin's outdated standalone Android Gradle Plugin declaration.
- Updated Android DSL, Java and SDK compatibility for the parent project.
- Widened the Capacitor Core peer range to include Capacitor 9.

The UDP implementation and JavaScript API are unchanged from upstream: https://github.com/brugsel/capacitor-udp
