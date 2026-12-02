import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowRight, Download, EyeOff, Monitor, Power, QrCode, ShieldCheck, Smartphone, Wifi, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ANDROID_APK_URL, GOOGLE_PLAY_URL, WINDOWS_SETUP_URL } from "@/config/links";
import { hasPairingParams } from "@/lib/pcs";
import { isNative } from "@/lib/wol";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SilentPower Remote — Turn your PC off from your phone" },
      { name: "description", content: "A silent Windows service plus a phone remote. QR pairing, local Wi-Fi control, Wake-on-LAN, no accounts." },
      { property: "og:title", content: "SilentPower Remote" },
      { property: "og:description", content: "Shut down, restart, sleep, lock and wake your PC from your phone. No tray icon, no cloud." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const features = [
  { icon: EyeOff, title: "Zero System Tray Clutter", body: "Runs silently as a native Windows Service. No tray icon, no pop-ups, no startup window." },
  { icon: QrCode, title: "Instant QR Pairing", body: "Scan the code the installer shows. No hunting for IP addresses, firewall rules or MAC addresses." },
  { icon: Wifi, title: "Local-First & Zero Accounts", body: "Commands travel straight over your Wi-Fi. No cloud latency, no sign-up, no subscription." },
  { icon: Zap, title: "True Wake-on-LAN", body: "The Android app sends a real magic packet to boot your PC from off or sleep." },
];

function Landing() {
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const go = () => navigate({ to: "/app", search: Object.fromEntries(params) as never, replace: true });
    if (hasPairingParams(params)) return void go();
    isNative().then((n) => {
      if (n) void go();
    });
  }, [navigate]);

  return (
    <div className="safe-area min-h-screen bg-hero">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2 font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-gradient-primary text-primary-foreground shadow-glow">
            <Power className="size-4" />
          </span>
          SilentPower
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/app">Open remote</Link>
        </Button>
      </header>

      <main>
        <section className="mx-auto max-w-4xl px-5 pb-20 pt-12 text-center sm:pt-24">
          <p className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 font-mono text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" /> Windows service · Android · Web
          </p>
          <h1 className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
            Your PC's power button,
            <br />
            <span className="bg-gradient-primary bg-clip-text text-transparent">in your pocket.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
            Shut down, restart, sleep, lock and wake your Windows PC from your phone. Installs in seconds, pairs with one scan and stays invisible.
          </p>
          <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-12 bg-gradient-primary px-6 text-base shadow-glow">
              <Link to="/app">
                Launch Web Remote <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
              <a href="#download">
                <Download /> Download
              </a>
            </Button>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-24 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <article key={f.title} className="rounded-2xl border border-border bg-card p-6">
              <f.icon className="mb-4 size-6 text-primary" />
              <h2 className="font-semibold">{f.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </article>
          ))}
        </section>

        <section id="download" className="scroll-mt-6 border-t border-border bg-card/30 py-20">
          <div className="mx-auto max-w-5xl px-5">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Download</h2>
            <p className="mt-2 text-muted-foreground">Install the service on your PC, then control it from any phone.</p>
            <div className="mt-10 grid gap-5 md:grid-cols-2">
              <div className="flex flex-col rounded-2xl border border-border bg-card p-6">
                <Monitor className="size-7 text-primary" />
                <h3 className="mt-4 text-xl font-semibold">Windows Silent Service</h3>
                <p className="font-mono text-xs text-muted-foreground">SilentPowerSetup.exe</p>
                <ol className="mt-5 space-y-2 text-sm">
                  {["Run the installer", "Scan the QR code that pops up", "Control your PC"].map((s, i) => (
                    <li key={s} className="flex items-center gap-3">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary font-mono text-xs">{i + 1}</span>
                      {s}
                    </li>
                  ))}
                </ol>
                <p className="mt-5 flex gap-2 text-xs text-muted-foreground">
                  <ShieldCheck className="size-4 shrink-0" />
                  If Windows SmartScreen appears, click "More info" → "Run anyway".
                </p>
                <Button asChild className="mt-6 h-11">
                  <a href={WINDOWS_SETUP_URL}>
                    <Download /> Download for Windows
                  </a>
                </Button>
              </div>
              <div className="flex flex-col rounded-2xl border border-border bg-card p-6">
                <Smartphone className="size-7 text-primary" />
                <h3 className="mt-4 text-xl font-semibold">Android App</h3>
                <p className="font-mono text-xs text-muted-foreground">.apk{GOOGLE_PLAY_URL ? " / Google Play" : ""}</p>
                <p className="mt-5 text-sm">
                  Everything the web remote does, plus full Wake-on-LAN over Wi-Fi to turn your PC on from off or sleep.
                </p>
                <div className="mt-auto flex flex-col gap-2 pt-6">
                  <Button asChild className="h-11">
                    <a href={ANDROID_APK_URL}>
                      <Download /> Download APK
                    </a>
                  </Button>
                  {GOOGLE_PLAY_URL && (
                    <Button asChild variant="outline" className="h-11">
                      <a href={GOOGLE_PLAY_URL}>Get it on Google Play</a>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-5 py-8 text-center text-xs text-muted-foreground">
        SilentPower Remote · Local-first. Your commands never leave your network.
      </footer>
    </div>
  );
}
