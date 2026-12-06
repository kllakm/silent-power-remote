/** Decorative visuals for the feature tiles. Deterministic so server and client render the same. */

import { ShieldCheck } from "lucide-react";

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

const QR_N = 25;
const qrCells = (() => {
  const rnd = seeded(42);
  const cells: [number, number][] = [];
  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x > QR_N - 9 && y < 8) || (x < 8 && y > QR_N - 9);
  for (let y = 0; y < QR_N; y++)
    for (let x = 0; x < QR_N; x++) if (!inFinder(x, y) && rnd() > 0.52) cells.push([x, y]);
  return cells;
})();

export function QrVisual() {
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} rx={1.6} fill="currentColor" />
      <rect x={x + 1} y={y + 1} width={5} height={5} rx={1} className="fill-card" />
      <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.6} fill="currentColor" />
    </g>
  );
  return (
    <div className="relative mx-auto aspect-square w-40 [--scan-distance:150px]">
      <svg viewBox={`0 0 ${QR_N} ${QR_N}`} className="size-full text-foreground" aria-hidden>
        {qrCells.map(([x, y]) => (
          <rect key={`${x}.${y}`} x={x + 0.08} y={y + 0.08} width={0.84} height={0.84} rx={0.25} fill="currentColor" />
        ))}
        {finder(0, 0)}
        {finder(QR_N - 7, 0)}
        {finder(0, QR_N - 7)}
      </svg>
      <div className="pointer-events-none absolute inset-x-[-10%] top-1 h-px animate-scan bg-link shadow-[0_0_12px_2px_var(--link)]" />
    </div>
  );
}

export function TrayVisual() {
  return (
    <div className="flex items-end justify-center gap-6">
      {[
        ["0", "tray icons"],
        ["0", "windows"],
        ["0", "pop-ups"],
      ].map(([n, l]) => (
        <div key={l} className="text-center">
          <p className="text-6xl font-semibold tracking-[-0.06em] tabular-nums">{n}</p>
          <p className="mt-1 text-xs text-muted-foreground">{l}</p>
        </div>
      ))}
    </div>
  );
}

export function LanVisual() {
  const node = (x: number, label: string) => (
    <g>
      <circle cx={x} cy={40} r={5} className="fill-foreground" />
      <text x={x} y={70} textAnchor="middle" className="fill-muted-foreground font-mono text-[9px]">
        {label}
      </text>
    </g>
  );
  return (
    <div>
      <svg viewBox="0 0 300 110" className="w-full" aria-hidden>
        <line x1={30} y1={40} x2={270} y2={40} strokeWidth={1.5} strokeDasharray="4 4" className="animate-flow stroke-link" />
        <path d="M30 40 Q150 120 270 40" fill="none" strokeWidth={1} strokeDasharray="2 5" className="stroke-muted-foreground/50" />
        <text x={150} y={102} textAnchor="middle" className="fill-muted-foreground font-mono text-[9px]">
          relay · fallback
        </text>
        {node(30, "phone")}
        {node(150, "router")}
        {node(270, "pc")}
      </svg>
      <p className="mt-2 text-center font-mono text-xs text-muted-foreground">
        <span className="text-foreground">LAN first</span> · encrypted relay when away
      </p>
    </div>
  );
}

export function SignedCommandVisual() {
  const rows: [string, string][] = [
    ["action", "shutdown"],
    ["ts", "2026-12-06T17:04:22Z"],
    ["nonce", "9f2c41d8be7a"],
    ["sig", "a3f19c2e7d40b815"],
  ];
  return (
    <div className="font-mono text-[11px] sm:text-xs">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <span className="text-muted-foreground">command v2</span>
        <span className="inline-flex items-center gap-1.5 text-foreground">
          <ShieldCheck className="size-3.5" strokeWidth={2} />
          Illustrative example
        </span>
      </div>
      <dl className="mt-4 space-y-2.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4">
            <dt className="shrink-0 text-muted-foreground">{k}</dt>
            <dd className="truncate text-foreground">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 flex flex-wrap gap-x-1.5 text-muted-foreground">
        <span className="whitespace-nowrap text-foreground">60s window</span>
        <span className="whitespace-nowrap">
          <span className="text-muted-foreground">·</span> <span className="text-foreground">one use</span>
        </span>
        <span>
          <span className="text-muted-foreground">·</span> signing key never sent to the relay
        </span>
      </p>
      <p className="mt-3 text-muted-foreground">Dummy values, not a live command or security check.</p>
    </div>
  );
}

export function PacketVisual() {
  const mac = "4C 1D 96 A2 7F 0E";
  const row = `FF FF FF FF FF FF  ${Array.from({ length: 6 }, () => mac).join("  ")}  `;
  return (
    <div className="space-y-2 overflow-hidden font-mono text-[11px] text-muted-foreground [mask-image:linear-gradient(90deg,transparent,black_15%,black_85%,transparent)]">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex w-max animate-marquee whitespace-pre" style={{ animationDelay: `${-i * 5}s` }}>
          <span className={i === 1 ? "text-foreground" : ""}>{row}</span>
          <span className={i === 1 ? "text-foreground" : ""}>{row}</span>
        </div>
      ))}
    </div>
  );
}
