/** Android Back returns through the supplied action, or exits on the main screen. */
export async function registerAndroidBack(onBack?: () => void): Promise<() => void> {
  const { Capacitor } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform()) return () => undefined;

  const { App } = await import("@capacitor/app");
  const listener = await App.addListener("backButton", () => {
    if (onBack) onBack();
    else void App.exitApp();
  });
  return () => {
    void listener.remove();
  };
}
