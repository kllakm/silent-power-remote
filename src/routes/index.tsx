import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowRight, ArrowUpRight, Coffee, Gauge, KeyRound, Lock, Power, ShieldCheck, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ANDROID_APK_URL, DONATE_URL, GOOGLE_PLAY_URL, WINDOWS_SETUP_URL, LINUX_AGENT_URL } from "@/config/links";
import { hasPairingParams } from "@/lib/pcs";
import { isNative } from "@/lib/wol";
import { LinuxLogo } from "@/components/remote/logos";
import { LiveDemo } from "@/components/landing/LiveDemo";
import { AndroidShowcase } from "@/components/landing/AndroidShowcase";
import { LanVisual, PacketVisual, QrVisual, SignedCommandVisual, TrayVisual } from "@/components/landing/FeatureVisuals";
import heroDesk from "@/assets/hero-desk.jpg";
import kumalabsIcon from "@/assets/kumalabs-icon-only.svg";
import kumalabsLockup from "@/assets/kumalabs-full-lockup.svg";

function WindowsLogo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M3 3h8.5v8.5H3zM12.5 3H21v8.5h-8.5zM3 12.5h8.5V21H3zM12.5 12.5H21V21h-8.5z" />
    </svg>
  );
}

function AndroidLogo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M17.6 9.48l1.84-3.18a.38.38 0 0 0-.66-.38l-1.86 3.22A11.4 11.4 0 0 0 12 8.2c-1.77 0-3.43.38-4.92.94L5.22 5.92a.38.38 0 0 0-.66.38L6.4 9.48A10.8 10.8 0 0 0 1 18h22a10.8 10.8 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
    </svg>
  );
}

