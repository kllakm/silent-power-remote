import { requireAndroidRemote } from "@/lib/android-remote";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  History,
  Info,
  MoreVertical,
  Pencil,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  DropdownMenuSeparator,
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
import { BottomNav } from "@/components/remote/BottomNav";
import { AppBar, Section } from "@/components/remote/AppBar";
import { StatusPill } from "@/components/remote/PCRow";
import { PCLogo } from "@/components/remote/logos";
import { ACTION_META, runAction, tapFeedback } from "@/components/remote/actions";
import { useStatuses } from "@/components/remote/use-statuses";
import { useRemoteSettings } from "@/components/remote/use-settings";
import { loadPCs, savePCs, type PairedPC, type PowerAction } from "@/lib/pcs";
import { formatLastSeen, needsConfirm, type QuickAction } from "@/lib/settings";
import { validCommandKey } from "@/lib/command-auth";
import { ConnectionDiagnostics } from "@/components/remote/ConnectionDiagnostics";
import { WakeFeedback, useWakeStatus } from "@/components/remote/WakeFeedback";
import { clearActivity } from "@/lib/activity";

export const Route = createFileRoute("/app_/pc/$id")({
  beforeLoad: requireAndroidRemote,
  head: () => ({
    meta: [
      { title: "PC | SilentPower" },
      {
        name: "description",
        content: "Status, controls and connection details for one paired PC.",
      },
      { property: "og:title", content: "PC controls | SilentPower" },
      {
        property: "og:description",
        content: "Status, controls and connection details for one paired PC.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PCDetail,
});

const GRID: PowerAction[] = ["shutdown", "restart", "sleep", "lock"];

function PCDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [pc, setPc] = useState<PairedPC | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Exclude<QuickAction, "none"> | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { settings, native } = useRemoteSettings();
  const { status, lastSeen } = useStatuses(pc ? [pc] : []);
  const wake = useWakeStatus(id);

  useEffect(() => setPc(loadPCs().find((p) => p.id === id) ?? null), [id]);

  if (pc === undefined) return <AppBar title="" back />;
  if (pc === null)
    return (
      <div className="remote-app min-h-dvh">
        <AppBar title="Not found" back />
        <p className="px-6 py-16 text-center text-sm text-muted-foreground">
          This PC isn't paired on this device.{" "}
          <Link to="/app" className="text-link">
            Back to your PCs
          </Link>
        </p>
      </div>
    );

  const conn = status[pc.id];
  const go = async (action: Exclude<QuickAction, "none">) => {
    void tapFeedback(settings.haptics);
    if (needsConfirm(action, settings) && confirm !== action) return setConfirm(action);
    setConfirm(null);
    setBusy(true);
    await runAction(pc, action, native);
    setBusy(false);
  };

  const save = (next: PairedPC) => {
    savePCs(loadPCs().map((p) => (p.id === next.id ? next : p)));
    setPc(next);
  };

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Couldn't copy.");
    }
  };

  const info: [string, string][] = [
    ["IP address", pc.ip],
    ["Port", String(pc.port)],
    ["MAC address", pc.mac || "Not set"],
    ["PC ID", pc.id],
  ];

  return (
    <div className="remote-app min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <AppBar
        title={pc.name}
        back
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="rounded-full"
                aria-label="More options"
              >
                <MoreVertical className="size-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="remote-menu" sideOffset={8}>
              <DropdownMenuItem onSelect={() => setRenaming(true)}>
                <Pencil /> Rename
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onSelect={() => setRemoving(true)}>
                <Trash2 /> Remove PC
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <main className="mx-auto max-w-xl px-4 pb-28">
        <div className="mt-5 flex items-center gap-4 rounded-2xl border border-border bg-card p-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-secondary">
            <PCLogo os={pc.os} className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold">{pc.name}</p>
            <p className="text-[11px] text-muted-foreground">
              {pc.os === "linux" ? "Linux" : "Windows"} · last seen{" "}
              {formatLastSeen(lastSeen[pc.id]).toLowerCase()}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <StatusPill conn={conn} />
            <p className="mt-1 text-[10px] text-muted-foreground">
              {conn?.online
                ? conn.mode === "lan"
                  ? "Local network"
                  : "Cloud relay"
                : "Unavailable"}
            </p>
          </div>
        </div>

        {!validCommandKey(pc.commandKey) && (
          <section className="mt-4 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-5 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Security update needed</h2>
            </div>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
              <li>
                Install the latest SilentPower agent on this PC over the current version. Do not
                uninstall or reset pairing.
              </li>
              <li>On the PC, choose Pair a Phone, then scan its new QR code here.</li>
            </ol>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              This keeps the same PC, settings, Quick Settings tiles and widgets. The fresh key
              prevents the relay from creating commands.
            </p>
            <Button asChild className="mt-4 w-full rounded-xl">
              <Link to="/app" search={{ scan: true }}>
                Scan upgrade QR
              </Link>
            </Button>
          </section>
        )}

        <section aria-label="Controls" className="mt-4">
          <Button
            variant={native ? "default" : "secondary"}
            className="mb-3 h-14 w-full rounded-xl text-[15px]"
            disabled={busy || wake?.phase === "sending" || wake?.phase === "waiting"}
            onClick={() => go("wake")}
          >
            <ACTION_META.wake.icon /> Wake PC
            {!native && (
              <span className="text-xs font-normal text-muted-foreground">· Android app only</span>
            )}
          </Button>
          <WakeFeedback id={pc.id} />
          <div className="grid grid-cols-2 gap-2.5">
            {GRID.map((a) => {
              const m = ACTION_META[a];
              return (
                <Button
                  key={a}
                  variant="secondary"
                  disabled={busy}
                  onClick={() => go(a)}
                  className={`h-[92px] flex-col gap-1.5 rounded-2xl border border-border bg-card text-[13px] font-medium ${a === "shutdown" ? "text-destructive" : ""}`}
                >
                  <m.icon className="size-6" />
                  {m.label}
                </Button>
              );
            })}
          </div>
        </section>

        <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
          <Link
            to="/app/pc/$id/activity"
            params={{ id: pc.id }}
            className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-secondary/60"
          >
            <History className="size-5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">View event history</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Requests and connectivity saved on this device
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </div>

        <Section title="Connection">
          <Row
            label="Remote control"
            value={
              conn?.online ? (conn.mode === "lan" ? "Local network" : "Cloud relay") : "Unavailable"
            }
          />
          <Row
            label="Wake-on-LAN"
            value={native ? (pc.mac ? "Local network" : "Needs MAC address") : "Android app only"}
          />
          <ConnectionDiagnostics pc={pc} />
        </Section>

        <details
          className="group mt-4 scroll-mt-20 scroll-mb-28 overflow-hidden rounded-2xl border border-border bg-card"
          onToggle={(event) => {
            if (!event.currentTarget.open) return;
            event.currentTarget.scrollIntoView({
              block: "nearest",
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "instant"
                : "smooth",
            });
          }}
        >
          <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 text-sm font-medium">
            <Info className="size-5 text-muted-foreground" />
            Technical information
            <ChevronDown aria-hidden="true" className="ml-auto size-4 shrink-0 text-muted-foreground group-open:rotate-180 motion-safe:transition-transform" />
          </summary>
          {info.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3 last:border-0"
            >
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="truncate font-mono text-sm">{value}</p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Copy ${label}`}
                onClick={() => copy(label, value)}
              >
                <Copy className="size-4" />
              </Button>
            </div>
          ))}
        </details>
      </main>
      <BottomNav active="pcs" />

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent className="remote-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm && ACTION_META[confirm].label} {pc.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>Unsaved work on the PC may be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirm && go(confirm)}>
              {confirm && ACTION_META[confirm].label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={removing} onOpenChange={setRemoving}>
        <AlertDialogContent className="remote-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {pc.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              You'll need to scan its QR code again to control it from this device.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void clearActivity(pc.id);
                savePCs(loadPCs().filter((p) => p.id !== pc.id));
                navigate({ to: "/app" });
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent className="remote-dialog">
          <DialogHeader>
            <DialogTitle>Rename PC</DialogTitle>
            <DialogDescription>Choose a name for this PC on this device.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
              if (name) save({ ...pc, name });
              setRenaming(false);
            }}
          >
            <Input name="name" defaultValue={pc.name} aria-label="PC name" autoFocus />
            <Button type="submit">Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
