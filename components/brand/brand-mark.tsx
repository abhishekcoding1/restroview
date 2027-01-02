/** Flat vector logo: gold scan corners around a serving dome. PNG copies in /brand and /icons are made from it. */
export const LOGO_SRC = "/brand/logo-icon.svg";

/** The RestroView app icon. */
export function BrandIcon({ size = 40, className = "" }: { size?: number; className?: string }) {
  return <img src={LOGO_SRC} alt="" aria-hidden="true" width={size} height={size} className={("rv-icon " + className).trim()} />;
}

/** "Restro" + gold "View", styled by the surrounding brand class. */
export function Wordmark() {
  return <>Restro<span>View</span></>;
}

/** Animated RestroView loader: floating icon with a scan line and shine. */
export function BrandLoader({ size = 84, label = "Loading" }: { size?: number; label?: string }) {
  return (
    <div className="rv-loader" role="status" aria-label={label}>
      <div className="rv-loader-icon" style={{ width: size, height: size }}>
        <img src={LOGO_SRC} alt="" />
        <i className="rv-scan" />
        <i className="rv-shine" />
      </div>
      <span className="rv-loader-shadow" style={{ width: Math.round(size * .62) }} />
    </div>
  );
}
