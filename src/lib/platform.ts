/** True inside the Android app. Safe during SSR: the Capacitor import stays lazy. */
export async function isNative(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const { Capacitor } = await import("@capacitor/core");
  return Capacitor.isNativePlatform();
}
