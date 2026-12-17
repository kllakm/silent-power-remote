import { requireAndroidRemote } from "@/lib/android-remote";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  ChevronRight,
  Coffee,
  Download,
  Globe,
  Vibrate,
  ShieldCheck,
  Hand,
  Moon,
  Sun,
  Smartphone,
  Cloud,
  BookOpen,
} from "lucide-react";
import { toast } from "sonner";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { RadioGroup } from "@/components/ui/radio-group";
import { Button } from "@/components/ui/button";
import { SettingsToggle as Toggle } from "@/components/remote/SettingsToggle";
import { BottomNav } from "@/components/remote/BottomNav";
import { swipeLabel } from "@/components/remote/SwipePreview";
import { AppBar, Section } from "@/components/remote/AppBar";
import { useRemoteSettings } from "@/components/remote/use-settings";
import { DONATE_URL } from "@/config/links";
import { AndroidShortcuts } from "@/components/remote/AndroidShortcuts";
import { FirstLaunchTour } from "@/components/remote/FirstLaunchTour";

export const Route = createFileRoute("/app_/settings")({
  beforeLoad: requireAndroidRemote,
  head: () => ({
    meta: [
      { title: "Settings | SilentPower" },
      {
        name: "description",
        content: "Swipe actions, confirmations and feedback for the SilentPower remote.",
      },
      { property: "og:title", content: "SilentPower Remote settings" },
      {
        property: "og:description",
        content: "Swipe actions, confirmations and feedback for the SilentPower remote.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { settings, update, native } = useRemoteSettings();
  const [tourOpen, setTourOpen] = useState(false);
  const navigate = useNavigate();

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
    <div className="remote-app min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <AppBar title="Settings" back />
      <main className="mx-auto max-w-xl px-4 pb-28">
        <Section title="Appearance">
          <RadioGroup
            aria-label="Theme"
            value={settings.theme}
            onValueChange={(theme) => {
              if (theme === "dark" || theme === "light" || theme === "system") update({ theme });
            }}
            className="grid grid-cols-3 gap-2 p-3"
          >
            {(
              [
                { value: "dark", label: "Dark", icon: Moon },
                { value: "light", label: "Light", icon: Sun },
                { value: "system", label: "System", icon: Smartphone },
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <RadioGroupPrimitive.Item key={value} value={value} asChild>
                <Button
                  variant={settings.theme === value ? "default" : "secondary"}
                  className={`h-16 flex-col gap-1.5 rounded-xl text-xs ${settings.theme === value ? "" : "text-muted-foreground"}`}
                >
                  <Icon className="size-4" />
                  {label}
                </Button>
              </RadioGroupPrimitive.Item>
            ))}
          </RadioGroup>
        </Section>
        {/* Browsers block direct HTTP calls to a PC from an HTTPS page, so the
            local-only switch would leave the web remote with no working path. */}
        {native && (
          <Section title="Connection">
            <Toggle
              icon={Cloud}
              label="Relay fallback"
              hint="Used after local methods fail"
              checked={settings.relayEnabled}
              onChange={(v) => update({ relayEnabled: v })}
            />
            {!settings.relayEnabled && (
              <p className="px-4 py-3 text-xs text-muted-foreground">
                Local network only, including tiles and widgets. Wake still needs the local network.
                This setting does not disconnect the PC service from the relay.
              </p>
            )}
          </Section>
        )}
        <Section title="Controls">
          <Toggle
            icon={ShieldCheck}
            label="Confirm shut down & restart"
            hint="Ask before actions that can lose unsaved work"
            checked={settings.confirmPower}
            onChange={(v) => update({ confirmPower: v })}
          />
          {native && (
            <Toggle
              icon={Vibrate}
              label="Haptic feedback"
              hint="Vibrate when you tap or swipe"
              checked={settings.haptics}
              onChange={(v) => update({ haptics: v })}
            />
          )}
          <Link
            to="/app/settings/swipe"
            className="grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 hover:bg-secondary"
          >
            <Hand className="size-5 text-muted-foreground" />
            <span>
              <span className="block text-[13px] font-medium">Swipe actions</span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                {settings.swipeEnabled
                  ? `Right: ${swipeLabel(settings.swipeRight)} · Left: ${swipeLabel(settings.swipeLeft)}`
                  : "Swipes are turned off"}
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        </Section>

        {native && <AndroidShortcuts />}

        <Section title="Support">
          {native && <LinkRow icon={BookOpen} label="Replay tour" onClick={() => setTourOpen(true)} />}
          <LinkRow icon={Coffee} label="Buy me a coffee" onClick={donate} />
          {!native && (
            <Link
              to="/"
              hash="download"
              className="flex items-center gap-3 px-4 py-3.5 text-sm hover:bg-secondary"
            >
              <Download className="size-4 text-muted-foreground" />
              <span className="flex-1">Get Windows, Linux & Android</span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          )}
          <a
            href="https://www.kumalabs.cc"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 border-t border-border px-4 py-3.5 text-sm hover:bg-secondary"
          >
            <Globe className="size-4 text-muted-foreground" />
            <span className="flex-1">Kumalabs website</span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </a>
        </Section>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          SilentPower by Kumalabs · settings and paired PCs stay on this device
        </p>
      </main>
      <BottomNav active="settings" />
      <FirstLaunchTour open={tourOpen} onClose={() => setTourOpen(false)} onPair={() => { void navigate({ to: "/app", search: { scan: true } }); }} />
    </div>
  );
}

function LinkRow({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof Coffee;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      onClick={onClick}
      className="h-auto w-full justify-start gap-3 whitespace-normal rounded-none border-b border-border px-4 py-3.5 text-left text-sm font-normal"
    >
      <Icon className="size-4 text-muted-foreground" />
      <span className="flex-1">{label}</span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Button>
  );
}
