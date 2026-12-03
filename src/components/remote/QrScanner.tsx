import { useEffect, useRef, useState } from "react";

/** Camera QR scanner. html5-qrcode is imported inside the effect so it never runs during SSR. */
export function QrScanner({ onResult }: { onResult: (text: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  // Android WebView flashes a "play" placeholder before the camera stream starts; keep video hidden until it plays.
  const [ready, setReady] = useState(false);
  const done = useRef(false);
  const cb = useRef(onResult);
  cb.current = onResult;

  useEffect(() => {
    let scanner: { stop: () => Promise<void>; isScanning: boolean } | null = null;
    let cancelled = false;
    let observer: MutationObserver | null = null;
    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        // Give the video a transparent poster as soon as it's inserted so WebView never draws its "play" placeholder.
        const host = document.getElementById("qr-reader");
        const blank = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
        observer = new MutationObserver(() => host?.querySelectorAll("video").forEach((v) => v.setAttribute("poster", blank)));
        if (host) observer.observe(host, { childList: true, subtree: true });
        const s = new Html5Qrcode("qr-reader");
        scanner = s;
        await s.start(
          { facingMode: "environment" },
          {
            fps: 10,
            aspectRatio: 1,
            qrbox: (w: number, h: number) => {
              const size = Math.floor(Math.min(w, h) * 0.7);
              return { width: size, height: size };
            },
          },
          (text) => {
            if (done.current) return;
            done.current = true;
            cb.current(text);
          },
          () => undefined,
        );
        if (!cancelled) setReady(true);
      } catch {
        setError("Camera unavailable. Allow camera access, or use manual pairing below.");
      }
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      if (scanner?.isScanning) scanner.stop().catch(() => undefined);
    };
  }, []);

  return (
    <div>
      <div id="qr-reader" className={`aspect-square w-full overflow-hidden rounded-xl bg-muted [&_video]:!h-full [&_video]:!w-full [&_video]:object-cover ${ready ? "" : "[&_video]:opacity-0"}`} />
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
    </div>
  );
}
