import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Coffee, Lock, Moon, Plus, Power, QrCode, RotateCcw, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import {
  DEFAULT_PORT,
  loadPCs,
  normalizeMac,
  pcFromParams,
  pcFromQrText,
  ping,
  savePCs,
  sendPower,
  upsertPC,
  type PairedPC,
  type PingResult,
  type PowerAction,
} from "@/lib/pcs";
import { isNative, sendWakeOnLan } from "@/lib/wol";
import { DONATE_URL } from "@/config/links";

export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: "Remote — SilentPower" },
      { name: "description", content: "Control your paired Windows PCs: shut down, restart, sleep, lock and wake." },
      { property: "og:title", content: "SilentPower Remote" },
      { property: "og:description", content: "Your PC power controls, on your phone." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

const actions: { action: PowerAction; label: string; icon: typeof Power; confirm: boolean }[] = [
  { action: "shutdown", label: "Shut Down", icon: Power, confirm: true },
  { action: "restart", label: "Restart", icon: RotateCcw, confirm: true },
  { action: "sleep", label: "Sleep", icon: Moon, confirm: false },
  { action: "lock", label: "Lock", icon: Lock, confirm: false },
];

function Dashboard() {
  const [pcs, setPcs] = useState<PairedPC[]>([]);
  const [native, setNative] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const addPC = useCallback((pc: PairedPC) => {
    const next = upsertPC(loadPCs(), pc);
    savePCs(next);
    setPcs(next);
    toast.success(`Paired with ${pc.name}`);
  }, []);

  useEffect(() => {
    setPcs(loadPCs());
    isNative().then(setNative);
    const params = new URLSearchParams(window.location.search);
    if (params.get("id") && params.get("token")) {
      const pc = pcFromParams(params);
      if (pc) addPC(pc);
      else toast.error("That pairing link is missing the PC's address.");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [addPC]);

  const removePC = (id: string) => {
    const next = loadPCs().filter((p) => p.id !== id);
    savePCs(next);
    setPcs(next);
  };

  const donate = async () => {
    try {
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: DONATE_URL });
    } catch {
      toast.error("Couldn't open your browser. Please try again.");
    }
  };

  return (
    <div className="safe-area min-h-screen">
      <div className="mx-auto max-w-xl px-4 pb-10">
        <header className="flex items-center justify-between py-5">
          <h1 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
            <Power className="size-4" strokeWidth={2.5} />
            Remote
          </h1>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setManualOpen(true)}>
              <Plus /> Manual
            </Button>
            <Button size="sm" className="rounded-full" onClick={() => setScanOpen(true)}>
              <QrCode /> Scan QR
            </Button>
          </div>
        </header>

        {pcs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <QrCode className="mx-auto size-10 text-muted-foreground" />
            <h2 className="mt-4 font-semibold">No PCs paired yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">Install the Windows service, then scan the QR code it shows.</p>
            <Button className="mt-6" onClick={() => setScanOpen(true)}>
              <QrCode /> Scan QR code
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {pcs.map((pc) => (
              <PCCard key={pc.id} pc={pc} native={native} onRemove={() => removePC(pc.id)} />
            ))}
          </div>
        )}

        <footer className="mt-10 flex justify-center">
          {native ? (
            <Button variant="ghost" className="rounded-full text-muted-foreground" onClick={donate}>
              <Coffee /> Buy me a coffee
            </Button>
          ) : (
            <Link to="/" hash="download" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-3" /> Get the Windows service & Android app
            </Link>
          )}
        </footer>
      </div>

      <Dialog open={scanOpen} onOpenChange={setScanOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Scan pairing code</DialogTitle>
            <DialogDescription>Point your camera at the QR code shown on your PC.</DialogDescription>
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
    </div>
  );
}

function PCCard({ pc, native, onRemove }: { pc: PairedPC; native: boolean; onRemove: () => void }) {
  const [conn, setConn] = useState<PingResult | null>(null);
  const online = conn?.online ?? null;
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<PowerAction | null>(null);
  const [wakeInfo, setWakeInfo] = useState(false);

  useEffect(() => {
    let alive = true;
    const check = () => ping(pc).then((r) => alive && setConn(r));
    check();
    const t = setInterval(check, 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [pc]);

  const run = async (action: PowerAction) => {
    setBusy(action);
    try {
      const via = await sendPower(pc, action);
      toast.success(`${actions.find((a) => a.action === action)?.label} sent to ${pc.name}${via === "cloud" ? " via Cloud" : ""}`);
    } catch (e) {
      toast.error(e instanceof Error && e.message !== "Failed to fetch" ? e.message : `Couldn't reach ${pc.name}.`);
    } finally {
      setBusy(null);
    }
  };

  const wake = async () => {
    if (!native) return setWakeInfo(true);
    setBusy("wake");
    try {
      await sendWakeOnLan(pc.mac);
      toast.success(`Wake signal sent to ${pc.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send the wake signal.");
    } finally {
      setBusy(null);
    }
  };

  const status = online === null ? "Checking…" : online ? "Online" : "Offline";
  const confirmLabel = actions.find((a) => a.action === confirm)?.label ?? "";

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{pc.name}</h2>
          <p className="truncate font-mono text-xs text-muted-foreground">
            {pc.ip}:{pc.port}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {online && conn && (
            <span className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {conn.mode === "lan" ? "LAN" : "Cloud"}
            </span>
          )}
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={`size-2 rounded-full ${online ? "bg-success" : online === false ? "bg-destructive" : "bg-muted-foreground"}`}
            />
            {status}
          </span>
          <Button size="icon" variant="ghost" aria-label={`Remove ${pc.name}`} onClick={onRemove}>
            <Trash2 />
          </Button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        {actions.map((a) => (
          <Button
            key={a.action}
            variant="secondary"
            className={`h-[72px] flex-col gap-1.5 rounded-xl text-[13px] font-medium ${a.action === "shutdown" ? "text-destructive" : ""}`}
            disabled={busy !== null}
            onClick={() => (a.confirm ? setConfirm(a.action) : run(a.action))}
          >
            <a.icon className="size-5" />
            {a.label}
          </Button>
        ))}
      </div>
      <Button className="mt-3 h-12 w-full rounded-xl text-[15px]" disabled={busy !== null} onClick={wake}>
        <Zap /> Wake PC
      </Button>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmLabel} {pc.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>Unsaved work on the PC may be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirm) run(confirm);
                setConfirm(null);
              }}
            >
              {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={wakeInfo} onOpenChange={setWakeInfo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Wake needs the Android app</DialogTitle>
            <DialogDescription>
              Turning a PC on requires sending a "magic packet" across your Wi-Fi, which web browsers can't do. Install the Android app to
              wake {pc.name}.
            </DialogDescription>
          </DialogHeader>
          <Button asChild>
            <Link to="/" hash="download">
              Get the Android app
            </Link>
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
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
    if (!ip || !token) {
      toast.error("IP address and token are required.");
      return;
    }
    const port = Number(get("port")) || DEFAULT_PORT;
    onSave({ id: get("id") || `${ip}:${port}`, name: get("name") || ip, ip, port, token, mac: normalizeMac(get("mac")) });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pair manually</DialogTitle>
          <DialogDescription>Find these details in C:\ProgramData\SilentPowerAgent\config.json on your PC.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          {[
            { n: "name", l: "PC name", p: "Living room PC" },
            { n: "ip", l: "IP address", p: "192.168.1.20" },
            { n: "port", l: "Port", p: String(DEFAULT_PORT) },
            { n: "token", l: "Token", p: "" },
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
