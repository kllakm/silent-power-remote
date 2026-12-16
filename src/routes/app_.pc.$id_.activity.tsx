import { requireAndroidRemote } from "@/lib/android-remote";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleHelp, Clock3, History, Trash2, XCircle, Zap } from "lucide-react";
import { toast } from "sonner";
import { AppBar } from "@/components/remote/AppBar";
import { Button } from "@/components/ui/button";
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
import {
  activityText,
  clearActivity,
  loadActivity,
  subscribeActivity,
  type ActivityEvent,
} from "@/lib/activity";
import { loadPCs, type PairedPC } from "@/lib/pcs";

export const Route = createFileRoute("/app_/pc/$id_/activity")({
  beforeLoad: requireAndroidRemote,
  head: () => ({
    meta: [
      { title: "Event history | SilentPower" },
      {
        name: "description",
        content:
          "Recent requests and confirmed connectivity for one paired PC, stored on this device.",
      },
      { property: "og:title", content: "PC event history | SilentPower" },
      {
        property: "og:description",
        content:
          "Review recent requests and connectivity without confusing acceptance with completion.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ActivityPage,
});

const icons = {
  request_accepted: CheckCircle2,
  request_forwarded: CheckCircle2,
  request_rejected: XCircle,
  request_unconfirmed: CircleHelp,
  wake_sent: Zap,
  wake_failed: XCircle,
  reachable: CheckCircle2,
  startup_unconfirmed: Clock3,
};

function ActivityPage() {
  const { id } = Route.useParams();
  const [pc, setPc] = useState<PairedPC | null | undefined>(undefined);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const refresh = useCallback(async () => {
    setEvents(await loadActivity(id));
    setLoaded(true);
  }, [id]);

  useEffect(() => {
    setPc(loadPCs().find((saved) => saved.id === id) ?? null);
    void refresh();
    return subscribeActivity(() => {
      void refresh();
    });
  }, [id, refresh]);

  const clear = async () => {
    setClearing(true);
    try {
      await clearActivity(id);
      setConfirmClear(false);
      await refresh();
      toast.success("Event history cleared");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't clear event history.");
    } finally {
      setClearing(false);
    }
  };

  if (pc === undefined) return <AppBar title="Event history" back pcId={id} />;
  if (pc === null)
    return (
      <div className="remote-app min-h-dvh">
        <AppBar title="Event history" back />
        <p className="px-6 py-16 text-center text-sm text-muted-foreground">
          This PC isn't paired on this device.{" "}
          <Link to="/app" className="text-link">
            Back to your PCs
          </Link>
        </p>
      </div>
    );

  return (
    <div className="remote-app min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <AppBar
        title="Event history"
        back
        pcId={id}
        actions={
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label="Clear event history"
            disabled={events.length === 0 || clearing}
            onClick={() => setConfirmClear(true)}
          >
            <Trash2 className="size-5" />
          </Button>
        }
      />
      <main className="mx-auto max-w-xl px-4 pb-10">
        <div className="mt-5">
          <h2 className="text-lg font-semibold tracking-tight">{pc.name}</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Recent activity from this app, Quick Settings and widgets. Stored only on this device.
            Accepted requests and confirmed connectivity do not prove that a power action completed.
          </p>
        </div>

        {!loaded ? (
          <p className="py-16 text-center text-sm text-muted-foreground">Loading event history…</p>
        ) : events.length === 0 ? (
          <div className="grid place-items-center px-6 py-20 text-center">
            <History className="size-8 text-muted-foreground" />
            <h2 className="mt-4 text-base font-semibold">No activity yet</h2>
            <p className="mt-2 max-w-xs text-sm leading-6 text-muted-foreground">
              Requests and Wake connectivity results for {pc.name} will appear here.
            </p>
          </div>
        ) : (
          <ol
            className="mt-6 overflow-hidden rounded-2xl border border-border bg-card"
            aria-label={`Recent activity for ${pc.name}`}
          >
            {events.map((event) => {
              const Icon = icons[event.kind];
              const text = activityText(event);
              const date = new Date(event.at);
              const failed = event.kind === "request_rejected" || event.kind === "wake_failed";
              return (
                <li
                  key={event.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 border-b border-border p-4 last:border-0"
                >
                  <Icon
                    className={`mt-0.5 size-5 ${failed ? "text-destructive" : event.kind === "reachable" ? "text-success" : "text-muted-foreground"}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <h3 className="text-sm font-medium">{text.title}</h3>
                      <time
                        className="shrink-0 text-xs text-muted-foreground"
                        dateTime={date.toISOString()}
                        title={date.toLocaleString()}
                      >
                        {new Intl.DateTimeFormat(undefined, {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        }).format(date)}
                      </time>
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{text.detail}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </main>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent className="remote-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Clear event history?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes {pc.name}'s recent activity from this device. It does not affect pairing
              or the PC's own event history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={clearing}
              onClick={(event) => {
                event.preventDefault();
                void clear();
              }}
            >
              {clearing ? "Clearing…" : "Clear history"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
