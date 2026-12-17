/** Device-local onboarding preference, independent of pairing and remote settings. */
export const TOUR_KEY = "silentpower_tour_seen";

export function shouldShowTour(native: boolean, pairedCount: number): boolean {
  if (!native || pairedCount > 0 || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(TOUR_KEY) !== "1";
  } catch {
    return false;
  }
}

export function finishTour(): void {
  try {
    window.localStorage.setItem(TOUR_KEY, "1");
  } catch {
    // The tour remains dismissible even if device storage is unavailable.
  }
}
