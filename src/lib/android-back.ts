/** Android Back returns through the supplied action, or exits on the main screen. */
export async function registerAndroidBack(onBack?: () => void): Promise<() => void> {
  const { Capacitor } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform()) return () => undefined;

  const { App } = await import("@capacitor/app");
  const listener = await App.addListener("backButton", () => {
    if (dismissOpenOverlay()) return;
    if (onBack) onBack();
    else void App.exitApp();
  });
  return () => {
    void listener.remove();
  };
}

/** Closes the topmost open sheet, dialog or menu; Radix layers dismiss on Escape. */
export function dismissOpenOverlay(): boolean {
  if (typeof document === "undefined") return false;
  const open = document.querySelector(
    '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"]',
  );
  if (!open) return false;
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  return true;
}
