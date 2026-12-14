export const ONLINE_TIMEOUT_MS = 70_000;

export function heartbeatIsFresh(
  lastHeartbeat: number,
  now: number,
  timeout: number = ONLINE_TIMEOUT_MS,
): boolean {
  return Number.isFinite(lastHeartbeat) && lastHeartbeat > 0 && now >= lastHeartbeat && now - lastHeartbeat <= timeout;
}
