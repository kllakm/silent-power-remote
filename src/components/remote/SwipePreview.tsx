import { ArrowLeft, ArrowRight, CircleMinus, Monitor } from "lucide-react";
import { ACTION_META } from "./actions";
import type { QuickAction } from "@/lib/settings";

/** The preview and actual swipe reveal share their icon, label and colour. */
export function swipeAppearance(action: QuickAction, armed = true) {
  return !armed || action === "none"
    ? "bg-secondary text-muted-foreground"
    : action === "shutdown" || action === "restart"
      ? "bg-destructive text-destructive-foreground"
      : "bg-primary text-primary-foreground";
}
export function swipeLabel(action: QuickAction) {
  return action === "none" ? "No action" : ACTION_META[action].label;
}
export function SwipeActionLabel({ action }: { action: QuickAction }) {
  const Icon = action === "none" ? CircleMinus : ACTION_META[action].icon;
  return (
    <span className="flex flex-col items-center justify-center gap-1.5 text-center">
      <Icon className="size-5 shrink-0" />
      <span className="text-[11px] font-medium leading-4">{swipeLabel(action)}</span>
    </span>
  );
}
export function SwipePreview({
  direction,
  action,
}: {
  direction: "left" | "right";
  action: QuickAction;
}) {
  const right = direction === "right";
  const Arrow = right ? ArrowRight : ArrowLeft;
  return (
    <div aria-label={`Swipe ${direction} preview: ${swipeLabel(action)}`} role="img">
      <div className={`relative h-20 overflow-hidden rounded-2xl ${swipeAppearance(action)}`}>
        <div
          className={`absolute inset-y-0 flex w-24 items-center justify-center px-2 ${right ? "left-0" : "right-0"}`}
        >
          <SwipeActionLabel action={action} />
        </div>
        <div
          className={`absolute inset-y-0 flex items-center gap-3 rounded-2xl border border-border bg-card px-4 text-card-foreground ${right ? "left-24 right-[-0.5rem]" : "left-[-0.5rem] right-24"}`}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary">
            <Monitor className="size-5 text-muted-foreground" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-medium">Gaming PC</span>
            <span className="block text-[11px] text-muted-foreground">Offline</span>
          </span>
        </div>
      </div>
      <p className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
        <Arrow className="size-4" />
        {action === "none"
          ? `Swipe ${direction} is disabled`
          : `Swipe ${direction} to ${swipeLabel(action).toLowerCase()}`}
      </p>
    </div>
  );
}