const SECURITY = [
  {
    icon: <KeyRound className="size-4" strokeWidth={1.75} />,
    title: "Signed commands",
    body: "Every command carries a signature built from a secret key shared between your PC and paired Android phone through the pairing QR. Unsigned requests are dropped before they can touch power.",
  },
  {
    icon: <Timer className="size-4" strokeWidth={1.75} />,
    title: "Good for 60 seconds, once",
    body: "A command captured off your network expires in a minute and can only be spent once, so a copy of it is worthless.",
  },
  {
    icon: <ShieldCheck className="size-4" strokeWidth={1.75} />,
    title: "The relay can't sign",
    body: "The signing key is never sent to the relay, so it can forward a command but cannot make one of its own.",
  },
  {
    icon: <Lock className="size-4" strokeWidth={1.75} />,
    title: "Firewall handled for you",
    body: "The installer opens only what it needs, only on your private network, and removes its own rules when you uninstall.",
  },
  {
    icon: <Gauge className="size-4" strokeWidth={1.75} />,
    title: "Flood-proof",
    body: "Limits on how many commands can arrive at once keep a noisy network from locking you out of your own PC.",
  },
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SilentPower for Android | Turn your PC off from your phone" },
      { name: "description", content: "Control your Windows or Linux PC with the SilentPower Android app. Widgets, Quick Settings tiles, themes, QR pairing and Wake-on-LAN. Local-first with relay fallback, no accounts." },
      { property: "og:title", content: "SilentPower Remote" },
      { property: "og:description", content: "Shut down, restart, sleep, lock and wake your PC with the Android app. Widgets, Quick Settings tiles and themes, with relay fallback and signed, single-use commands." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const go = () => navigate({ to: "/app", search: Object.fromEntries(params) as never, replace: true });
    isNative().then((n) => {
      if (n) void go();
      else if (hasPairingParams(params) || new URLSearchParams(window.location.hash.slice(1)).has("commandKey")) {
        void navigate({ to: "/", search: {}, hash: "", replace: true });
      }
    });
  }, [navigate]);

  return (
    <div className="safe-area min-h-screen overflow-x-clip">
      <header className="fixed inset-x-0 top-0 z-30 border-b border-border/60 bg-background/70 backdrop-blur-xl" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <nav className="mx-auto flex h-12 max-w-6xl items-center justify-between px-5">
          <Link to="/" className="flex items-center gap-2 text-[14px] font-semibold tracking-tight">
            <Power className="size-3.5" strokeWidth={2.75} />
            SilentPower
          </Link>
          <a href="https://www.kumalabs.cc" target="_blank" rel="noopener noreferrer" className="ml-2 mr-auto hidden items-center gap-1.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground sm:inline-flex">
            by <img src={kumalabsIcon} alt="" className="size-3.5" /> Kumalabs
          </a>
          <div className="flex items-center gap-1 text-[13px]">
            <a href="#demo" className="hidden px-3 py-1 text-muted-foreground transition-colors hover:text-foreground sm:block">
              Demo
            </a>
            <a href="#features" className="hidden px-3 py-1 text-muted-foreground transition-colors hover:text-foreground sm:block">
              Features
            </a>
            <a href="#security" className="hidden px-3 py-1 text-muted-foreground transition-colors hover:text-foreground sm:block">
              Security
            </a>
            <a href="#android" className="hidden px-3 py-1 text-muted-foreground transition-colors hover:text-foreground sm:block">
              Android
            </a>
            <a href="#download" className="hidden px-3 py-1 text-muted-foreground transition-colors hover:text-foreground sm:block">
              Download
            </a>
            <Button asChild size="sm" className="ml-2 h-7 rounded-full px-3.5 text-[13px]">
              <a href={ANDROID_APK_URL}>Download APK</a>
            </Button>
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="relative isolate pt-32 sm:pt-40">
          <div className="mx-auto max-w-5xl px-5 text-center">
            <p className="animate-rise text-[13px] font-medium uppercase tracking-[0.2em] text-muted-foreground">Android remote for Windows & Linux</p>
            <h1 className="mt-5 animate-rise text-[clamp(2.75rem,8vw,6.5rem)] font-semibold leading-[0.95] tracking-[-0.05em] [animation-delay:80ms]">
              Turn off your PC.
              <br />
              <span className="text-muted-foreground">From anywhere.</span>
            </h1>
            <p className="mx-auto mt-7 max-w-xl animate-rise text-lg leading-relaxed text-muted-foreground [animation-delay:160ms] sm:text-xl">
              A silent PC service and an Android app in your pocket. Shut down, restart, sleep, lock and wake, with one scan to set up.
            </p>
            <div className="mt-10 flex animate-rise flex-col items-center justify-center gap-4 [animation-delay:240ms] sm:flex-row">
              <Button asChild size="lg" className="h-12 rounded-full px-7 text-[15px] font-medium">
                <a href={ANDROID_APK_URL}>Download for Android</a>
              </Button>
              <a href="#download" className="group inline-flex items-center gap-1 text-[15px] font-medium text-link">
                Download
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </a>
            </div>
          </div>
          <div className="relative mx-auto mt-16 max-w-[1600px] animate-rise [animation-delay:320ms] sm:mt-20">
            <img
              src={heroDesk}
              alt="A dark desk at night with a monitor, tower PC and a phone in hand"
              width={1904}
              height={816}
              fetchPriority="high"
              className="fade-bottom aspect-[21/9] w-full object-cover"
            />
          </div>
        </section>

        {/* Live demo */}
        <section id="demo" className="scroll-mt-12 py-24 sm:py-32">
          <div className="mx-auto max-w-6xl px-5">
            <div className="mx-auto mb-16 max-w-2xl text-center">
              <p className="text-[13px] font-medium uppercase tracking-[0.2em] text-link">Try it</p>
              <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] sm:text-6xl">Tap. It's done.</h2>
              <p className="mt-4 text-lg text-muted-foreground">Preview the Android app. Try the simulated controls and watch the screen, no real PC is connected.</p>
            </div>
            <LiveDemo />
          </div>
        </section>

        {/* Features bento */}
        <section id="features" className="scroll-mt-12 border-t border-border py-24 sm:py-32">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="max-w-3xl text-4xl font-semibold tracking-[-0.04em] sm:text-6xl">
              Built to disappear.
              <span className="text-muted-foreground"> Ready the moment you need it.</span>
            </h2>
            <div className="mt-16 grid gap-4 md:grid-cols-6">
              <Tile className="md:col-span-4" title="Zero System Tray Clutter" body="Runs as a Windows service or Linux systemd service. Nothing in the tray, nothing at startup, nothing to close.">
                <TrayVisual />
              </Tile>
              <Tile className="md:col-span-2" title="Instant QR Pairing" body="Scan the code the installer shows. No IP addresses or firewall rules to set.">
                <QrVisual />
              </Tile>
              <Tile
                className="md:col-span-3"
                title="Wi-Fi First, Zero Accounts"
                body="Commands go straight across your Wi-Fi. When you're away, they switch to a secure relay automatically. No sign-up, no subscription."
              >
                <LanVisual />
              </Tile>
              <Tile className="md:col-span-3" title="True Wake-on-LAN" body="The Android app sends a real magic packet to turn your PC on from off or sleep.">
                <PacketVisual />
              </Tile>
            </div>
          </div>
        </section>

        {/* Security */}
        <section id="security" className="scroll-mt-12 border-t border-border py-24 sm:py-32">
          <div className="mx-auto max-w-6xl px-5">
            <div className="grid gap-12 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-16">
              <div>
                <p className="text-[13px] font-medium uppercase tracking-[0.2em] text-link">Security</p>
                <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] sm:text-6xl">
                  Every command signs itself.
                  <span className="text-muted-foreground"> Nothing else gets through.</span>
                </h2>
                <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
                  Local-first, and it stays that way: no accounts, no cloud database, and no power command accepted without a valid signature.
                </p>
                <ul className="mt-10 space-y-6">
                  {SECURITY.map((s) => (
                    <li key={s.title} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3">
                      <span className="mt-0.5 text-muted-foreground">{s.icon}</span>
                      <div>
                        <p className="font-medium">{s.title}</p>
                        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="rounded-3xl border border-border bg-card p-8">
                  <SignedCommandVisual />
                </div>
                <p className="mt-5 max-w-md text-sm leading-relaxed text-muted-foreground">
                  Away from home, this envelope is forwarded by the relay. It never sees the key that signs it.
                </p>
              </div>
            </div>
          </div>
        </section>

        <AndroidShowcase />

        {/* Download */}
        <section id="download" className="scroll-mt-12 border-t border-border py-24 sm:py-32">
          <div className="mx-auto max-w-6xl px-5">
            <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr]">
              <div>
                <h2 className="text-4xl font-semibold tracking-[-0.04em] sm:text-6xl">Set up in under a minute.</h2>
                <ol className="mt-10 space-y-6">
                  {[
                    ["Run the installer", "Windows: run the setup. Linux: extract the archive and run sudo ./install.sh."],
                    ["Install the Android app and pair", "Download the APK, open SilentPower on your phone and scan the pairing QR from inside the app."],
                    ["Control your PC", "Shut down, restart, sleep, lock and wake from your phone."],
                  ].map(([t, d], i) => (
                    <li key={t} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
                      <span className="font-mono text-sm text-muted-foreground">0{i + 1}</span>
                      <div>
                        <p className="font-medium">{t}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{d}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <DownloadCard
                  platform="Windows 10 & 11"
                  title="Silent Service"
                  file="SilentPowerSetup.exe"
                  body="If Windows SmartScreen appears, choose More info, then Run anyway."
                  href={WINDOWS_SETUP_URL}
                  cta="Download for Windows"
                  icon={<WindowsLogo className="size-4" />}
                />
                <DownloadCard
                  platform="Linux · x86-64 · systemd"
                  title="Linux Service"
                  file="SilentPowerLinux-amd64.tar.gz"
                  body="Ubuntu, Debian, Fedora and Linux Mint. Extract, then run sudo ./install.sh in a terminal."
                  href={LINUX_AGENT_URL}
                  cta="Download for Linux"
                  icon={<LinuxLogo className="size-4" />}
                />
                <DownloadCard
                  platform="Android 8+"
                  title="Android App"
                  file={`.apk${GOOGLE_PLAY_URL ? " · Google Play" : ""}`}
                  body="Home-screen widgets, Quick Settings tiles, themes and full Wake-on-LAN on your local network."
                  href={ANDROID_APK_URL}
                  cta="Download APK"
                  icon={<AndroidLogo className="size-[18px]" />}
                  extra={
                    GOOGLE_PLAY_URL ? (
                      <a href={GOOGLE_PLAY_URL} className="inline-flex items-center gap-1 text-sm text-link">
                        Google Play <ArrowUpRight className="size-3.5" />
                      </a>
                    ) : null
                  }
                />
              </div>
            </div>
          </div>
        </section>

        {/* Donate */}
        <section id="donate" className="scroll-mt-12 border-t border-border py-24 sm:py-32">
          <div className="mx-auto max-w-2xl px-5 text-center">
            <Coffee className="mx-auto size-6 text-muted-foreground" strokeWidth={1.75} />
            <h2 className="mt-6 text-3xl font-semibold tracking-[-0.03em] sm:text-5xl">Free, and staying that way.</h2>
            <p className="mx-auto mt-4 max-w-md text-[15px] leading-relaxed text-muted-foreground">
              No ads, no accounts, no subscriptions. If SilentPower saves you a walk to your desk, you can support its development.
            </p>
            <Button asChild variant="outline" size="lg" className="mt-8 h-11 rounded-full px-6 text-[14px] font-medium">
              <a href={DONATE_URL} target="_blank" rel="noopener noreferrer">
                Buy me a coffee <ArrowUpRight className="size-4" />
              </a>
            </Button>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="border-t border-border py-28 text-center sm:py-36">
          <h2 className="mx-auto max-w-3xl px-5 text-4xl font-semibold tracking-[-0.04em] sm:text-7xl">Your power button, upgraded.</h2>
          <Button asChild size="lg" className="mt-10 h-12 rounded-full px-7 text-[15px] font-medium">
            <a href={ANDROID_APK_URL}>Download for Android</a>
          </Button>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center px-5 pt-14 text-center">
          <a href="https://www.kumalabs.cc" target="_blank" rel="noopener noreferrer" className="-my-6 opacity-90 transition-opacity hover:opacity-100">
            <img src={kumalabsLockup} alt="Kumalabs website" width={1024} height={1024} loading="lazy" className="size-40" />
          </a>
          <p className="text-[13px] text-muted-foreground">SilentPower is made by Kumalabs.</p>
        </div>
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-xs text-muted-foreground sm:flex-row sm:justify-between">
          <span>© SilentPower by Kumalabs</span>
          <span>Wi-Fi first. No accounts. Signed commands.</span>
        </div>
      </footer>
    </div>
  );
}

function Tile({ title, body, className = "", children }: { title: string; body: string; className?: string; children: React.ReactNode }) {
  return (
    <article className={`group flex flex-col justify-between gap-10 overflow-hidden rounded-3xl border border-border bg-card p-8 transition-colors hover:border-foreground/15 ${className}`}>
      <div className="flex min-h-40 items-center justify-center">{children}</div>
      <div>
        <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
        <p className="mt-2 max-w-md leading-relaxed text-muted-foreground">{body}</p>
      </div>
    </article>
  );
}

function DownloadCard(props: { platform: string; title: string; file: string; body: string; href: string; cta: string; icon?: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-3xl border border-border bg-card p-7">
      <p className="text-xs text-muted-foreground">{props.platform}</p>
      <h3 className="mt-1 text-2xl font-semibold tracking-tight">{props.title}</h3>
      <p className="mt-1 font-mono text-[11px] text-muted-foreground">{props.file}</p>
      <p className="mt-6 text-sm leading-relaxed text-muted-foreground">{props.body}</p>
      <div className="mt-auto flex flex-col items-start gap-3 pt-8">
        <Button asChild className="h-10 w-full rounded-full">
          <a href={props.href}>
            {props.icon}
            {props.cta}
          </a>
        </Button>
        {props.extra}
      </div>
    </div>
  );
}
