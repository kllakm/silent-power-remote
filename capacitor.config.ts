import type { CapacitorConfig } from "@capacitor/cli";

// The Android shell uses the prerendered client files; the Cloudflare server stays in dist/server.
const config: CapacitorConfig = {
  appId: "app.silentpower.remote",
  appName: "SilentPower",
  webDir: "dist/client",
  server: {
    // Serving the app over http lets it call PCs on the local network (http://ip:8765).
    androidScheme: "http",
    cleartext: true,
  },
  plugins: {
    CapacitorHttp: { enabled: true },
    // Keeps the branded splash up until the remote has rendered, then fades it out.
    SplashScreen: { launchShowDuration: 1200, launchAutoHide: true, launchFadeOutDuration: 250, backgroundColor: "#0A0A0A", showSpinner: false },
  },
};

export default config;
