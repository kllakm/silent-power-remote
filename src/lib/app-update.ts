/** Pure helpers for the Android update banner. */

/** Parses "v1.2.3" / "1.2.3" into numbers; returns null for dev or unknown versions. */
export function parseVersion(v: string | null | undefined): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec((v ?? "").trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** True only when both versions are proper releases and `latest` is newer. */
export function isNewerVersion(latest: string | null | undefined, current: string | null | undefined): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return false;
}

export const DISMISSED_UPDATE_KEY = "update_dismissed_version";
