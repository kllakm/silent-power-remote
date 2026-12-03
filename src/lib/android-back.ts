/** Listen for Android's system Back button without touching browser navigation. */
export async function registerAndroidBack(onBack: () => void): Promise<() => void> {
  const { Capacitor } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform()) return () => undefined;

  const { App } = await import("@capacitor/app");
  const listener = await App.addListener("backButton", onBack);
  return () => {
    void listener.remove();
  };
}
