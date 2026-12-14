import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  History,
  Lock,
  Moon,
  MoreVertical,
  Plus,
  Power,
  RotateCcw,
  Settings,
  Zap,
} from "lucide-react";
import { WindowsLogo } from "@/components/remote/logos";

type State = "on" | "shutdown" | "off" | "restart" | "sleep" | "lock";

const log: Record<string, string> = {
  shutdown: "POST /power?action=shutdown",
  restart: "POST /power?action=restart",
  sleep: "POST /power?action=sleep",
  lock: "POST /power?action=lock",
  wake: "UDP 255.255.255.255:9 · magic packet",
};

/** Interactive marketing demo: the phone controls a simulated monitor. */
export function LiveDemo() {
  const [state, setState] = useState<State>("on");
  const [view, setView] = useState<"list" | "detail">("detail");
  const [tested, setTested] = useState(false);
  const [line, setLine] = useState<{ text: string; ms: number } | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const fire = (action: keyof typeof log) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setLine({ text: log[action] ?? "", ms: 9 + Math.floor(Math.random() * 14) });
    if (action === "shutdown") {
      setState("shutdown");
      later(() => setState("off"), 520);
    } else if (action === "restart") {
      setState("restart");
      later(() => setState("on"), 2600);
    } else if (action === "wake") {
      setState("restart");
      later(() => setState("on"), 1600);
    } else setState(action as State);
  };

  const isOff = state === "off" || state === "shutdown";
  const asleep = state === "sleep";

  const buttons = [
    { a: "shutdown" as const, label: "Shut Down", icon: Power },
    { a: "restart" as const, label: "Restart", icon: RotateCcw },
    { a: "sleep" as const, label: "Sleep", icon: Moon },
    { a: "lock" as const, label: "Lock", icon: Lock },
  ];

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1fr_300px] lg:gap-16">
      {/* Monitor */}
      <div>
        <div className="relative mx-auto max-w-2xl">
          <div className="rounded-[18px] border border-border bg-card p-2.5 shadow-[0_40px_120px_-40px_rgb(0_0_0/0.9)]">
            <div className="relative aspect-[16/10] overflow-hidden rounded-[10px] bg-background">
              {state !== "off" && (
                <div
                  className={`absolute inset-0 origin-center ${state === "shutdown" ? "animate-collapse" : ""}`}
                >
                  <div
                    className={`absolute inset-0 bg-wallpaper transition-[opacity,filter] duration-[1400ms] ${
                      asleep
                        ? "opacity-0"
                        : state === "restart"
                          ? "opacity-0 duration-300"
                          : "opacity-100"
                    } ${state === "lock" ? "blur-md scale-105" : ""}`}
                  />
                  {state === "lock" && (
                    <div className="absolute inset-0 grid place-items-center text-center text-foreground animate-rise">
                      <div>
                        <p className="text-5xl font-semibold tracking-[-0.04em] tabular-nums sm:text-7xl">
                          9:41
                        </p>
                        <p className="mt-2 text-sm text-foreground/70">Locked from your phone</p>
                      </div>
                    </div>
                  )}
                  {state === "restart" && (
                    <div className="absolute inset-0 grid place-items-center">
                      <span className="size-6 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground/80" />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="mx-auto h-10 w-24 bg-card [clip-path:polygon(18%_0,82%_0,100%_100%,0_100%)]" />
          <div className="mx-auto h-1.5 w-44 rounded-full bg-card" />
          <span
            className={`absolute bottom-[3.6rem] right-6 size-1.5 rounded-full ${
              isOff ? "bg-muted" : asleep ? "bg-amber animate-breathe" : "bg-foreground/80"
            }`}
          />
        </div>
        <div className="mx-auto mt-8 flex h-6 max-w-2xl items-center justify-center gap-3 font-mono text-xs text-muted-foreground">
          {line ? (
            <span key={line.text + line.ms} className="animate-rise">
              <span className="text-success">200</span> {line.text}{" "}
              <span className="text-foreground/40">· {line.ms} ms · LAN</span>
            </span>
          ) : (
            <span>Try the remote →</span>
          )}
        </div>
      </div>

      {/* Phone */}
      <div role="group" aria-label="Demo phone" className="mx-auto w-full max-w-[300px]">
        <div className="rounded-[46px] border border-border bg-card p-2.5 shadow-[0_40px_100px_-30px_rgb(0_0_0/0.9)]">
          <div className="flex aspect-[9/19.5] flex-col overflow-hidden rounded-[38px] bg-background px-4 pt-3">
            <div className="mx-auto mb-5 h-6 w-24 shrink-0 rounded-full bg-background" />
            <div
              role="region"
              aria-label="Phone demo controls"
              tabIndex={0}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3 [scrollbar-width:none]"
            >
              {view === "list" ? (
                <>
                  <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border pb-2.5">
                    <span className="grid size-6 place-items-center rounded-md border border-border bg-background">
                      <Power className="size-3" />
                    </span>
                    <p className="text-[13px] font-semibold tracking-tight">SilentPower</p>
                    <span className="flex gap-2.5 text-muted-foreground">
                      <Plus className="size-4" />
                      <Settings className="size-4" />
                    </span>
                  </div>
                  <div className="mt-3 flex gap-1 text-[10px] font-medium">
                    <span className="rounded-full bg-primary px-2.5 py-1 text-primary-foreground">
                      All 2
                    </span>
                    <span className="rounded-full bg-secondary px-2.5 py-1 text-muted-foreground">
                      Online {isOff ? 0 : 1}
                    </span>
                    <span className="rounded-full bg-secondary px-2.5 py-1 text-muted-foreground">
                      Offline {isOff ? 2 : 1}
                    </span>
                  </div>
                  <div className="mt-3 space-y-2">
                    {[
                      {
                        name: "Studio PC",
                        dot: `${isOff ? "bg-destructive" : asleep ? "bg-amber" : "bg-success"}`,
                        status: isOff ? "Offline" : asleep ? "Asleep" : "Online",
                        seen: isOff ? "1 min ago" : "now",
                        open: true,
                      },
                      {
                        name: "Office",
                        dot: "bg-destructive",
                        status: "Offline",
                        seen: "2 h ago",
                        open: false,
                      },
                    ].map((r) => (
                      <button
                        key={r.name}
                        type="button"
                        onClick={() => r.open && setView("detail")}
                        className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-2xl border border-border bg-card p-2.5 text-left transition-transform active:scale-[0.98]"
                      >
                        <span className="grid size-8 place-items-center rounded-lg bg-secondary">
                          <WindowsLogo className="size-3.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12px] font-semibold">{r.name}</span>
                          <span className="block text-[9px] text-muted-foreground">
                            Last seen {r.seen}
                          </span>
                        </span>
                        <span className="flex items-center gap-1 text-[9px] text-muted-foreground">
                          <span className={`size-1.5 rounded-full ${r.dot}`} />
                          {r.status}
                          <ChevronRight className="size-3" />
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-4 text-center text-[9px] text-muted-foreground">
                    Swipe a PC for quick actions · tap to open
                  </p>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-[1.5rem_minmax(0,1fr)_1.5rem] items-center border-b border-border pb-2.5">
                    <button type="button" aria-label="Back to PCs" onClick={() => setView("list")}>
                      <ChevronLeft className="size-4 text-muted-foreground" />
                    </button>
                    <p className="text-center text-[13px] font-semibold tracking-tight">
                      Studio PC
                    </p>
                    <MoreVertical className="size-4 justify-self-end text-muted-foreground" />
                  </div>
                  <div className="mt-3 rounded-2xl border border-border bg-card p-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-9 place-items-center rounded-xl bg-secondary">
                        <WindowsLogo className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">Studio PC</p>
                        <p className="text-[10px] text-muted-foreground">
                          Windows · last seen {isOff ? "1 min ago" : "now"}
                        </p>
                      </div>
                      <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span
                          className={`size-1.5 rounded-full ${isOff ? "bg-destructive" : asleep ? "bg-amber" : "bg-success"}`}
                        />
                        {isOff ? "Offline" : asleep ? "Asleep" : "Online"}
                      </span>
                    </div>
                  </div>
                  <p className="mb-1.5 mt-4 px-1 text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Controls
                  </p>
                  <div className="rounded-2xl">
                    <button
                      type="button"
                      onClick={() => fire("wake")}
                      disabled={!isOff && !asleep}
                      className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-2xl bg-primary py-3 text-[12px] font-semibold text-primary-foreground transition-[transform,opacity] active:scale-95 disabled:opacity-35"
                    >
                      <Zap className="size-3.5" /> Wake PC
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      {buttons.map((b) => (
                        <button
                          key={b.a}
                          type="button"
                          disabled={isOff}
                          onClick={() => fire(b.a)}
                          className={`flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card py-3.5 text-[11px] font-medium transition-[transform,background-color] active:scale-95 enabled:hover:bg-accent disabled:opacity-35 ${
                            b.a === "shutdown" ? "text-destructive" : ""
                          }`}
                        >
                          <b.icon className="size-4" />
                          {b.label}
                        </button>
                      ))}
                    </div>
                    {line?.text === log["wake"] && (
                      <p role="status" className="mt-2 text-[10px] leading-4 text-muted-foreground">
                        {state === "restart" ? "Waiting for your PC…" : "PC is online"} · simulated
                      </p>
                    )}
                  </div>
                  <p className="mb-1.5 mt-4 px-1 text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Activity
                  </p>
                  <div className="flex items-center gap-2.5 rounded-2xl border border-border bg-card p-3">
                    <History className="size-4 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-medium">View event history</span>
                      <span className="mt-0.5 block text-[9px] text-muted-foreground">
                        Requests and connectivity on this device
                      </span>
                    </span>
                    <ChevronRight className="size-3 text-muted-foreground" />
                  </div>
                  <p className="mb-1.5 mt-4 px-1 text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Connection
                  </p>
                  <div className="rounded-2xl border border-border bg-card p-2.5">
                    <div className="flex justify-between gap-2 text-[10px]">
                      <span className="text-muted-foreground">Remote control</span>
                      <span>{isOff || asleep ? "Unavailable" : "Local network"}</span>
                    </div>
                    <div className="mt-2 flex justify-between gap-2 text-[10px]">
                      <span className="text-muted-foreground">Wake-on-LAN</span>
                      <span>Local network</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTested((value) => !value)}
                      className="mt-3 w-full rounded-xl bg-secondary py-2.5 text-[11px] font-medium"
                    >
                      {tested ? "Hide results" : "Test connection"}
                    </button>
                    {tested && (
                      <p role="status" className="mt-2 text-[10px] leading-4 text-muted-foreground">
                        Simulated check:{" "}
                        {isOff || asleep
                          ? "PC unavailable. Try Wake PC."
                          : "PC reachable on the local network."}{" "}
                        No real commands are sent.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="grid shrink-0 grid-cols-2 rounded-xl border border-border bg-card py-2 text-[9px] text-muted-foreground">
              <button
                type="button"
                onClick={() => setView("list")}
                className="flex flex-col items-center gap-1 text-foreground"
              >
                <WindowsLogo className="size-3.5" />
                PCs
              </button>
              <span className="flex flex-col items-center gap-1">
                <Settings className="size-3.5" />
                Settings
              </span>
            </div>
            <div className="flex h-5 shrink-0 items-center justify-center">
              <div className="h-1 w-24 rounded-full bg-foreground/30" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
