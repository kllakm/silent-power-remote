import { useEffect, useState } from "react";
import { ping, type PairedPC, type PingResult } from "@/lib/pcs";
import { loadLastSeen, markSeen, SETTINGS_EVENT } from "@/lib/settings";

/** Polls every PC every 3 seconds and remembers when each was last online. */
export function useStatuses(pcs: PairedPC[]) {
  const [status, setStatus] = useState<Record<string, PingResult>>({});
  const [lastSeen, setLastSeen] = useState<Record<string, number>>({});
  const key = pcs.map((p) => `${p.id}@${p.ip}:${p.port}`).join("|");

  useEffect(() => {
    setLastSeen(loadLastSeen());
    let alive = true;
    const check = () =>
      pcs.forEach((pc) =>
        ping(pc).then((r) => {
          if (!alive) return;
          setStatus((s) => ({ ...s, [pc.id]: r }));
          if (r.online) {
            markSeen(pc.id);
            setLastSeen(loadLastSeen());
          }
        }),
      );
    check();
    window.addEventListener(SETTINGS_EVENT, check);
    const t = setInterval(check, 3000);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener(SETTINGS_EVENT, check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { status, lastSeen };
}
