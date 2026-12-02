import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Coffee, Download, Globe, Vibrate, ShieldCheck, Hand } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { AppBar, Section } from "@/components/remote/AppBar";
import { ACTION_META } from "@/components/remote/actions";
import { useRemoteSettings } from "@/components/remote/use-settings";
import { DONATE_URL } from "@/config/links";
import type { QuickAction } from "@/lib/settings";

export const Route = createFileRoute("/app_/settings")({
  head: () => ({
    meta: [
      { title: "Settings — SilentPower" },
      { name: "description", content: "Swipe actions, confirmations and feedback for the SilentPower remote." },
      { property: "og:title", content: "SilentPower Remote settings" },
      { property: "og:description", content: "Swipe actions, confirmations and feedback for the SilentPower remote." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const CHOICES: QuickAction[] = ["wake", "sleep", "shutdown", "restart", "lock", "none"];

function SettingsPage() {
  const { settings, update, native } = useRemoteSettings();

  const donate = async () => {
    if (!native) return void window.open(DONATE_URL, "_blank", "noopener");
    try {
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: DONATE_URL });
    } catch {
      toast.error("Couldn't open your browser. Please try again.");
    }
  };

  return (
    <div className="remote-app min-h-screen pb-[env(safe-area-inset-bottom)]">
      <AppBar title="Settings" back />
      <main className="mx-auto max-w-xl px-4 pb-12">
        <Section title="Controls">
          <Toggle
            icon={ShieldCheck}
            label="Confirm shut down & restart"
            hint="Ask before actions that can lose unsaved work"
            checked={settings.confirmPower}
            onChange={(v) => update({ confirmPower: v })}
          />
          {native && (
            <Toggle icon={Vibrate} label="Haptic feedback" hint="Vibrate when you tap or swipe" checked={settings.haptics} onChange={(v) => update({ haptics: v })} />
          )}
        </Section>

        <Section title="Swipe actions">
          <Toggle
            icon={Hand}
            label="Swipe for quick actions"
            hint="Swipe a PC in the list to run an action"
            checked={settings.swipeEnabled}
            onChange={(v) => update({ swipeEnabled: v })}
          />
          {settings.swipeEnabled && (
            <>
              {!native && <p className="border-b border-border px-4 py-2.5 text-xs text-muted-foreground">Wake is available as a swipe action in the Android app.</p>}
              <Picker label="Swipe right" value={settings.swipeRight} native={native} onChange={(a) => update({ swipeRight: a })} />
              <Picker label="Swipe left" value={settings.swipeLeft} native={native} onChange={(a) => update({ swipeLeft: a })} />
            </>
          )}
        </Section>

        <Section title="Support">
          <LinkRow icon={Coffee} label="Buy me a coffee" onClick={donate} />
          {!native && (
            <Link to="/" hash="download" className="flex items-center gap-3 px-4 py-3.5 text-sm hover:bg-secondary">
              <Download className="size-4 text-muted-foreground" />
              <span className="flex-1">Get the Windows service & Android app</span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          )}
          <a href="https://www.kumalabs.cc" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 border-t border-border px-4 py-3.5 text-sm hover:bg-secondary">
            <Globe className="size-4 text-muted-foreground" />
            <span className="flex-1">Kumalabs website</span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </a>
        </Section>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          SilentPower by Kumalabs · settings and paired PCs stay on this device
        </p>
      </main>
    </div>
  );
}

function Toggle({
  icon: Icon,
  label,
  hint,
  checked,
  onChange,
}: {
  icon: typeof Coffee;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3.5 last:border-0">
      <Icon className="size-4 text-muted-foreground" />
      <span className="min-w-0">
        <span className="block text-sm">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

function Picker({ label, value, native, onChange }: { label: string; value: QuickAction; native: boolean; onChange: (a: QuickAction) => void }) {
  return (
    <div className="border-b border-border px-4 py-3.5 last:border-0">
      <p className="text-sm">{label}</p>
      <div className={`mt-2.5 grid gap-1.5 ${native ? "grid-cols-6" : "grid-cols-5"}`} role="radiogroup" aria-label={label}>
        {CHOICES.filter((a) => native || a !== "wake").map((a) => {
          const m = a === "none" ? null : ACTION_META[a];
          const on = a === value;
          return (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={m?.label ?? "Off"}
              onClick={() => onChange(a)}
              className={`flex h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition-colors ${
                on ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {m ? <m.icon className="size-4" /> : <span className="text-sm leading-4">–</span>}
              {m ? m.label.replace("Shut Down", "Off") : "None"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LinkRow({ icon: Icon, label, onClick }: { icon: typeof Coffee; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 border-b border-border px-4 py-3.5 text-left text-sm hover:bg-secondary">
      <Icon className="size-4 text-muted-foreground" />
      <span className="flex-1">{label}</span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </button>
  );
}
