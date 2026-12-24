// Taxes, charges and bill breakdowns. Pure and shared by server and client.
// Payment always goes to the restaurant directly; RestroView only computes and prints the bill.

/** Owner-controlled tax & charge settings. Each part is switched on or off by the owner. */
export type TaxConfig = {
  gst: { on: boolean; rate: number; inclusive: boolean; mode: "split" | "igst"; gstin: string };
  service: { on: boolean; rate: number };
  extra: { on: boolean; name: string; rate: number };
  roundOff: boolean;
  invoicePrefix: string;
};

export type BillLine = {
  label: string;
  amount: number;
  /** "add" lines are part of the total; "incl" lines are already inside the prices (shown for information). */
  kind: "add" | "incl" | "round";
  note?: string;
};

/** Snapshot stored with each bill, so later setting changes never alter an issued bill. */
export type BillBreakdown = {
  items: number;
  lines: BillLine[];
  total: number;
  gstin: string;
  inclusive: boolean;
};

export const GST_RATES = [5, 12, 18, 28] as const;
export const SERVICE_PRESETS = [5, 7.5, 10] as const;
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const NO_TAXES: TaxConfig = {
  gst: { on: false, rate: 5, inclusive: false, mode: "split", gstin: "" },
  service: { on: false, rate: 5 },
  extra: { on: false, name: "", rate: 0 },
  roundOff: false,
  invoicePrefix: "INV-",
};

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const pct = (n: number) => `${Number(n.toFixed(2))}%`;
const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

/** Settings saved before taxes existed only had a single `tax` percentage. */
export function taxConfigOf(s: { taxes?: TaxConfig; tax?: number }): TaxConfig {
  if (s.taxes) return s.taxes;
  const legacy = Number(s.tax) || 0;
  return legacy > 0 ? { ...NO_TAXES, extra: { on: true, name: "Tax", rate: legacy } } : NO_TAXES;
}

/** Validates owner input. Returns the clean config, or an error message. */
export function sanitizeTaxes(v: unknown): TaxConfig | string {
  const p = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const g = (p.gst ?? {}) as Record<string, unknown>, s = (p.service ?? {}) as Record<string, unknown>, e = (p.extra ?? {}) as Record<string, unknown>;
  const gstin = String(g.gstin ?? "").trim().toUpperCase().slice(0, 15);
  const cfg: TaxConfig = {
    gst: {
      on: g.on === true,
      rate: GST_RATES.includes(Number(g.rate) as (typeof GST_RATES)[number]) ? Number(g.rate) : 5,
      inclusive: g.inclusive === true,
      mode: g.mode === "igst" ? "igst" : "split",
      gstin,
    },
    service: { on: s.on === true, rate: r2(clamp(s.rate, 0, 20, 5)) },
    extra: { on: e.on === true, name: String(e.name ?? "").trim().slice(0, 30), rate: r2(clamp(e.rate, 0, 30, 0)) },
    roundOff: p.roundOff === true,
    invoicePrefix: String(p.invoicePrefix ?? "INV-").replace(/[^A-Za-z0-9/\-_]/g, "").slice(0, 12),
  };
  if (cfg.gst.on && !GSTIN_RE.test(gstin)) return "Enter a valid 15-character GSTIN to charge GST.";
  if (cfg.service.on && cfg.service.rate <= 0) return "Enter a service charge above 0%.";
  if (cfg.extra.on && (!cfg.extra.name || cfg.extra.rate <= 0)) return "Give the additional tax a name and a rate above 0%.";
  return cfg;
}

/**
 * Builds the bill for an item total.
 * - Prices exclusive of GST: service charge on items, GST on items + service charge, extra tax on items.
 * - Prices inclusive of GST: the service charge is also GST-inclusive and GST is shown as already included.
 */
export function computeBill(cfg: TaxConfig, items: number): BillBreakdown {
  items = r2(items);
  const lines: BillLine[] = [];
  const { gst, service, extra } = cfg;
  let total = items;

  const svc = service.on ? r2(items * service.rate / 100) : 0;
  if (service.on) { lines.push({ label: `Service charge (${pct(service.rate)})`, amount: svc, kind: "add", note: "Optional" }); total += svc; }

  if (gst.on) {
    const base = items + svc;
    const tax = gst.inclusive ? r2(base - base / (1 + gst.rate / 100)) : r2(base * gst.rate / 100);
    const kind = gst.inclusive ? "incl" : "add";
    if (gst.mode === "igst") lines.push({ label: `IGST (${pct(gst.rate)})`, amount: tax, kind });
    else {
      const half = r2(tax / 2);
      lines.push({ label: `CGST (${pct(gst.rate / 2)})`, amount: half, kind }, { label: `SGST (${pct(gst.rate / 2)})`, amount: r2(tax - half), kind });
    }
    if (!gst.inclusive) total += tax;
  }

  if (extra.on && extra.rate > 0) {
    const x = r2(items * extra.rate / 100);
    lines.push({ label: `${extra.name || "Tax"} (${pct(extra.rate)})`, amount: x, kind: "add" });
    total += x;
  }

  total = r2(total);
  if (cfg.roundOff) {
    const rounded = Math.round(total);
    const diff = r2(rounded - total);
    if (diff !== 0) lines.push({ label: "Round off", amount: diff, kind: "round" });
    total = rounded;
  }
  return { items, lines, total, gstin: gst.on ? gst.gstin : "", inclusive: gst.on && gst.inclusive };
}

export const invoiceNumber = (prefix: string, n: number) => (prefix || "INV-") + String(n).padStart(4, "0");

/** A UPI payment link with the amount filled in. Kept short enough for the built-in QR encoder. */
export function upiLink(upi: string, name: string, amount: number, note = "") {
  const base = `upi://pay?pa=${encodeURIComponent(upi)}&am=${amount.toFixed(2)}&cu=INR`;
  const pn = `&pn=${encodeURIComponent(name.slice(0, 24))}`;
  const tn = note ? `&tn=${encodeURIComponent(note.slice(0, 20))}` : "";
  for (const link of [base + pn + tn, base + pn, base]) if (new TextEncoder().encode(link).length <= 106) return link;
  return base;
}
