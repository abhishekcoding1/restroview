export const LOGO_SRC = "/brand/logo-icon.png";

/** The RestroView app icon: the cloche and dashboard on a navy tile. */
export function BrandIcon({ size = 40, className = "" }: { size?: number; className?: string }) {
  return <img src={LOGO_SRC} alt="" aria-hidden="true" width={size} height={size} className={("rv-icon " + className).trim()} />;
}

/**
 * The RestroView logo: the cloche and dashboard mark beside the chef-hat "Restroview" wordmark.
 * tone="dark" is the white version for navy backgrounds. mark={false} shows only the wordmark.
 * Sizes come from CSS (--logo-h on .rv-logo); the link around it carries the accessible name.
 */
export function BrandLogo({ tone = "light", mark = true }: { tone?: "light" | "dark"; mark?: boolean }) {
  const sfx = tone === "dark" ? "-dark" : "";
  return (
    <span className={"rv-logo" + (mark ? "" : " rv-logo-wordonly")}>
      {mark && <img className="rv-logo-mark" src={`/brand/logo-mark${sfx}.png`} alt="" aria-hidden="true" width={465} height={216} />}
      <img className="rv-logo-word" src={`/brand/logo-word${sfx}.png`} alt="RestroView" width={691} height={144} />
    </span>
  );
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
