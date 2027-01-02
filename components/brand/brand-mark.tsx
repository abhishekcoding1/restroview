export const LOGO_SRC = "/brand/logo-icon.png";

/** The RestroView app icon (3D tile), the same picture as the favicon. */
export function BrandIcon({ size = 40, className = "" }: { size?: number; className?: string }) {
  return <img src={LOGO_SRC} alt="" aria-hidden="true" width={size} height={Math.round(size * 278 / 288)} className={("rv-icon " + className).trim()} />;
}

/**
 * The RestroView logo exactly as the owner supplied it: cloche and dashboard on top, "Restroview" and the
 * tagline below, in its own navy and gold. On navy backgrounds (tone="dark") it sits on a white card so
 * its colours never change. Height comes from CSS (--logo-h on .rv-logo).
 */
export function BrandLogo({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <span className={"rv-logo" + (tone === "dark" ? " rv-logo-card" : "")}>
      <img src="/brand/logo-full.png" alt="RestroView" width={1000} height={538} />
    </span>
  );
}

/** Animated RestroView loader: floating icon with a scan line and shine. */
export function BrandLoader({ size = 84, label = "Loading" }: { size?: number; label?: string }) {
  return (
    <div className="rv-loader" role="status" aria-label={label}>
      <div className="rv-loader-icon" style={{ width: size, height: Math.round(size * 278 / 288) }}>
        <img src={LOGO_SRC} alt="" />
        <i className="rv-scan" />
        <i className="rv-shine" />
      </div>
      <span className="rv-loader-shadow" style={{ width: Math.round(size * .62) }} />
    </div>
  );
}
