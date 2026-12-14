export type AddressReport = { v: 1; ip: string; port: number; ts: number; sig: string };

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** Shape-checks a PC address report; the relay cannot verify its signature, clients do. */
export function parseAddressReport(text: string): AddressReport | null {
  if (text.length > 512) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (r.v !== 1 || typeof r.ip !== "string" || !IPV4.test(r.ip)) return null;
  if (!Number.isInteger(r.port) || (r.port as number) < 1 || (r.port as number) > 65535) return null;
  if (!Number.isSafeInteger(r.ts) || (r.ts as number) < 0) return null;
  if (typeof r.sig !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(r.sig)) return null;
  return { v: 1, ip: r.ip, port: r.port as number, ts: r.ts as number, sig: r.sig };
}
