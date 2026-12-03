import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

/** Sticky top title bar shared by every remote screen. */
export function AppBar({
  title,
  back,
  actions,
}: {
  title: ReactNode;
  back?: boolean;
  actions?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto grid h-16 max-w-xl grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-2 px-2">
        {back ? (
          <Link
            to="/app"
            aria-label="Back"
            className="grid size-12 place-items-center rounded-full hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronLeft className="size-5" />
          </Link>
        ) : (
          <span />
        )}
        <h1
          className={`truncate text-[17px] font-semibold tracking-tight ${back ? "text-center" : ""}`}
        >
          {title}
        </h1>
        <div className="flex min-w-12 items-center justify-end gap-1">{actions}</div>
      </div>
    </header>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 px-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {title}
      </h2>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">{children}</div>
    </section>
  );
}
