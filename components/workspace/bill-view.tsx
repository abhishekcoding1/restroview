"use client";
import type { ReactNode } from "react";
import { CheckCircle2, Clock3, Info, Percent, Receipt, ReceiptText, Sparkles } from "lucide-react";
import { computeBill, GST_RATES, GSTIN_RE, invoiceNumber, SERVICE_PRESETS, type BillBreakdown, type TaxConfig } from "@/lib/billing/bill";
import type { Line, Order } from "@/lib/core/model";

const money = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n: number) => (n < 0 ? "− " : "") + money(Math.abs(n));

/** Merges repeated items across a visit's orders. */
export function billItems(orders: Order[]): Line[] {
  const map = new Map<string, Line>();
  for (const o of orders) for (const i of o.items) {
    const key = i.id + "@" + i.price;
    const cur = map.get(key);
    map.set(key, cur ? { ...cur, qty: cur.qty + i.qty } : { ...i });
  }
  return [...map.values()];
}

/** The charge lines and total of a bill. */
export function BillSummary({ b, compact = false }: { b: BillBreakdown; compact?: boolean }) {
  return (
    <div className={"bill-summary" + (compact ? " compact" : "")}>
      <div className="bill-row"><span>Item total{b.inclusive ? " (incl. GST)" : ""}</span><b>{money(b.items)}</b></div>
      {b.lines.map((l) => (
        <div key={l.label} className={"bill-row " + l.kind}>
          <span>{l.label}{l.note && <em>{l.note}</em>}{l.kind === "incl" && <em>Included</em>}</span>
          <b>{l.kind === "round" ? signed(l.amount) : money(l.amount)}</b>
        </div>
      ))}
      <div className="bill-row bill-grand"><span>Total payable</span><b>{money(b.total)}</b></div>
    </div>
  );
}

type InvoiceShop = { name: string; logo?: string; address?: string; phone?: string; accent: string };

