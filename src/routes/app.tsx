import { requireAndroidRemote } from "@/lib/android-remote";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Coffee, Keyboard, Plus, QrCode, ShieldAlert } from "lucide-react";
import { DONATE_URL } from "@/config/links";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { QrScanner } from "@/components/remote/QrScanner";
import { BottomNav } from "@/components/remote/BottomNav";
import { FirstLaunchTour } from "@/components/remote/FirstLaunchTour";
import { shouldShowTour } from "@/lib/tour";
import { AppBar } from "@/components/remote/AppBar";
import { UpdateBanner } from "@/components/remote/UpdateBanner";
import { PCRow } from "@/components/remote/PCRow";
import { ACTION_META, runAction, tapFeedback } from "@/components/remote/actions";
import { useStatuses } from "@/components/remote/use-statuses";
import { useRemoteSettings } from "@/components/remote/use-settings";
import {
  DEFAULT_PORT,
  loadPCs,
  normalizeMac,
  pcFromParams,
  pcFromQrText,
  savePCs,
  upsertPC,
  type PairedPC,
} from "@/lib/pcs";
import { needsConfirm, type QuickAction } from "@/lib/settings";
import { validCommandKey } from "@/lib/command-auth";

type Filter = "all" | "online" | "offline";
const FILTERS: Filter[] = ["all", "online", "offline"];

