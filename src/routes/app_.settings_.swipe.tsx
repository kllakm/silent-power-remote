import { requireAndroidRemote } from "@/lib/android-remote";
import { createFileRoute } from "@tanstack/react-router";
import { SwipeSettings } from "@/components/remote/SwipeSettings";

export const Route = createFileRoute("/app_/settings_/swipe")({
  beforeLoad: requireAndroidRemote,
  head: () => ({
    meta: [
      { title: "Swipe actions | SilentPower" },
      {
        name: "description",
        content: "Preview and choose the quick actions for swiping your paired PCs.",
      },
      { property: "og:title", content: "SilentPower swipe actions" },
      { property: "og:description", content: "Preview and choose your PC swipe actions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SwipeSettings,
});
