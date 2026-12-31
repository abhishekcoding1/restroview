"use client";
import { useEffect, useState } from "react";
import { Download, IndianRupee, ReceiptText, RefreshCw, ShoppingBag, Star, TrendingUp } from "lucide-react";
import { SALES_RANGES, type SalesRange, type SalesReport } from "@/lib/core/model";

const money = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const when = (n: number, range: SalesRange) =>
  new Date(n).toLocaleString("en-IN", range === "today" ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Paid bills, takings and best sellers for today, the last week, this month or all time. */
export default function SalesView({ shop, name }: { shop: string; name: string }) {
  const [range, setRange] = useState<SalesRange>("today");
  const [data, setData] = useState<SalesReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    fetch(`/api/workspace?sales=${encodeURIComponent(shop)}&range=${range}`, { cache: "no-store" })
      .then(async (r) => { const d = (await r.json()) as SalesReport & { error?: string }; if (!r.ok) throw new Error(d.error || "Could not load sales."); return d; })
      .then((d) => { if (live) { setData(d); setError(""); } })
      .catch((e: Error) => { if (live) setError(e.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [shop, range, tick]);

  const pick = (r: SalesRange) => { if (r !== range) { setLoading(true); setRange(r); } };
  const reload = () => { setLoading(true); setTick((t) => t + 1); };

  const exportCsv = () => {
    if (!data) return;
    const rows = [["Bill", "Table", "Paid at", "Method", "Items", "Rating", "Amount"], ...data.bills.map((b) => [b.invoice, b.table, new Date(b.paid).toLocaleString("en-IN"), b.method, b.items, b.rating ? String(b.rating) : "", String(b.amount)])];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${name.replace(/\W+/g, "-")}-sales-${range}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const s = data?.summary;
  const methodTotal = data?.methods.reduce((t, m) => t + m.amount, 0) || 0;
  return (
    <>
      <div className="pagehead"><div><h1>Sales</h1><p>Every paid bill, with takings and best sellers for the period you choose.</p></div>
        <div className="headactions"><button className="secondary" onClick={exportCsv} disabled={!data?.bills.length}><Download size={16} /> Export CSV</button><button className="secondary" onClick={reload}><RefreshCw size={16} /> Refresh</button></div></div>
      <div className="salesrange" role="tablist" aria-label="Period">
        {(Object.keys(SALES_RANGES) as SalesRange[]).map((r) => <button key={r} role="tab" aria-selected={range === r} className={range === r ? "on" : ""} onClick={() => pick(r)}>{SALES_RANGES[r]}</button>)}
      </div>
      {error && <p className="error">{error}</p>}
      <div className={"metrics salesmetrics" + (loading ? " loading" : "")} aria-busy={loading}>
        <div className="card metric"><div className="metricicon green"><IndianRupee size={20} /></div><span>Total sales</span><strong>{money(s?.revenue ?? 0)}</strong><small>{SALES_RANGES[range]}</small></div>
        <div className="card metric"><div className="metricicon blue"><ReceiptText size={20} /></div><span>Paid bills</span><strong>{s?.bills ?? 0}</strong><small>Average bill {money(s?.average ?? 0)}</small></div>
        <div className="card metric"><div className="metricicon orange"><ShoppingBag size={20} /></div><span>Orders</span><strong>{s?.orders ?? 0}</strong><small>{s?.items ?? 0} items sold</small></div>
        <div className="card metric"><div className="metricicon purple"><Star size={20} /></div><span>Guest rating</span><strong>{s?.ratings ? s.rating.toFixed(1) : "–"}</strong><small>{s?.ratings ?? 0} {s?.ratings === 1 ? "rating" : "ratings"}</small></div>
      </div>
      <div className="salesgrid">
        <section className="card"><div className="cardhead"><div><h2>Best sellers</h2><p>By quantity sold</p></div><TrendingUp size={19} className="muted" /></div>
          {data?.top.length ? <ol className="toplist">{data.top.map((t, i) => <li key={t.name}><span className="toprank">{i + 1}</span><b>{t.name}</b><small>{t.qty} sold</small><strong>{money(t.amount)}</strong><i style={{ width: `${(t.qty / data.top[0].qty) * 100}%` }} aria-hidden="true" /></li>)}</ol> : <p className="muted salesempty">No sales in this period yet.</p>}
        </section>
        <section className="card"><div className="cardhead"><div><h2>How guests paid</h2><p>Share of takings</p></div></div>
          {data?.methods.length ? <div className="methodlist">{data.methods.map((m) => <div key={m.method}><div className="between"><b>{m.method}</b><span>{money(m.amount)} · {m.bills} {m.bills === 1 ? "bill" : "bills"}</span></div><div className="methodbar"><i style={{ width: `${methodTotal ? (m.amount / methodTotal) * 100 : 0}%` }} /></div></div>)}</div> : <p className="muted salesempty">No payments in this period yet.</p>}
        </section>
      </div>
      <section className="card"><div className="cardhead"><div><h2>Paid bills</h2><p>{data ? `${data.bills.length}${data.bills.length === 300 ? "+ (latest 300)" : ""} ${data.bills.length === 1 ? "bill" : "bills"} · ${SALES_RANGES[range].toLowerCase()}` : "Loading…"}</p></div></div>
        {data?.bills.length ? <div className="tablewrap"><table><thead><tr><th>Bill</th><th>Table</th><th>Items</th><th>Paid</th><th>Method</th><th>Rating</th><th>Amount</th></tr></thead><tbody>
          {data.bills.map((b) => <tr key={b.id}><td><b>{b.invoice}</b></td><td>{b.table}</td><td><span className="itemsummary">{b.items || "—"}</span></td><td>{when(b.paid, range)}</td><td>{b.method}</td><td>{b.rating ? <span className="billrating"><Star size={11} /> {b.rating}</span> : "—"}</td><td><strong>{money(b.amount)}</strong></td></tr>)}
        </tbody></table></div> : <div className="empty"><div className="emptyicon"><ReceiptText size={28} /></div><h3>No paid bills {range === "all" ? "yet" : "in this period"}</h3><p>Bills appear here as soon as guests pay.</p></div>}
      </section>
    </>
  );
}
