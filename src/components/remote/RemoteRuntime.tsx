import { useEffect } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { loadSettings, resolveTheme, SETTINGS_EVENT } from "@/lib/settings";
import { androidControls, syncAndroidControls } from "@/lib/android-controls";

/** Apply after hydration; marketing always stays dark. */
export function RemoteRuntime() {
  const router = useRouter();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const remote = path === "/app" || path.startsWith("/app/");
  useEffect(() => {
    const root = document.documentElement;
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    let active = true;
    let nativeDark: boolean | undefined;
    let removeAppearance: (() => Promise<void>) | undefined;
    const apply = () => {
      const theme = remote ? resolveTheme(loadSettings().theme, nativeDark ?? system.matches) : "dark";
      root.dataset["remoteTheme"] = remote ? theme : "";
      root.classList.toggle("dark", theme === "dark");
      if (remote) void syncAndroidControls().catch(() => undefined);
    };
    apply();
    void androidControls().then(async (plugin) => {
      if (!plugin || !active) return;
      const change = (appearance: { dark: boolean; reducedMotion: boolean }) => {
        if (!active) return;
        nativeDark = appearance.dark;
        root.dataset["nativeReducedMotion"] = String(appearance.reducedMotion);
        apply();
      };
      change(await plugin.getAppearance());
      const listener = await plugin.addListener("appearanceChanged", change);
      if (active) removeAppearance = listener.remove;
      else void listener.remove();
    }).catch(() => undefined);
    window.addEventListener(SETTINGS_EVENT, apply);
    window.addEventListener("paired-pcs-changed", apply);
    window.addEventListener("storage", apply);
    window.addEventListener("focus", apply);
    system.addEventListener("change", apply);
    return () => {
      active = false;
      void removeAppearance?.();
      window.removeEventListener(SETTINGS_EVENT, apply);
      window.removeEventListener("paired-pcs-changed", apply);
      window.removeEventListener("storage", apply);
      window.removeEventListener("focus", apply);
      system.removeEventListener("change", apply);
    };
  }, [remote]);

  useEffect(() => {
    let active = true;
    let dispose: (() => void) | undefined;
    void import("@capacitor/core").then(({ Capacitor }) => {
      if (!active || Capacitor.getPlatform() !== "android") return;
      document.documentElement.dataset["nativeRemote"] = "true";
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      dispose = router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) => {
        const isRemote = (pathname: string) => pathname === "/app" || pathname.startsWith("/app/");
        const animate = isRemote(fromLocation?.pathname ?? "") && isRemote(toLocation.pathname) && fromLocation?.pathname !== toLocation.pathname && !reduced.matches && document.documentElement.dataset["nativeReducedMotion"] !== "true";
        document.documentElement.dataset["remoteDirection"] = toLocation.pathname === "/app" ? "back" : "forward";
        router.update({ ...router.options, defaultViewTransition: animate });
      });
    });
    return () => { active = false; dispose?.(); router.update({ ...router.options, defaultViewTransition: false }); };
  }, [router]);
  return null;
}