export const Route = createFileRoute("/app")({
  beforeLoad: requireAndroidRemote,
  validateSearch: (search: Record<string, unknown>): { filter?: Filter; scan?: boolean } => {
    const f = search["filter"];
    return {
      ...(f === "online" || f === "offline" ? { filter: f } : {}),
      ...(search["scan"] === true || search["scan"] === "1" || search["scan"] === "true"
        ? { scan: true }
        : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Remote | SilentPower" },
      {
        name: "description",
        content:
          "Control your paired Windows and Linux PCs: shut down, restart, sleep, lock and wake.",
      },
      { property: "og:title", content: "SilentPower Remote" },
      { property: "og:description", content: "Your PC power controls, on your phone." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const search = Route.useSearch();
  const filter = search.filter ?? "all";
  const [pcs, setPcs] = useState<PairedPC[]>([]);
  const [scanOpen, setScanOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [pending, setPending] = useState<{
    pc: PairedPC;
    action: Exclude<QuickAction, "none">;
  } | null>(null);
  const { settings, native } = useRemoteSettings();
  const { status, lastSeen } = useStatuses(pcs);

  const addPC = useCallback((pc: PairedPC) => {
    const previous = loadPCs().find((saved) => saved.id === pc.id);
    const next = upsertPC(loadPCs(), pc);
    savePCs(next);
    setPcs(next);
    toast.success(
      previous && !validCommandKey(previous.commandKey) && validCommandKey(pc.commandKey)
        ? `Security update complete for ${pc.name}`
        : `Paired with ${pc.name}`,
    );
  }, []);

  useEffect(() => {
    setPcs(loadPCs());
    const params = new URLSearchParams(window.location.search);
    if (params.get("id") && params.get("token")) {
      const pc = pcFromParams(params, new URLSearchParams(window.location.hash.replace(/^#/, "")));
      if (pc) addPC(pc);
      else toast.error("That pairing link is missing the PC's address.");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [addPC]);

  useEffect(() => {
    if (search.scan) setScanOpen(true);
  }, [search.scan]);

  useEffect(() => {
    if (!search.scan && shouldShowTour(native, loadPCs().length)) setTourOpen(true);
  }, [native, search.scan]);

  const donate = async () => {
    try {
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: DONATE_URL });
    } catch {
      toast.error("Couldn't open your browser. Please try again.");
    }
  };

  const swiped = (pc: PairedPC, action: Exclude<QuickAction, "none">) => {
    void tapFeedback(settings.haptics);
    if (needsConfirm(action, settings)) setPending({ pc, action });
    else void runAction(pc, action, native);
  };

  const securityUpdates = pcs.filter((pc) => !validCommandKey(pc.commandKey));
  const shown = pcs.filter((pc) => {
    if (filter === "all") return true;
    const online = status[pc.id]?.online === true;
    return filter === "online" ? online : !online;
  });
  const count = (f: Filter) =>
    f === "all"
      ? pcs.length
      : pcs.filter((p) => (status[p.id]?.online === true) === (f === "online")).length;

  return (
    <div className="remote-app min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <AppBar
        title="SilentPower"
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="rounded-full" aria-label="Add a PC">
                  <Plus className="size-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="remote-menu" sideOffset={8}>
                <DropdownMenuItem onSelect={() => setScanOpen(true)}>
                  <QrCode /> Scan QR code
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setManualOpen(true)}>
                  <Keyboard /> Enter details manually
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <main className="mx-auto max-w-xl px-4 pb-28">
        <UpdateBanner />
        {pcs.length > 0 && (
          <h2 className="mt-5 text-sm font-medium text-muted-foreground">Your PCs</h2>
        )}
        {securityUpdates.length > 0 && (
          <Link
            to="/app/pc/$id"
            params={{ id: securityUpdates[0]!.id }}
            className="mt-4 flex items-start gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <span>
              <span className="block text-sm font-medium">Finish your PC security update</span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                Reinstall over the PC agent, then scan its new QR. Your pairing and shortcuts stay
                intact.
              </span>
            </span>
          </Link>
        )}
        {pcs.length > 0 && (
          <nav className="mt-4 flex gap-1.5" aria-label="Filter PCs">
            {FILTERS.map((f) => (
              <Link
                key={f}
                to="/app"
                search={f === "all" ? {} : { filter: f }}
                replace
                aria-current={filter === f ? "page" : undefined}
                className={`inline-flex min-h-10 items-center gap-1 rounded-full px-3.5 py-2 text-[13px] font-medium capitalize transition-colors ${
                  filter === f
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                {f} <span className="text-inherit">{count(f)}</span>
              </Link>
            ))}
          </nav>
        )}

        {pcs.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-border p-10 text-center">
            <QrCode className="mx-auto size-10 text-muted-foreground" />
            <h2 className="mt-4 font-semibold">No PCs paired yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Install the Windows or Linux service, then scan its QR code.
            </p>
            <Button className="mt-6 rounded-full" onClick={() => setScanOpen(true)}>
              <QrCode /> Scan QR code
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {shown.map((pc) => (
              <PCRow
                key={pc.id}
                pc={pc}
                conn={status[pc.id]}
                lastSeen={lastSeen[pc.id]}
                swipe={
                  settings.swipeEnabled
                    ? {
                        left: webSafe(settings.swipeLeft, native),
                        right: webSafe(settings.swipeRight, native),
                      }
                    : null
                }
                onSwipe={(a) => swiped(pc, a)}
              />
            ))}
            {shown.length === 0 && (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No {filter} PCs right now.
              </p>
            )}
            <Button
              variant="ghost"
              onClick={() => setScanOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border py-4 text-sm text-muted-foreground hover:text-foreground"
            >
              <Plus className="size-4" /> Add PC
            </Button>
            {settings.swipeEnabled && (
              <p className="pt-2 text-center text-xs text-muted-foreground">
                Tip: swipe a PC right to {labelOf(webSafe(settings.swipeRight, native))}, left to{" "}
                {labelOf(webSafe(settings.swipeLeft, native))}.
              </p>
            )}
          </div>
        )}

        {native && (
          <footer className="mt-10 flex justify-center">
            <Button variant="ghost" className="rounded-full text-muted-foreground" onClick={donate}>
              <Coffee /> Buy me a coffee
            </Button>
          </footer>
        )}
      </main>

      <BottomNav active="pcs" />

      <FirstLaunchTour open={tourOpen} onClose={() => setTourOpen(false)} onPair={() => setScanOpen(true)} />

      <Dialog open={scanOpen} onOpenChange={setScanOpen}>
        <DialogContent className="remote-dialog">
          <DialogHeader>
            <DialogTitle>Scan pairing code</DialogTitle>
            <DialogDescription>
              Point your camera at the QR code shown on your PC.
            </DialogDescription>
          </DialogHeader>
          {scanOpen && (
            <QrScanner
              onResult={(text) => {
                const pc = pcFromQrText(text);
                if (pc) {
                  addPC(pc);
                  setScanOpen(false);
                } else toast.error("That QR code isn't a SilentPower pairing code.");
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ManualPairDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        onSave={(pc) => {
          addPC(pc);
          setManualOpen(false);
        }}
      />

      <AlertDialog open={pending !== null} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent className="remote-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending && ACTION_META[pending.action].label} {pending?.pc.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>Unsaved work on the PC may be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pending) void runAction(pending.pc, pending.action, native);
                setPending(null);
              }}
            >
              {pending && ACTION_META[pending.action].label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Waking needs the Android app, so browsers treat a wake swipe as off. */
function webSafe(a: QuickAction, native: boolean): QuickAction {
  return a === "wake" && !native ? "none" : a;
}

function labelOf(a: QuickAction) {
  return a === "none" ? "do nothing" : ACTION_META[a].label.toLowerCase();
}

function ManualPairDialog({
  open,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSave: (pc: PairedPC) => void;
}) {
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const ip = get("ip");
    const token = get("token");
    const commandKey = get("commandKey");
    if (!ip || !token) {
      toast.error("IP address and token are required.");
      return;
    }
    if (commandKey && !validCommandKey(commandKey)) {
      toast.error("The command key must be 64 hexadecimal characters.");
      return;
    }
    const port = Number(get("port")) || DEFAULT_PORT;
    onSave({
      id: get("id") || `${ip}:${port}`,
      name: get("name") || ip,
      ip,
      port,
      token,
      mac: normalizeMac(get("mac")),
      os: get("os") === "linux" ? "linux" : "windows",
      ...(commandKey ? { commandKey } : {}),
    });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="remote-dialog">
        <DialogHeader>
          <DialogTitle>Pair manually</DialogTitle>
          <DialogDescription>
            Find these details in the PC service config: Windows uses
            C:\ProgramData\SilentPowerAgent\config.json; Linux uses
            /var/lib/silentpower/config.json.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="m-os">Operating system</Label>
            <Select name="os" defaultValue="windows">
              <SelectTrigger id="m-os" className="h-12">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="remote-menu">
                <SelectItem value="windows">Windows</SelectItem>
                <SelectItem value="linux">Linux</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {[
            { n: "name", l: "PC name", p: "Living room PC" },
            { n: "ip", l: "IP address", p: "192.168.1.20" },
            { n: "port", l: "Port", p: String(DEFAULT_PORT) },
            { n: "token", l: "Token", p: "" },
            { n: "commandKey", l: "Command key (command_key in config)", p: "" },
            { n: "mac", l: "MAC address (for Wake)", p: "AA:BB:CC:DD:EE:FF" },
            { n: "id", l: "PC id (optional)", p: "" },
          ].map((x) => (
            <div key={x.n} className="grid gap-1.5">
              <Label htmlFor={`m-${x.n}`}>{x.l}</Label>
              <Input id={`m-${x.n}`} name={x.n} placeholder={x.p} autoComplete="off" />
            </div>
          ))}
          <Button type="submit" className="mt-2">
            Save PC
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
