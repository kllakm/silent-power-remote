import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, CircleHelp, Minus, Wifi, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { testConnection, type ConnectionCheck } from "@/lib/connection-check";
import type { PairedPC } from "@/lib/pcs";
import { recordActivity } from "@/lib/activity";

const icons = { passed: Check, warning: CircleHelp, failed: X, skipped: Minus };
const labels = {
  passed: "Confirmed",
  warning: "Check needed",
  failed: "Not confirmed",
  skipped: "Not tested",
};

export function ConnectionDiagnostics({ pc }: { pc: PairedPC }) {
  const [checks, setChecks] = useState<ConnectionCheck[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setChecks(null);
    setChecking(false);
    setError("");
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [pc.id, pc.ip, pc.port, pc.commandKey, pc.mac]);

  const run = async () => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setChecking(true);
    setChecks(null);
    setError("");
    try {
      const result = await testConnection(pc, controller.signal);
      if (!controller.signal.aborted) {
        setChecks(result);
        const local = result.find(
          (check) => check.label === "Local network" && check.state === "passed",
        );
        const cloud = result.find(
          (check) => check.label === "Cloud relay" && check.state === "passed",
        );
        if (local || cloud)
          await recordActivity(pc, {
            action: "wake",
            kind: "reachable",
            source: "app",
            via: local ? "lan" : "cloud",
          });
      }
    } catch {
      if (!controller.signal.aborted) setError("Couldn't complete the check. Please try again.");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setChecking(false);
      }
    }
  };

  return (
    <div className="border-t border-border">
      <div className="flex gap-2">
        <Button
          variant="secondary"
          className="h-16 flex-1 justify-start gap-3 rounded-none bg-card px-4 shadow-none"
          disabled={checking}
          onClick={() => void run()}
        >
          <Wifi className="size-5 text-muted-foreground" />
          <span className="flex-1 text-left">
            {checking ? "Testing connection…" : "Test connection"}
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Button>
        {checking && (
          <Button
            variant="ghost"
            className="h-11"
            onClick={() => {
              active.current?.abort();
              active.current = null;
              setChecking(false);
              setError("Connection check cancelled. No power commands were sent.");
            }}
          >
            Cancel
          </Button>
        )}
      </div>
      <div aria-live="polite" aria-atomic="true" className="px-4">
        {checking && (
          <p className="mt-3 text-xs text-muted-foreground">Checking available connection paths…</p>
        )}
        {error && <p className="mt-3 text-xs text-muted-foreground">{error}</p>}
      </div>
      {checks && (
        <div className="space-y-4 p-4" aria-label="Connection test results" role="region">
          <p className="text-xs leading-5 text-muted-foreground">
            Read-only results from this check. Reachability is not a guarantee that a power command
            will be accepted.
          </p>
          {checks.map((check) => {
            const Icon = icons[check.state];
            return (
              <div
                key={check.label}
                className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3"
              >
                <Icon
                  className={`mt-0.5 size-4 ${check.state === "passed" ? "text-success" : "text-muted-foreground"}`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {check.label}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      · {labels[check.state]}
                    </span>
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{check.detail}</p>
                </div>
              </div>
            );
          })}
          <Button variant="ghost" className="h-11 w-full" onClick={() => setChecks(null)}>
            Hide results
          </Button>
        </div>
      )}
    </div>
  );
}
