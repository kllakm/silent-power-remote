import { Link } from "@tanstack/react-router";
import { Monitor, Settings } from "lucide-react";

/** Two primary destinations, kept above the Android gesture inset. */
export function BottomNav({ active }: { active: "pcs" | "settings" }) {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-30 bg-background/95 px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl"
    >
      <div className="mx-auto grid max-w-xl grid-cols-2 rounded-2xl border border-border bg-card p-1">
        <Link
          to="/app"
          search={{}}
          aria-current={active === "pcs" ? "page" : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium ${active === "pcs" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Monitor className="size-5" />
          PCs
        </Link>
        <Link
          to="/app/settings"
          aria-current={active === "settings" ? "page" : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium ${active === "settings" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Settings className="size-5" />
          Settings
        </Link>
      </div>
    </nav>
  );
}
