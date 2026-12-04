import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ANDROID_APK_URL, GITHUB_REPO } from "@/config/links";
import { DISMISSED_UPDATE_KEY, isNewerVersion } from "@/lib/app-update";

/** Android-only: shows when GitHub's latest release is newer than the installed APK. */
export function UpdateBanner() {
  const [latest, setLatest] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (!Capacitor.isNativePlatform()) return;
        const { App } = await import("@capacitor/app");
        const { version } = await App.getInfo();
        const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
          headers: { Accept: "application/vnd.github+json" },
        });
        if (!res.ok) return;
        const tag = ((await res.json()) as { tag_name?: string }).tag_name;
        if (!tag || !isNewerVersion(tag, version)) return;
        if (localStorage.getItem(DISMISSED_UPDATE_KEY) === tag) return;
        if (!cancelled) setLatest(tag);
      } catch {
        /* offline or rate-limited: just don't show the banner */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!latest) return null;

  const download = async () => {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url: ANDROID_APK_URL });
  };
  const dismiss = () => {
    localStorage.setItem(DISMISSED_UPDATE_KEY, latest);
    setLatest(null);
  };

  return (
    <div
      role="status"
      className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-2xl border border-border bg-card p-3 pl-4"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">Update available</p>
        <p className="truncate text-xs text-muted-foreground">Version {latest.replace(/^v/, "")} is ready</p>
      </div>
      <Button size="sm" className="shrink-0 rounded-full" onClick={download}>
        <Download /> Download
      </Button>
      <Button size="icon" variant="ghost" className="shrink-0 rounded-full" aria-label="Dismiss" onClick={dismiss}>
        <X className="size-4" />
      </Button>
    </div>
  );
}
