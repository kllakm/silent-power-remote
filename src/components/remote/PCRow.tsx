import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import type { PairedPC, PingResult } from "@/lib/pcs";
import { formatLastSeen, type QuickAction } from "@/lib/settings";
import { ACTION_META } from "./actions";
import { PCLogo } from "./logos";

const THRESHOLD = 96;

export function StatusPill({ conn }: { conn: PingResult | undefined }) {
  const online = conn?.online;
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      <span className={`size-2 rounded-full ${online ? "bg-success" : online === false ? "bg-destructive" : "bg-muted-foreground"}`} />
      {online === undefined ? "Checking…" : online ? "Online" : "Offline"}
    </span>
  );
}

/** A PC card: tap to open, swipe left or right to run the chosen quick action. */
export function PCRow({
  pc,
  conn,
  lastSeen,
  swipe,
  onSwipe,
}: {
  pc: PairedPC;
  conn: PingResult | undefined;
  lastSeen: number | undefined;
  swipe: { left: QuickAction; right: QuickAction } | null;
  onSwipe: (action: Exclude<QuickAction, "none">) => void;
}) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragging = useRef(false);

  const right = swipe && swipe.right !== "none" ? swipe.right : null;
  const left = swipe && swipe.left !== "none" ? swipe.left : null;

  const down = (e: PointerEvent) => {
    if (!swipe) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    dragging.current = false;
  };
  const move = (e: PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const x = e.clientX - s.x;
    if (!dragging.current) {
      if (Math.abs(e.clientY - s.y) > 10) return void (start.current = null);
      if (Math.abs(x) < 8) return;
      dragging.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(s.id);
    }
    if ((x > 0 && !right) || (x < 0 && !left)) return setDx(0);
    setDx(Math.max(-160, Math.min(160, x)));
  };
  const up = () => {
    if (dx >= THRESHOLD && right) onSwipe(right);
    else if (dx <= -THRESHOLD && left) onSwipe(left);
    start.current = null;
    setDx(0);
  };

  const reveal = dx > 0 ? right : dx < 0 ? left : null;
  const meta = reveal ? ACTION_META[reveal] : null;
  const armed = Math.abs(dx) >= THRESHOLD;
  const danger = reveal === "shutdown" || reveal === "restart";

  return (
    <div className="relative overflow-hidden rounded-2xl">
      {meta && (
        <div
          className={`absolute inset-0 flex items-center px-6 text-sm font-medium transition-colors ${dx > 0 ? "justify-start" : "justify-end"} ${
            armed ? (danger ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground") : "bg-secondary text-muted-foreground"
          }`}
        >
          <meta.icon className="size-5" />
          <span className="ml-2">{meta.label}</span>
        </div>
      )}
      <Link
        to="/app/pc/$id"
        params={{ id: pc.id }}
        draggable={false}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={(e) => dragging.current && e.preventDefault()}
        style={{ transform: `translateX(${dx}px)`, transition: start.current ? "none" : "transform 200ms ease" }}
        className="relative block touch-pan-y select-none rounded-2xl border border-border bg-card p-4"
      >
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary">
            <PCLogo os={pc.os} className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">{pc.name}</p>
            <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
              {conn?.online ? (
                <span className="rounded bg-secondary px-1.5 py-px font-mono text-[10px] uppercase tracking-wide">{conn.mode === "lan" ? "LAN" : "Cloud"}</span>
              ) : null}
              <span className="truncate">Last seen {formatLastSeen(lastSeen).toLowerCase()}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill conn={conn} />
            <ChevronRight className="size-4 text-muted-foreground" />
          </div>
        </div>
      </Link>
    </div>
  );
}