/** Printable bill / tax invoice. */
export function Invoice({ shop, table, invoice, created, items, breakdown, status, method, pay }: {
  shop: InvoiceShop; table: string; invoice?: string; created: number; items: Line[]; breakdown: BillBreakdown;
  status?: string; method?: string; pay?: ReactNode;
}) {
  const date = new Date(created);
  const paid = status === "Paid";
  return (
    <article className="invoice" style={{ ["--inv-accent" as string]: shop.accent }}>
      <header className="invoice-head">
        <div className="invoice-logo">{shop.logo ? <img src={shop.logo} alt="" /> : shop.name.slice(0, 1).toUpperCase()}</div>
        <div>
          <h3>{shop.name}</h3>
          {shop.address && <p>{shop.address}</p>}
          {shop.phone && <p>Phone: {shop.phone}</p>}
          {breakdown.gstin && <p className="invoice-gstin">GSTIN: <b>{breakdown.gstin}</b></p>}
        </div>
      </header>
      <div className="invoice-title"><span>{breakdown.gstin ? "TAX INVOICE" : "BILL"}</span></div>
      <dl className="invoice-meta">
        <div><dt>Invoice no.</dt><dd>{invoice || "—"}</dd></div>
        <div><dt>Date</dt><dd>{date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}, {date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</dd></div>
        <div><dt>Table</dt><dd>{table}</dd></div>
      </dl>
      <table className="invoice-items">
        <thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
        <tbody>{items.map((i) => <tr key={i.id + i.price}><td>{i.name}</td><td>{i.qty}</td><td>{money(i.price)}</td><td>{money(i.qty * i.price)}</td></tr>)}</tbody>
      </table>
      <BillSummary b={breakdown} />
      {status && (
        <div className={"invoice-status " + (paid ? "paid" : "due")}>
          {paid ? <><CheckCircle2 size={17} /> Paid{method ? ` · ${method}` : ""}</> : <><Clock3 size={17} /> Payment {status === "Verification" ? "being verified" : "pending"}</>}
        </div>
      )}
      {pay}
      <footer className="invoice-foot">
        {breakdown.inclusive && <p>Menu prices are inclusive of GST.</p>}
        {breakdown.lines.some((l) => l.note === "Optional") && <p>Service charge is optional — you may ask us to remove it.</p>}
        <p>Thank you for dining with us!</p>
      </footer>
    </article>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className="tx-switch" role="switch" aria-checked={on} aria-label={label} data-on={on} onClick={() => onChange(!on)}><i /></button>;
}

const SAMPLE_ITEMS = 1000;

/** Owner settings: switch each tax or charge on or off, with a live sample bill. */
export function TaxSettings({ value, onChange, onSave, busy, error }: {
  value: TaxConfig; onChange: (v: TaxConfig) => void; onSave: () => void; busy: boolean; error: string;
}) {
  const { gst, service, extra } = value;
  const set = <K extends keyof TaxConfig>(k: K, v: Partial<TaxConfig[K]> | TaxConfig[K]) =>
    onChange({ ...value, [k]: typeof v === "object" && v !== null ? { ...(value[k] as object), ...v } : v });
  const gstinBad = gst.on && gst.gstin.length > 0 && !GSTIN_RE.test(gst.gstin);
  const sample = computeBill(value, SAMPLE_ITEMS);
  const activeCount = [gst.on, service.on, extra.on, value.roundOff].filter(Boolean).length;

  return (
    <section className="card tx-card">
      <div className="tx-head">
        <div className="tx-head-icon"><ReceiptText size={22} /></div>
        <div>
          <h2>Taxes & charges</h2>
          <p>Turn on only what your restaurant needs. Every bill is calculated and printed automatically.</p>
        </div>
        <span className="tx-count">{activeCount ? `${activeCount} active` : "No taxes"}</span>
      </div>

      <div className="tx-grid">
        <div className="tx-options">
          <div className={"tx-option" + (gst.on ? " on" : "")}>
            <div className="tx-option-head">
              <span className="tx-badge">GST</span>
              <div><b>Goods & Services Tax</b><small>Splits into CGST + SGST on the bill. Needs your GSTIN.</small></div>
              <Toggle on={gst.on} onChange={(on) => set("gst", { on })} label="Charge GST" />
            </div>
            {gst.on && (
              <div className="tx-option-body">
                <div className="tx-field">
                  <span>GST rate</span>
                  <div className="tx-chips">{GST_RATES.map((r) => <button type="button" key={r} className={gst.rate === r ? "on" : ""} onClick={() => set("gst", { rate: r })}>{r}%</button>)}</div>
                  <small>Most restaurants charge 5%. Restaurants in hotels with room tariff above ₹7,500 charge 18%.</small>
                </div>
                <label className="tx-field">
                  <span>GSTIN</span>
                  <input className={gstinBad ? "invalid" : ""} maxLength={15} placeholder="22AAAAA0000A1Z5" value={gst.gstin} onChange={(e) => set("gst", { gstin: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "") })} />
                  {gstinBad && <small className="tx-error">A GSTIN has 15 characters, like 22AAAAA0000A1Z5.</small>}
                </label>
                <div className="tx-field">
                  <span>Show tax as</span>
                  <div className="tx-segment">
                    <button type="button" className={gst.mode === "split" ? "on" : ""} onClick={() => set("gst", { mode: "split" })}>CGST + SGST</button>
                    <button type="button" className={gst.mode === "igst" ? "on" : ""} onClick={() => set("gst", { mode: "igst" })}>IGST</button>
                  </div>
                </div>
                <div className="tx-inline">
                  <div><b>Menu prices already include GST</b><small>GST is shown as included instead of added on top.</small></div>
                  <Toggle on={gst.inclusive} onChange={(inclusive) => set("gst", { inclusive })} label="Menu prices include GST" />
                </div>
              </div>
            )}
          </div>

          <div className={"tx-option" + (service.on ? " on" : "")}>
            <div className="tx-option-head">
              <span className="tx-badge"><Sparkles size={15} /></span>
              <div><b>Service charge</b><small>A percentage of the item total, marked optional on the bill.</small></div>
              <Toggle on={service.on} onChange={(on) => set("service", { on })} label="Add service charge" />
            </div>
            {service.on && (
              <div className="tx-option-body">
                <div className="tx-field">
                  <span>Rate</span>
                  <div className="tx-chips">
                    {SERVICE_PRESETS.map((r) => <button type="button" key={r} className={service.rate === r ? "on" : ""} onClick={() => set("service", { rate: r })}>{r}%</button>)}
                    <label className="tx-custom"><input type="number" min={0} max={20} step={0.5} value={service.rate} onChange={(e) => set("service", { rate: Number(e.target.value) })} aria-label="Custom service charge" /><Percent size={14} /></label>
                  </div>
                </div>
                <p className="tx-note"><Info size={15} /> Under consumer guidelines in India, service charge must be voluntary. Guests can ask you to remove it.</p>
              </div>
            )}
          </div>

          <div className={"tx-option" + (extra.on ? " on" : "")}>
            <div className="tx-option-head">
              <span className="tx-badge"><Percent size={15} /></span>
              <div><b>Additional tax or cess</b><small>For VAT, a local cess or any other charge you need.</small></div>
              <Toggle on={extra.on} onChange={(on) => set("extra", { on })} label="Add another tax" />
            </div>
            {extra.on && (
              <div className="tx-option-body tx-two">
                <label className="tx-field"><span>Name on bill</span><input maxLength={30} placeholder="e.g. VAT" value={extra.name} onChange={(e) => set("extra", { name: e.target.value })} /></label>
                <label className="tx-field"><span>Rate (%)</span><input type="number" min={0} max={30} step={0.5} value={extra.rate || ""} placeholder="0" onChange={(e) => set("extra", { rate: Number(e.target.value) })} /></label>
              </div>
            )}
          </div>

          <div className={"tx-option" + (value.roundOff ? " on" : "")}>
            <div className="tx-option-head">
              <span className="tx-badge">₹</span>
              <div><b>Round off total</b><small>Rounds the final amount to the nearest rupee.</small></div>
              <Toggle on={value.roundOff} onChange={(v) => set("roundOff", v)} label="Round off total" />
            </div>
          </div>

          <label className="tx-field tx-prefix">
            <span>Invoice number prefix</span>
            <input maxLength={12} value={value.invoicePrefix} onChange={(e) => set("invoicePrefix", e.target.value.replace(/[^A-Za-z0-9/\-_]/g, ""))} />
            <small>Bills are numbered in order: {invoiceNumber(value.invoicePrefix, 1)}, {invoiceNumber(value.invoicePrefix, 2)}…</small>
          </label>
        </div>

        <aside className="tx-preview" aria-label="Sample bill">
          <p className="tx-preview-label"><Receipt size={15} /> SAMPLE BILL · ITEMS WORTH {money(SAMPLE_ITEMS)}</p>
          <div className="tx-preview-paper">
            <div className="tx-preview-title">{gst.on ? "TAX INVOICE" : "BILL"}<small>{invoiceNumber(value.invoicePrefix, 1)}</small></div>
            {gst.on && gst.gstin && <p className="tx-preview-gstin">GSTIN {gst.gstin}</p>}
            <BillSummary b={sample} compact />
          </div>
          <p className="tx-preview-note">Guests pay this amount at your counter. RestroView never handles the money.</p>
        </aside>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <div className="tx-actions">
        <small>Changes apply to new bills. Bills already issued keep their original amounts.</small>
        <button type="button" className="primary" disabled={busy || gstinBad} onClick={onSave}>{busy ? "Saving…" : "Save tax settings"}</button>
      </div>
    </section>
  );
}
