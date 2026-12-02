import type { CapacitorConfig } from "@capacitor/cli";

// webDir must point at the folder holding the built client files (index.html + assets).
// Adjust it if your static build writes them somewhere other than dist.
const config: CapacitorConfig = {
  appId: "app.silentpower.remote",
  appName: "SilentPower Remote",
  webDir: "dist",
  server: {
    // Serving the app over http lets it call PCs on the local network (http://ip:8765).
    androidScheme: "http",
    cleartext: true,
  },
  plugins: {
    CapacitorHttp: { enabled: true },
  },
};

export default config;
