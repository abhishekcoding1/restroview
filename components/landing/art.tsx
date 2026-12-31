import { qrMatrix } from "@/lib/core/qr";

/** A real, scannable QR code drawn as one SVG path. */
export function QrSvg({ value, className = "", color = "#0b2a43" }: { value: string; className?: string; color?: string }) {
  const m = qrMatrix(value), n = m.length;
  let d = "";
  m.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z`; }));
  return (
    <svg className={className} viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label="QR code" shapeRendering="crispEdges">
      <rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" />
      <path d={d} fill={color} />
    </svg>
  );
}

/** Table tent card: the QR a guest scans at the table. */
export function TableTent({ link }: { link: string }) {
  return (
    <div className="lx-tent" aria-hidden="true">
      <div className="lx-tent-card">
        <span className="lx-tent-top">Table 05</span>
        <div className="lx-tent-qr"><QrSvg value={link} /><i className="lx-tent-beam" /></div>
        <b>Scan to order</b>
      </div>
      <div className="lx-tent-base" />
    </div>
  );
}

/** The gold route: table QR → guest phone → kitchen dashboard. Drawn in a 100×100 box that stretches with the stage. */
/**
 * The order's route, drawn in the hero stage's own 680 × 560 space: from the table QR card, through the
 * open gap under the dashboard, to the guest phone's "Place order" button. It never crosses a card.
 */
export function FlowLine() {
  const route = "M172 436 C 238 478, 400 480, 492 420";
  return (
    <svg className="lx-flow" viewBox="0 0 680 560" aria-hidden="true">
      <path d={route} className="lx-flow-track" />
      <path d={route} className="lx-flow-run" pathLength={100} />
      <circle cx="172" cy="436" r="4" className="lx-flow-end" />
      <circle cx="492" cy="420" r="4" className="lx-flow-end" />
      <path d={route} className="lx-flow-dot" pathLength={100} />
    </svg>
  );
}

/* ---------- How-it-works illustrations (220 × 150) ---------- */

export function ScanArt() {
  return (
    <svg className="lx-art lx-art-scan" viewBox="0 0 220 150" aria-hidden="true">
      <ellipse cx="110" cy="138" rx="58" ry="7" className="lx-art-shadow" />
      <rect x="70" y="10" width="80" height="122" rx="15" className="lx-art-device" />
      <rect x="99" y="17" width="22" height="4" rx="2" className="lx-art-ink" />
      <g className="lx-art-qr">
        <rect x="84" y="38" width="16" height="16" rx="2" /><rect x="120" y="38" width="16" height="16" rx="2" /><rect x="84" y="74" width="16" height="16" rx="2" />
        <rect x="106" y="40" width="6" height="6" /><rect x="106" y="52" width="10" height="6" /><rect x="122" y="62" width="6" height="10" />
        <rect x="104" y="66" width="6" height="6" /><rect x="112" y="76" width="10" height="6" /><rect x="128" y="80" width="8" height="8" /><rect x="88" y="60" width="8" height="6" />
      </g>
      <g className="lx-art-gold-stroke">
        <path d="M78 34v-8h8M134 26h8v8M142 92v8h-8M86 100h-8v-8" />
      </g>
      <rect x="80" y="32" width="60" height="3" rx="1.5" className="lx-art-scanline" />
      <rect x="82" y="110" width="56" height="12" rx="6" className="lx-art-gold" />
    </svg>
  );
}

export function KitchenArt() {
  return (
    <svg className="lx-art lx-art-kitchen" viewBox="0 0 220 150" aria-hidden="true">
      <ellipse cx="110" cy="138" rx="66" ry="7" className="lx-art-shadow" />
      <g className="lx-art-ticket">
        <path d="M86 18h48v44l-6 -4-6 4-6-4-6 4-6-4-6 4-6-4-6 4z" className="lx-art-paper" />
        <rect x="93" y="26" width="26" height="4" rx="2" className="lx-art-ink" />
        <rect x="93" y="35" width="34" height="3" rx="1.5" className="lx-art-soft" />
        <rect x="93" y="42" width="22" height="3" rx="1.5" className="lx-art-soft" />
      </g>
      <path d="M52 118a58 58 0 0 1 116 0z" className="lx-art-dome" />
      <path d="M70 104a42 42 0 0 1 26-30" className="lx-art-shine" />
      <circle cx="110" cy="56" r="7" className="lx-art-gold" />
      <rect x="40" y="118" width="140" height="9" rx="4.5" className="lx-art-plate" />
      <g className="lx-art-ding"><path d="M176 64a16 16 0 0 1 0 22M186 56a28 28 0 0 1 0 38" /></g>
    </svg>
  );
}

export function BillArt() {
  return (
    <svg className="lx-art lx-art-bill" viewBox="0 0 220 150" aria-hidden="true">
      <ellipse cx="96" cy="138" rx="54" ry="7" className="lx-art-shadow" />
      <path d="M58 14h76v112l-7.6 -6-7.6 6-7.6-6-7.6 6-7.6-6-7.6 6-7.6-6-7.6 6-7.6-6-7.6 6z" className="lx-art-paper" />
      <rect x="70" y="28" width="34" height="5" rx="2.5" className="lx-art-ink" />
      <rect x="70" y="44" width="52" height="3" rx="1.5" className="lx-art-soft" />
      <rect x="70" y="53" width="44" height="3" rx="1.5" className="lx-art-soft" />
      <rect x="70" y="62" width="48" height="3" rx="1.5" className="lx-art-soft" />
      <path d="M70 76h52" className="lx-art-dash" />
      <rect x="70" y="84" width="22" height="5" rx="2.5" className="lx-art-ink" /><rect x="104" y="84" width="18" height="5" rx="2.5" className="lx-art-ink" />
      <circle cx="156" cy="60" r="22" className="lx-art-okring" />
      <path d="M146 60l7 7 13-14" className="lx-art-check" pathLength={1} />
      <g className="lx-art-stamps">{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={138 + i * 14} cy="108" r="5" style={{ "--d": i } as React.CSSProperties} />)}</g>
    </svg>
  );
}
