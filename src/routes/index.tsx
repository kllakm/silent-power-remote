import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowUpRight, ChevronRight, Lock, Moon, Power, RotateCcw } from "lucide-react";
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
  {
    title: "Zero System Tray Clutter",
    body: "Runs as a native Windows Service. No tray icon, no startup window, nothing to close.",
  },
  {
    title: "Instant QR Pairing",
    body: "Scan the code the installer shows. No IP addresses, firewall rules or MAC addresses to look up.",
  },
  {
    title: "Local-First & Zero Accounts",
    body: "Commands go straight across your Wi-Fi. No sign-up, no subscription, no round trip to a server.",
  },
  {
    title: "True Wake-on-LAN",
    body: "The Android app sends a real magic packet, so you can turn the PC on from off or sleep.",
  },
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
    <div className="safe-area min-h-screen">
      <header className="sticky top-0 z-20 border-b border-border bg-background/75 backdrop-blur-xl">
        <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
          <Link to="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
            <Power className="size-4" strokeWidth={2.5} />
            SilentPower
          </Link>
          <div className="flex items-center gap-1 text-sm">
            <a href="#features" className="hidden px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground sm:block">
              Features
            </a>
            <a href="#download" className="hidden px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground sm:block">
              Download
            </a>
            <Button asChild size="sm" className="ml-2 h-8 rounded-full px-4">
              <Link to="/app">Open Remote</Link>
            </Button>
          </div>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-24 pt-16 sm:pt-24 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-sm font-medium text-muted-foreground">For Windows PCs</p>
            <h1 className="mt-4 text-[44px] font-semibold leading-[1.02] tracking-[-0.04em] sm:text-7xl">
              Power control,
              <br />
              <span className="text-muted-foreground">without the clutter.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-muted-foreground">
              Shut down, restart, sleep, lock and wake your PC from your phone. Installs as a silent service and pairs with one scan.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button asChild size="lg" className="h-12 rounded-full px-7 text-[15px]">
                <Link to="/app">Launch Web Remote</Link>
              </Button>
              <Button asChild size="lg" variant="ghost" className="h-12 rounded-full px-5 text-[15px] text-link hover:bg-transparent hover:text-link hover:underline">
                <a href="#download">
                  Download <ChevronRight />
                </a>
              </Button>
            </div>
          </div>
          <PhonePreview />
        </section>

        <section id="features" className="scroll-mt-14 border-t border-border">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <h2 className="max-w-xl text-3xl font-semibold tracking-[-0.03em] sm:text-5xl">Built to disappear.</h2>
            <p className="mt-4 max-w-lg text-muted-foreground">Everything you need to control your PC's power, and nothing that gets in the way.</p>
            <div className="mt-14 grid overflow-hidden rounded-2xl border border-border sm:grid-cols-2">
              {features.map((f, i) => (
                <article
                  key={f.title}
                  className={`bg-card p-8 sm:p-10 ${i % 2 === 0 ? "sm:border-r" : ""} ${i < 2 ? "border-b" : i === 2 ? "border-b sm:border-b-0" : ""} border-border`}
                >
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                  <h3 className="mt-6 text-xl font-semibold tracking-tight">{f.title}</h3>
                  <p className="mt-2 max-w-sm leading-relaxed text-muted-foreground">{f.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="download" className="scroll-mt-14 border-t border-border">
          <div className="mx-auto max-w-6xl px-5 py-24">
            <h2 className="text-3xl font-semibold tracking-[-0.03em] sm:text-5xl">Get started.</h2>
            <p className="mt-4 text-muted-foreground">Install the service on your PC, then pair your phone.</p>
            <div className="mt-14 grid gap-4 md:grid-cols-2">
              <div className="flex flex-col rounded-2xl border border-border bg-card p-8">
                <p className="text-sm text-muted-foreground">Windows 10 & 11</p>
                <h3 className="mt-1 text-2xl font-semibold tracking-tight">Windows Silent Service</h3>
                <p className="mt-1 font-mono text-xs text-muted-foreground">SilentPowerSetup.exe</p>
                <ol className="mt-8 divide-y divide-border border-y border-border text-[15px]">
                  {["Run the installer", "Scan the QR code that appears", "Control your PC"].map((s, i) => (
                    <li key={s} className="flex items-center gap-4 py-3">
                      <span className="w-4 font-mono text-xs text-muted-foreground">{i + 1}</span>
                      {s}
                    </li>
                  ))}
                </ol>
                <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
                  If Windows SmartScreen appears, choose More info, then Run anyway.
                </p>
                <Button asChild className="mt-8 h-11 rounded-full">
                  <a href={WINDOWS_SETUP_URL}>Download for Windows</a>
                </Button>
              </div>
              <div className="flex flex-col rounded-2xl border border-border bg-card p-8">
                <p className="text-sm text-muted-foreground">Android 8 and later</p>
                <h3 className="mt-1 text-2xl font-semibold tracking-tight">Android App</h3>
                <p className="mt-1 font-mono text-xs text-muted-foreground">.apk{GOOGLE_PLAY_URL ? " · Google Play" : ""}</p>
                <p className="mt-8 text-[15px] leading-relaxed text-muted-foreground">
                  Everything in the web remote, plus full Wake-on-LAN over Wi-Fi to turn your PC on from off or sleep.
                </p>
                <div className="mt-auto flex flex-col gap-3 pt-8">
                  <Button asChild className="h-11 rounded-full">
                    <a href={ANDROID_APK_URL}>Download APK</a>
                  </Button>
                  {GOOGLE_PLAY_URL && (
                    <Button asChild variant="ghost" className="h-11 rounded-full text-link hover:text-link">
                      <a href={GOOGLE_PLAY_URL}>
                        Get it on Google Play <ArrowUpRight />
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-xs text-muted-foreground sm:flex-row sm:justify-between">
          <span>SilentPower</span>
          <span>Your commands stay on your network.</span>
        </div>
      </footer>
    </div>
  );
}

function PhonePreview() {
  const items = [
    { icon: Power, label: "Shut Down" },
    { icon: RotateCcw, label: "Restart" },
    { icon: Moon, label: "Sleep" },
    { icon: Lock, label: "Lock" },
  ];
  return (
    <div aria-hidden className="mx-auto w-full max-w-[300px]">
      <div className="rounded-[44px] border border-border bg-card p-3">
        <div className="rounded-[34px] bg-background px-5 pb-6 pt-4">
          <div className="mx-auto mb-6 h-5 w-20 rounded-full bg-muted" />
          <p className="text-xs text-muted-foreground">Remote</p>
          <div className="mt-3 rounded-2xl bg-card p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold">Studio PC</p>
                <p className="font-mono text-[10px] text-muted-foreground">192.168.1.24</p>
              </div>
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="size-1.5 rounded-full bg-success" /> LAN
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {items.map((it) => (
                <div key={it.label} className="flex flex-col items-center gap-1.5 rounded-xl bg-secondary py-3 text-[11px]">
                  <it.icon className="size-4" />
                  {it.label}
                </div>
              ))}
            </div>
            <div className="mt-2 rounded-xl bg-primary py-2.5 text-center text-[11px] font-medium text-primary-foreground">Wake PC</div>
          </div>
        </div>
      </div>
    </div>
  );
}
