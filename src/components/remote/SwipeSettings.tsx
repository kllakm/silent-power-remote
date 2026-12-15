import { useState } from "react";
import { Check, Hand } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { RadioGroup } from "@/components/ui/radio-group";
import { AppBar } from "./AppBar";
import { SettingsToggle } from "./SettingsToggle";
import { SwipePreview, swipeLabel } from "./SwipePreview";
import { ACTION_META } from "./actions";
import { useRemoteSettings } from "./use-settings";
import type { QuickAction } from "@/lib/settings";

const CHOICES: QuickAction[] = ["wake", "sleep", "shutdown", "restart", "lock", "none"];
export function SwipeSettings() {
  const { settings, update, native } = useRemoteSettings();
  const [editing, setEditing] = useState<"left" | "right" | null>(null);
  const [draft, setDraft] = useState<QuickAction>("none");
  return (
    <div className="remote-app min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <AppBar title="Swipe actions" back backToSettings />
      <main className="mx-auto max-w-xl px-4 pb-8">
        <p className="py-5 text-[13px] leading-6 text-muted-foreground">
          Choose what happens when you swipe a PC in your list.
        </p>
        <div className="rounded-2xl border border-border bg-card">
          <SettingsToggle
            icon={Hand}
            label="Swipe for quick actions"
            hint="Swipe a PC in the list to run an action"
            checked={settings.swipeEnabled}
            onChange={(value) => update({ swipeEnabled: value })}
          />
        </div>
        {settings.swipeEnabled && (
          <>
            {!native && (
              <p className="mt-4 text-xs leading-5 text-muted-foreground">
                Wake is available as a swipe action in the Android app. A saved Wake choice does
                nothing in a browser.
              </p>
            )}
            {(["right", "left"] as const).map((direction) => {
              const action = direction === "right" ? settings.swipeRight : settings.swipeLeft;
              return (
                <section key={direction} className="border-b border-border py-5">
                  <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                    <div>
                      <h2 className="text-sm font-semibold">Swipe {direction}</h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">{swipeLabel(action)}</p>
                    </div>
                    <Button
                      variant="ghost"
                      aria-label={`Change swipe ${direction}`}
                      className="text-link"
                      onClick={() => {
                        setDraft(action);
                        setEditing(direction);
                      }}
                    >
                      Change
                    </Button>
                  </div>
                  <SwipePreview direction={direction} action={action} />
                </section>
              );
            })}
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Shut down and restart follow your confirmation setting. Gaming PC is a preview, not a
              paired device.
            </p>
          </>
        )}
      </main>
      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent
          side="bottom"
          onOpenAutoFocus={(event) => event.preventDefault()}
          className="remote-dialog remote-action-sheet mx-auto w-full max-w-xl rounded-t-3xl border-border bg-card px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4"
        >
          <div
            aria-hidden="true"
            className="mx-auto mb-5 h-1 w-9 rounded-full bg-muted-foreground/50"
          />
          <SheetHeader className="text-left">
            <SheetTitle>Swipe {editing}</SheetTitle>
            <SheetDescription>Choose an action.</SheetDescription>
          </SheetHeader>
          <RadioGroup
            aria-label="Swipe action"
            value={draft}
            className="mt-4 gap-0"
            onValueChange={(value) => {
              const action = CHOICES.find((choice) => choice === value);
              if (action) setDraft(action);
            }}
          >
            {CHOICES.filter((action) => native || action !== "wake").map((action) => {
              const meta = action === "none" ? null : ACTION_META[action];
              return (
                <RadioGroupPrimitive.Item
                  key={action}
                  value={action}
                  aria-label={swipeLabel(action)}
                  className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-border px-2 text-left last:border-0 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {meta ? (
                    <meta.icon className="size-5 text-foreground" />
                  ) : (
                    <span className="grid size-5 place-items-center text-muted-foreground">−</span>
                  )}
                  <span className="flex-1 text-sm">{swipeLabel(action)}</span>
                  <span className="grid size-6 place-items-center">
                    {draft === action && <Check className="size-5" aria-hidden="true" />}
                  </span>
                </RadioGroupPrimitive.Item>
              );
            })}
          </RadioGroup>
          <Button
            className="mt-5 w-full rounded-full"
            onClick={() => {
              if (editing)
                update(editing === "right" ? { swipeRight: draft } : { swipeLeft: draft });
              setEditing(null);
            }}
          >
            Done
          </Button>
        </SheetContent>
      </Sheet>
    </div>
  );
}
