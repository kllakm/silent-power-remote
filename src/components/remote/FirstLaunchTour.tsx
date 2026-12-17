import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  Grid2X2,
  Monitor,
  Power,
  QrCode,
  ShieldCheck,
  Smartphone,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { WEBSITE_URL } from "@/config/links";
import { finishTour } from "@/lib/tour";
import { ACTION_META } from "@/components/remote/actions";

const STEPS = [
  {
    title: "Install the PC app",
    description:
      "SilentPower needs a small client on your Windows or Linux PC. Install it there, not on your phone.",
  },
  {
    title: "Pair with a QR code",
    description:
      "Connect your phone and PC to the same local network, then scan the code in the PC app.",
  },
  {
    title: "Your PC, in your hands",
    description:
      "Wake, sleep, lock, restart or shut down your paired PC, without leaving your phone.",
  },
  {
    title: "A shortcut away",
    description: "Add Quick Settings tiles and home-screen widgets for the actions you use most.",
  },
] as const;

export function FirstLaunchTour({
  open,
  onClose,
  onPair,
}: {
  open: boolean;
  onClose: () => void;
  onPair: () => void;
}) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const scroller = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (open) {
      setStep(0);
      setDirection("forward");
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    if (scroller.current) scroller.current.scrollTop = 0;
    title.current?.focus();
  }, [step, open]);
  const dismiss = () => {
    finishTour();
    onClose();
  };
  const previous = () => {
    if (step > 0) {
      setDirection("back");
      setStep(step - 1);
    } else dismiss();
  };
  const current = STEPS[step] ?? STEPS[0];

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!value) dismiss();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="remote-tour-overlay fixed inset-0 z-50 bg-background/80" />
        <Dialog.Content
          className="remote-tour fixed inset-0 z-50 mx-auto flex h-dvh w-full max-w-lg flex-col bg-background text-foreground outline-hidden sm:inset-y-4 sm:h-[calc(100dvh-2rem)] sm:rounded-3xl sm:border sm:border-border"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            title.current?.focus();
          }}
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            previous();
          }}
        >
          <header className="grid shrink-0 grid-cols-[3rem_minmax(0,1fr)_3rem] items-center gap-2 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
            {step > 0 ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Previous tour screen"
                className="rounded-full"
                onClick={previous}
              >
                <ChevronLeft className="size-5" />
              </Button>
            ) : (
              <span />
            )}
            <span className="flex items-center justify-center gap-2 text-sm font-semibold">
              <Power className="size-4" /> SilentPower
            </span>
            <Button
              variant="ghost"
              className="h-12 min-w-12 px-1 text-sm text-muted-foreground"
              onClick={dismiss}
            >
              Skip
            </Button>
          </header>
          <div
            ref={scroller}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4 pt-4"
          >
            <div key={step} className="remote-tour-step" data-direction={direction}>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Getting started · {step + 1} of 4
              </p>
              <Dialog.Title
                ref={title}
                tabIndex={-1}
                className="text-[28px] font-semibold leading-tight tracking-tight outline-hidden"
              >
                {current.title}
              </Dialog.Title>
              <Dialog.Description className="mt-3 text-sm leading-6 text-muted-foreground">
                {current.description}
              </Dialog.Description>
              <div className="remote-tour-details mt-6">
                {step === 0 && (
                  <>
                    <div
                      aria-hidden="true"
                      className="flex h-40 items-center justify-center gap-5 rounded-3xl border border-border bg-card"
                    >
                      <Monitor className="size-24 text-muted-foreground" strokeWidth={1.25} />
                      <Smartphone className="size-12" strokeWidth={1.5} />
                    </div>
                    <div className="mt-4 space-y-3">
                      <Instruction
                        icon={Monitor}
                        title="Download on your PC"
                        detail="Open the website below on your PC. Go to Downloads and choose the Windows installer or Linux download."
                      />
                      <div className="rounded-2xl border border-border bg-secondary px-4 py-3">
                        <p className="text-xs font-medium">Open on your PC</p>
                        <p className="mt-1 break-all text-xs leading-5 text-muted-foreground">
                          {WEBSITE_URL.replace("https://", "")}
                        </p>
                      </div>
                      <Instruction
                        icon={QrCode}
                        title="Open SilentPower on your PC"
                        detail="Install the client, then choose Show pairing QR. Keep that window open for the next step."
                      />
                    </div>
                  </>
                )}
                {step === 1 && (
                  <>
                    <div className="flex flex-col items-center justify-center rounded-3xl border border-border bg-card py-7">
                      <QrCode
                        aria-hidden="true"
                        className="size-32 rounded-2xl bg-primary p-3 text-primary-foreground"
                        strokeWidth={1.5}
                      />
                      <p className="mt-4 text-xs text-muted-foreground">
                        Illustration only, scan the QR on your PC
                      </p>
                    </div>
                    <ol className="mt-5 space-y-4 text-sm">
                      {[
                        "Show the pairing QR in the PC app.",
                        "Tap Scan QR code on your phone.",
                        "Your PC appears in your saved list.",
                      ].map((text, index) => (
                        <li key={text} className="flex items-center gap-3">
                          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-xs">
                            {index + 1}
                          </span>
                          {text}
                        </li>
                      ))}
                    </ol>
                    <p className="mt-5 flex items-center gap-2 text-xs leading-5 text-muted-foreground">
                      <ShieldCheck className="size-4 shrink-0" /> No account needed. Keep your
                      pairing code private.
                    </p>
                  </>
                )}
                {step === 2 && (
                  <>
                    <div
                      className="rounded-3xl border border-border bg-card p-4"
                      aria-label="Power controls preview"
                    >
                      <div className="mb-4 flex items-center gap-3">
                        <Monitor className="size-6 text-muted-foreground" />
                        <span>
                          <span className="block text-sm font-semibold">Your PC</span>
                          <span className="block text-xs text-muted-foreground">
                            Controls preview
                          </span>
                        </span>
                      </div>
                      <div className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-medium text-primary-foreground">
                        <Zap className="size-4" /> Wake
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {(["sleep", "lock", "restart", "shutdown"] as const).map((action) => {
                          const { icon: Icon, label } = ACTION_META[action];
                          return (
                            <div
                              key={action}
                              className={`flex h-20 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-background text-xs ${action === "shutdown" || action === "restart" ? "text-destructive" : ""}`}
                            >
                              <Icon className="size-5" />
                              {label}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="mt-4 space-y-3">
                      <Instruction
                        icon={Cloud}
                        title="Local first, relay last"
                        detail="SilentPower tries your local network and discovery before relay fallback. Wake needs the local network and PC support."
                      />
                      <Instruction
                        icon={ShieldCheck}
                        title="Stay in control"
                        detail="Shut down and restart ask for confirmation by default. Swipe actions and event history are available too."
                      />
                    </div>
                  </>
                )}
                {step === 3 && (
                  <>
                    <div className="rounded-3xl border border-border bg-card p-4">
                      <p className="mb-3 text-xs font-medium text-muted-foreground">
                        Quick Settings preview
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {(["wake", "lock"] as const).map((action) => {
                          const { icon: Icon, label } = ACTION_META[action];
                          return (
                            <div
                              key={action}
                              className={`rounded-2xl p-4 ${action === "wake" ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
                            >
                              <Icon className="mb-4 size-5" />
                              <span className="block text-sm font-medium">{label}</span>
                              <span className="text-xs opacity-60">Your PC</span>
                            </div>
                          );
                        })}
                      </div>
                      <p className="mb-3 mt-5 text-xs font-medium text-muted-foreground">
                        Home-screen widget preview
                      </p>
                      <div className="rounded-2xl border border-border bg-background p-3">
                        <p className="text-sm font-medium">Your PC</p>
                        <div className="mt-3 flex items-center justify-around">
                          {(["wake", "sleep", "lock", "restart", "shutdown"] as const).map(
                            (action) => {
                              const Icon = ACTION_META[action].icon;
                              return (
                                <Icon
                                  key={action}
                                  className={`size-5 ${action === "shutdown" || action === "restart" ? "text-destructive" : "text-muted-foreground"}`}
                                  aria-label={ACTION_META[action].label}
                                />
                              );
                            },
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 space-y-3">
                      <Instruction
                        icon={Grid2X2}
                        title="Set up shortcuts in Settings"
                        detail="Pair your PC first, then assign tiles or add a widget. You can change them any time."
                      />
                      <Instruction
                        icon={ShieldCheck}
                        title="Same pairing, same safeguards"
                        detail="Shortcuts use your saved pairing and connection preference. Wake shortcuts send the signal but do not confirm startup."
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          <footer className="shrink-0 border-t border-border px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
            <div
              className="mb-4 flex justify-center gap-1.5"
              aria-label={`Tour progress: ${step + 1} of 4`}
            >
              {STEPS.map((_, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={`h-1.5 rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-300 ${index === step ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/40"}`}
                />
              ))}
            </div>
            <div className="flex gap-3">
              {step > 0 && (
                <Button variant="ghost" className="rounded-xl" onClick={previous}>
                  <ChevronLeft className="size-4" /> Back
                </Button>
              )}
              <Button
                className="h-12 flex-1 rounded-xl"
                onClick={() => {
                  if (step < 3) {
                    setDirection("forward");
                    setStep(step + 1);
                  } else {
                    dismiss();
                    onPair();
                  }
                }}
              >
                {step === 3 ? (
                  <>
                    <QrCode className="size-4" /> Pair your first PC
                  </>
                ) : (
                  <>
                    Next <ChevronRight className="size-4" />
                  </>
                )}
              </Button>
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Instruction({
  icon: Icon,
  title,
  detail,
}: {
  icon: typeof Monitor;
  title: string;
  detail: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary">
        <Icon className="size-4 text-muted-foreground" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}
