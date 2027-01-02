/** The RestroView logo artwork: QR scanner, "Restroview" and the chef hat, in one line. */
export const LOGO_SRC = "/brand/restroview-logo.png";
/** The same logo for navy backgrounds: navy parts white, gold unchanged. */
export const LOGO_DARK_SRC = "/brand/restroview-logo-dark.png";
/** The scanner from the logo on its own (corner brackets, QR code and the gold scan line). */
export const SCANNER_SRC = "/brand/scanner.svg";

/** The scanner icon from the logo. Same picture as the favicon. */
export function BrandIcon({ size = 40, className = "" }: { size?: number; className?: string }) {
  return <img src={SCANNER_SRC} alt="" aria-hidden="true" width={size} height={size} className={("rv-icon " + className).trim()} />;
}

/**
 * The RestroView logo as the owner supplied it, always on a transparent background. On navy backgrounds
 * (tone="dark") the navy parts turn white so they stay visible; the gold stays the same.
 * Height comes from CSS (--logo-h on .rv-logo).
 */
export function BrandLogo({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <span className="rv-logo">
      <img src={tone === "dark" ? LOGO_DARK_SRC : LOGO_SRC} alt="RestroView" width={1076} height={260} />
    </span>
  );
}

const N = "#0b2a43";
const MODULES: [number, number, number, number][] = [
  [464, 142, 40, 48], [464, 230, 40, 40], [464, 290, 40, 46],
  [252, 405, 38, 33], [326, 405, 36, 33], [396, 405, 34, 33], [464, 405, 40, 33], [532, 405, 38, 33], [600, 405, 40, 33], [670, 405, 38, 33],
  [464, 462, 36, 36], [532, 462, 36, 36], [636, 462, 36, 36], [500, 498, 36, 36], [568, 498, 68, 36], [672, 498, 36, 36],
  [464, 534, 36, 36], [536, 534, 36, 36], [636, 534, 36, 36], [464, 570, 72, 62], [568, 570, 36, 62], [640, 598, 68, 34], [672, 570, 36, 28],
];

/** The logo's scanner drawn inline, so the loader can move the gold line over the QR code. */
function Scanner() {
  return (
    <svg viewBox="27 -70 900 900" aria-hidden="true">
      <g className="rv-brackets" fill="none" stroke={N} strokeWidth="56" strokeLinecap="round" strokeLinejoin="round">
        <path d="M158 212V122Q158 58 222 58H322" /><path d="M620 58H734Q798 58 798 122V212" />
        <path d="M158 540V636Q158 700 222 700H322" /><path d="M620 700H734Q798 700 798 636V540" />
      </g>
      <g fill={N}>
        <path fillRule="evenodd" d="M252 142h178v168H252zM282 172v108h118V172z" /><rect x="308" y="196" width="64" height="62" />
        <path fillRule="evenodd" d="M538 142h170v168H538zM568 172v108h110V172z" /><rect x="594" y="196" width="60" height="62" />
        <path fillRule="evenodd" d="M252 462h178v170H252zM282 492v110h118V492z" /><rect x="308" y="518" width="64" height="62" />
        {MODULES.map(([x, y, w, h]) => <rect key={x + "-" + y} x={x} y={y} width={w} height={h} />)}
      </g>
      <g className="rv-scanline">
        <ellipse className="rv-scanglow" cx="477" cy="380" rx="470" ry="70" fill="#f4ae1f" />
        <ellipse cx="477" cy="380" rx="440" ry="42" fill="#f4ae1f" />
        <ellipse cx="477" cy="376" rx="380" ry="14" fill="#ffd45c" />
      </g>
    </svg>
  );
}

/** Loader: the logo's scanner with the gold line sweeping up and down over the QR code. */
export function BrandLoader({ size = 84, label = "Loading" }: { size?: number; label?: string }) {
  return (
    <div className="rv-loader" role="status" aria-label={label}>
      <div className="rv-loader-icon" style={{ width: size, height: size }}>
        <Scanner />
      </div>
      <span className="rv-loader-shadow" style={{ width: Math.round(size * .62) }} />
    </div>
  );
}
