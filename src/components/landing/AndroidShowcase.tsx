import { useState, type ReactNode } from "react";
import { ArrowDown, BatteryFull, Bluetooth, ChevronRight, Lock, Moon, Power, RotateCcw, Settings, Signal, Sun, Wifi, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ANDROID_APK_URL } from "@/config/links";

const actions = [
  { label: "Wake", icon: Zap },
  { label: "Sleep", icon: Moon },
  { label: "Off", icon: Power },
  { label: "Restart", icon: RotateCcw },
  { label: "Lock", icon: Lock },
];

function Phone({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="img" aria-label={label} className="android-phone relative mx-auto w-full max-w-[310px] overflow-hidden rounded-[36px] border-[6px] border-secondary bg-background text-foreground">
      <div aria-hidden="true">
        <div className="relative flex h-10 items-center justify-between px-5 text-[11px] font-semibold">
          <span>9:41</span>
          <span className="absolute left-1/2 top-3 size-3 -translate-x-1/2 rounded-full bg-foreground" />
          <span className="flex items-center gap-1"><Signal className="size-3" /><Wifi className="size-3" /><BatteryFull className="size-4" /></span>
        </div>
        {children}
        <div className="absolute bottom-3 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-foreground/60" />
      </div>
    </div>
  );
}

function WidgetsPreview() {
  return (
    <Phone label="Android home-screen mock-up with a Studio PC all-controls widget and an Office Wake widget">
      <div className="px-4 pt-6">
        <p className="text-center text-5xl font-light">09:41</p>
        <p className="mt-2 text-center text-xs text-muted-foreground">Thursday, 3 December</p>
        <div className="mt-6 rounded-lg bg-card p-3">
          <p className="py-2 text-sm font-semibold">Studio PC</p>
          <div className="mt-3 grid grid-cols-5 gap-1">
            {actions.map(({ label, icon: Icon }) => (
              <div key={label} className={`flex h-16 flex-col items-center justify-center gap-2 text-[10px] ${label === "Off" || label === "Restart" ? "text-destructive" : ""}`}>
                <Icon className="size-5" /><span>{label}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-right text-[9px] text-muted-foreground">SilentPower</p>
        </div>
        <div className="mt-4 w-[48%] rounded-lg bg-card p-3">
          <p className="py-2 text-sm font-semibold">Office</p>
          <div className="flex h-16 flex-col items-center justify-center gap-1"><Zap className="size-6" /><span className="text-xs">Wake</span></div>
          <p className="mt-2 text-right text-[9px] text-muted-foreground">SilentPower</p>
        </div>
        <div className="absolute inset-x-0 bottom-11 flex items-center justify-center gap-6">
          <span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground"><Power className="size-6" /></span>
          <span className="grid size-11 place-items-center rounded-xl bg-card"><Settings className="size-5" /></span>
        </div>
      </div>
    </Phone>
  );
}

function TilesPreview() {
  return (
    <Phone label="Android Quick Settings mock-up with Sleep and Wake tiles for Studio PC, and Lock and Shut Down tiles for Office">
      <div className="px-4 pt-4">
        <p className="text-xl font-medium">Thu, 3 Dec</p>
        <p className="mt-1 text-[11px] text-muted-foreground">Quick Settings</p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          {[{ label: "Internet", icon: Wifi }, { label: "Bluetooth", icon: Bluetooth }].map(({ label, icon: Icon }) => (
            <div key={label} className="flex h-20 items-center gap-2 rounded-[22px] bg-primary px-3 text-primary-foreground"><Icon className="size-5 shrink-0" /><span className="text-xs font-medium">{label}</span></div>
          ))}
          {[
            { label: "Sleep · Studio PC", icon: Moon },
            { label: "Wake · Studio PC", icon: Zap },
            { label: "Lock · Office", icon: Lock },
            { label: "Shut Down · Office", icon: Power },
          ].map(({ label, icon: Icon }) => (
            <div key={label} className="flex h-[88px] items-center gap-2 rounded-[22px] bg-secondary px-3">
              <Icon className="size-5 shrink-0" />
              <div className="min-w-0"><p className="text-[11px] font-medium leading-relaxed">{label}</p><p className="mt-1 text-[9px] text-muted-foreground">PC control</p></div>
            </div>
          ))}
        </div>
        <div className="mt-6 flex h-9 items-center rounded-full bg-secondary px-3"><Sun className="size-4" /><span className="ml-3 h-1 w-2/3 rounded-full bg-foreground/40" /></div>
        <div className="mt-7 flex justify-between text-muted-foreground"><span className="text-[10px]">No notifications</span><Settings className="size-4" /></div>
      </div>
    </Phone>
  );
}

export function AndroidShowcase() {
  const [light, setLight] = useState(false);
  return (
    <section id="android" className="scroll-mt-16 border-t border-border py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-[13px] font-medium text-link">Made for Android</p>
            <h2 className="mt-4 text-4xl font-semibold leading-tight sm:text-6xl">Your PC. <span className="text-muted-foreground">Closer than ever.</span></h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">On your home screen. In Quick Settings. Wherever a quick tap feels right.</p>
          </div>
          <Button asChild variant="outline" className="h-11 self-start rounded-full px-5 md:self-auto"><a href={ANDROID_APK_URL}><ArrowDown className="size-4" />Get the Android app</a></Button>
        </div>

        <div className="mt-12 flex items-center justify-center gap-3">
          <span className="text-sm text-muted-foreground">Appearance</span>
          <div role="group" aria-label="Android mock-up appearance" className="flex gap-1 rounded-full border border-border p-1">
            <Button size="sm" variant={!light ? "default" : "ghost"} aria-pressed={!light} onClick={() => setLight(false)} className="rounded-full"><Moon className="size-3.5" />Dark</Button>
            <Button size="sm" variant={light ? "default" : "ghost"} aria-pressed={light} onClick={() => setLight(true)} className="rounded-full"><Sun className="size-3.5" />Light</Button>
          </div>
        </div>

        <div className={`android-showcase mt-10 grid gap-12 sm:grid-cols-2 sm:gap-10 ${light ? "android-showcase-light" : ""}`}>
          <div>
            <WidgetsPreview />
            <div className="mx-auto mt-8 max-w-sm">
              <h3 className="text-2xl font-semibold">A home-screen power button.</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">One action for one PC, or all five controls together. Choose your device and keep Wake, Sleep, Shut Down, Restart and Lock within reach—without opening the full remote.</p>
            </div>
          </div>
          <div>
            <TilesPreview />
            <div className="mx-auto mt-8 max-w-sm">
              <h3 className="text-2xl font-semibold">Pull down. Power up.</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">Assign up to four Quick Settings tiles to your PCs and favourite actions. Each gets the matching icon, with your shutdown and restart confirmations still respected.</p>
            </div>
          </div>
        </div>
        <p className="mt-8 text-center text-xs text-muted-foreground">Illustrative Android previews. Tile and widget appearance varies by phone and launcher.</p>

        <div className="mt-16 grid gap-8 border-t border-border pt-10 md:grid-cols-3">
          {[
            { icon: Sun, title: "Feels like your phone.", text: "Dark by default, Light when you want it, or System to follow Android automatically. Subtle transitions and optional haptics complete the feel." },
            { icon: ChevronRight, title: "A swipe away.", text: "A clean PC list with customisable swipe actions. Open a PC for the full controls, connection details and device options." },
            { icon: Wifi, title: "Local, if you prefer.", text: "Local network first, optional relay fallback when away. Switch the relay off for local-only control. Wake-on-LAN always needs the PC’s local network and compatible hardware settings." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title}><Icon className="size-5 text-link" /><h3 className="mt-4 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p></div>
          ))}
        </div>
      </div>
    </section>
  );
}