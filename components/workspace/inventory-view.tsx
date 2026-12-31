"use client";
import { useState } from "react";
import { AlertTriangle, BookOpen, Boxes, ChefHat, Minus, PackagePlus, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { platesLeft, stockState, UNIT_KEYS, UNITS, type InventoryItem, type MenuItem, type RecipeLine, type Unit } from "@/lib/core/model";

type Act = (action: string, data?: Record<string, unknown>, message?: string) => Promise<boolean>;
type Draft = { id?: string; name: string; unit: Unit; stock: string; lowAt: string };
type Adjust = { item: InventoryItem; mode: "add" | "remove" | "set"; amount: string };
type RecipeDraft = { dish: MenuItem; rows: { item: string; qty: string }[] };

const fmt = (n: number) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const amountOf = (i: Pick<InventoryItem, "stock" | "unit">) => `${fmt(i.stock)} ${UNITS[i.unit].label}`;

function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  return (
    <div className="modalback" onClick={close}>
      <section className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modalhead"><h2>{title}</h2><button className="iconbutton" onClick={close} aria-label="Close"><X /></button></div>
        {children}
      </section>
    </div>
  );
}

const StockPill = ({ i }: { i: InventoryItem }) => {
  const s = stockState(i);
  return <span className={"pill stock-" + s.toLowerCase()}><i />{s === "OK" ? "In stock" : s === "Low" ? "Running low" : "Out of stock"}</span>;
};

/**
 * Inventory & recipes: ingredients with their stock, and what each dish uses. When the kitchen
 * accepts an order, the server takes the recipe amounts off stock; this page shows what is left
 * and how many more plates each dish can make.
 */
export default function InventoryView({ menu, stock, busy, act }: { menu: MenuItem[]; stock: InventoryItem[]; busy: boolean; act: Act }) {
  const [tab, setTab] = useState<"stock" | "recipes">("stock");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [adjust, setAdjust] = useState<Adjust | null>(null);
  const [recipe, setRecipe] = useState<RecipeDraft | null>(null);
  const [remove, setRemove] = useState<InventoryItem | null>(null);

  const low = stock.filter((i) => stockState(i) === "Low"), out = stock.filter((i) => stockState(i) === "Out");
  const withRecipe = menu.filter((m) => m.recipe?.length);
  const q = search.toLowerCase();
  const shownStock = stock.filter((i) => i.name.toLowerCase().includes(q));
  const shownMenu = menu.filter((m) => m.name.toLowerCase().includes(q));
  const usedBy = (id: string) => menu.filter((m) => m.recipe?.some((r) => r.item === id)).length;
  const nameOf = (id: string) => stock.find((s) => s.id === id);

  const newItem = () => setDraft({ name: "", unit: "kg", stock: "", lowAt: "" });
  const openRecipe = (dish: MenuItem) => setRecipe({ dish, rows: dish.recipe?.length ? dish.recipe.map((r) => ({ item: r.item, qty: String(r.qty) })) : [{ item: "", qty: "" }] });

  const saveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (await act("stockSave", { id: draft.id ?? "", name: draft.name, unit: draft.unit, lowAt: draft.lowAt || 0, stock: draft.stock }, "Saved")) setDraft(null);
  };
  const saveAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjust) return;
    const n = Number(adjust.amount) || 0;
    if (await act("stockAdjust", { id: adjust.item.id, mode: adjust.mode === "set" ? "set" : "add", amount: adjust.mode === "remove" ? -n : n }, "Stock updated")) setAdjust(null);
  };
  const saveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipe) return;
    const lines: RecipeLine[] = recipe.rows.filter((r) => r.item || r.qty).map((r) => ({ item: r.item, qty: Number(r.qty) || 0 }));
    if (await act("recipe", { id: recipe.dish.id, recipe: lines }, "Recipe saved")) setRecipe(null);
  };

  const preview = adjust ? (() => {
    const n = Number(adjust.amount) || 0;
    const next = adjust.mode === "set" ? n : Math.max(0, adjust.item.stock + (adjust.mode === "remove" ? -n : n));
    return amountOf({ stock: next, unit: adjust.item.unit });
  })() : "";

  return (
    <>
      <div className="pagehead">
        <div><h1>Inventory &amp; recipes</h1><p>Know what is in your kitchen. Stock goes down on its own when the kitchen accepts an order.</p></div>
        <div className="headactions">
          {stock.length > 0 && <button className="secondary" onClick={() => setTab("recipes")}><BookOpen size={16} /> Recipes</button>}
          <button className="primary" onClick={newItem}><Plus size={18} /> Add ingredient</button>
        </div>
      </div>

      {!stock.length ? (
        <section className="card inv-start">
          <span className="inv-start-icon"><Boxes size={28} /></span>
          <h2>Set up your kitchen stock in 3 steps</h2>
          <ol>
            <li><b>1</b><div><strong>Add your ingredients</strong><small>Paneer, rice, milk, buns: with how much you have now.</small></div></li>
            <li><b>2</b><div><strong>Set a recipe for each dish</strong><small>For example, one Paneer Tikka uses 150 g paneer and 20 ml cream.</small></div></li>
            <li><b>3</b><div><strong>That is it</strong><small>Every accepted order takes its ingredients off stock, and you see what is running low.</small></div></li>
          </ol>
          <button className="primary" onClick={newItem}><Plus size={18} /> Add your first ingredient</button>
        </section>
      ) : (
        <>
          <div className="metrics inv-metrics">
            <div className="card metric"><div className="metricicon blue"><Boxes size={20} /></div><span>Ingredients</span><strong>{stock.length}</strong><small>in your stock list</small></div>
            <div className="card metric"><div className="metricicon orange"><AlertTriangle size={20} /></div><span>Running low</span><strong>{low.length}</strong><small>{low.length ? low.slice(0, 2).map((i) => i.name).join(", ") + (low.length > 2 ? "…" : "") : "Nothing low"}</small></div>
            <div className="card metric"><div className="metricicon purple"><Minus size={20} /></div><span>Out of stock</span><strong>{out.length}</strong><small>{out.length ? "Buy these soon" : "All good"}</small></div>
            <div className="card metric"><div className="metricicon green"><ChefHat size={20} /></div><span>Dishes with a recipe</span><strong>{withRecipe.length}/{menu.length}</strong><small>{menu.length - withRecipe.length ? `${menu.length - withRecipe.length} still need one` : "All set"}</small></div>
          </div>

          <div className="filterbar inv-bar">
            <div className="salesrange" role="tablist" aria-label="Inventory view">
              <button role="tab" aria-selected={tab === "stock"} className={tab === "stock" ? "on" : ""} onClick={() => setTab("stock")}>Stock <b>{stock.length}</b></button>
              <button role="tab" aria-selected={tab === "recipes"} className={tab === "recipes" ? "on" : ""} onClick={() => setTab("recipes")}>Recipes <b>{withRecipe.length}</b></button>
            </div>
            <div className="search"><Search size={17} /><input placeholder={tab === "stock" ? "Search ingredients" : "Search dishes"} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          </div>

          {tab === "stock" ? (
            <div className="card">
              <div className="tablewrap">
                <table className="inv-table">
                  <thead><tr><th>Ingredient</th><th>In stock</th><th>Alert at</th><th>Status</th><th>Update stock</th><th /></tr></thead>
                  <tbody>
                    {shownStock.map((i) => (
                      <tr key={i.id} className={"inv-row " + stockState(i).toLowerCase()}>
                        <td><b>{i.name}</b><small>{usedBy(i.id) ? `Used in ${usedBy(i.id)} dish${usedBy(i.id) === 1 ? "" : "es"}` : "Not in a recipe yet"}</small></td>
                        <td><strong className="inv-amount">{amountOf(i)}</strong></td>
                        <td>{i.lowAt ? amountOf({ stock: i.lowAt, unit: i.unit }) : "—"}</td>
                        <td><StockPill i={i} /></td>
                        <td>
                          <div className="inv-actions">
                            <button className="primary smallbtn" onClick={() => setAdjust({ item: i, mode: "add", amount: "" })}><PackagePlus size={15} /> Add stock</button>
                            <button className="secondary smallbtn" onClick={() => setAdjust({ item: i, mode: "remove", amount: "" })}><Minus size={15} /> Remove</button>
                          </div>
                        </td>
                        <td className="inv-tools">
                          <button className="iconbutton" aria-label={"Edit " + i.name} title="Edit" onClick={() => setDraft({ id: i.id, name: i.name, unit: i.unit, stock: String(i.stock), lowAt: i.lowAt ? String(i.lowAt) : "" })}><Pencil size={16} /></button>
                          <button className="iconbutton" aria-label={"Delete " + i.name} title="Delete" onClick={() => setRemove(i)}><Trash2 size={16} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!shownStock.length && <p className="inv-none">No ingredient matches “{search}”.</p>}
            </div>
          ) : (
            <div className="inv-dishes">
              {shownMenu.map((m) => {
                const left = platesLeft(m, stock);
                const state = left === null ? "none" : left === 0 ? "out" : left <= 5 ? "low" : "ok";
                return (
                  <article key={m.id} className={"card inv-dish " + state}>
                    <div className="between"><span className="eyebrow">{m.category}</span>
                      <span className={"inv-left " + state}>{left === null ? "No recipe yet" : left === 0 ? "Out of stock" : `Can make ${left} more`}</span>
                    </div>
                    <h3>{m.name}</h3>
                    {m.recipe?.length ? (
                      <ul className="inv-chips">{m.recipe.map((r) => { const i = nameOf(r.item); return i ? <li key={r.item}>{fmt(r.qty)} {UNITS[i.unit].recipe} <b>{i.name}</b></li> : null; })}</ul>
                    ) : <p className="muted">Tell us what one plate uses and stock updates by itself.</p>}
                    <button className={(m.recipe?.length ? "secondary" : "primary") + " smallbtn"} onClick={() => openRecipe(m)}><ChefHat size={15} /> {m.recipe?.length ? "Edit recipe" : "Set recipe"}</button>
                  </article>
                );
              })}
              {!menu.length && <p className="inv-none">Add dishes in Menu management first, then set their recipes here.</p>}
            </div>
          )}
        </>
      )}

      {draft && (
        <Modal title={draft.id ? "Edit ingredient" : "Add ingredient"} close={() => setDraft(null)}>
          <form onSubmit={saveItem}>
            <label className="field"><span>Ingredient name</span><input autoFocus required maxLength={40} placeholder="e.g. Paneer" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            <label className="field"><span>Measured in</span>
              <select value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as Unit })}>{UNIT_KEYS.map((u) => <option key={u} value={u}>{UNITS[u].label}</option>)}</select>
            </label>
            <div className="formrow">
              <label className="field"><span>{draft.id ? "Stock now" : "How much you have now"}</span><span className="inv-input"><input type="number" min="0" step="any" inputMode="decimal" placeholder="0" value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} /><em>{UNITS[draft.unit].label}</em></span></label>
              <label className="field"><span>Warn me at</span><span className="inv-input"><input type="number" min="0" step="any" inputMode="decimal" placeholder="Optional" value={draft.lowAt} onChange={(e) => setDraft({ ...draft, lowAt: e.target.value })} /><em>{UNITS[draft.unit].label}</em></span></label>
            </div>
            <p className="small inv-hint">Recipes use {UNITS[draft.unit].recipe === draft.unit ? draft.unit : `${UNITS[draft.unit].recipe} (1 ${UNITS[draft.unit].label} = ${UNITS[draft.unit].per} ${UNITS[draft.unit].recipe})`}. You will see “Running low” when stock reaches the warning level.</p>
            <button className="primary wide" disabled={busy}>{busy ? "Saving…" : draft.id ? "Save ingredient" : "Add ingredient"}</button>
          </form>
        </Modal>
      )}

      {adjust && (
        <Modal title={adjust.item.name} close={() => setAdjust(null)}>
          <form onSubmit={saveAdjust}>
            <div className="salesrange inv-modes" role="tablist" aria-label="How to update stock">
              {([["add", "Bought more"], ["remove", "Used / wasted"], ["set", "Counted stock"]] as const).map(([k, label]) => (
                <button type="button" key={k} role="tab" aria-selected={adjust.mode === k} className={adjust.mode === k ? "on" : ""} onClick={() => setAdjust({ ...adjust, mode: k, amount: "" })}>{label}</button>
              ))}
            </div>
            <p className="small inv-now">In stock now: <b>{amountOf(adjust.item)}</b></p>
            <label className="field"><span>{adjust.mode === "add" ? "How much did you buy?" : adjust.mode === "remove" ? "How much was used or wasted?" : "How much is there now?"}</span>
              <span className="inv-input big"><input autoFocus required type="number" min="0" step="any" inputMode="decimal" value={adjust.amount} onChange={(e) => setAdjust({ ...adjust, amount: e.target.value })} /><em>{UNITS[adjust.item.unit].label}</em></span>
            </label>
            {adjust.mode !== "set" && <div className="inv-quick">{[1, 5, 10, 25].map((n) => <button type="button" key={n} className="secondary smallbtn" onClick={() => setAdjust({ ...adjust, amount: String((Number(adjust.amount) || 0) + n) })}>+{n}</button>)}</div>}
            {adjust.amount !== "" && <p className="inv-preview">New stock: <b>{preview}</b></p>}
            <button className="primary wide" disabled={busy || adjust.amount === ""}>{busy ? "Saving…" : "Update stock"}</button>
          </form>
        </Modal>
      )}

      {recipe && (
        <Modal title={"Recipe · " + recipe.dish.name} close={() => setRecipe(null)}>
          {!stock.length ? (
            <div className="inv-empty-recipe"><p>Add your ingredients first, then come back to set this recipe.</p><button className="primary wide" onClick={() => { setRecipe(null); newItem(); }}><Plus size={17} /> Add ingredient</button></div>
          ) : (
            <form onSubmit={saveRecipe}>
              <p className="small inv-hint">What <b>one plate</b> uses. Each time the kitchen accepts an order of {recipe.dish.name}, this comes off stock.</p>
              <div className="inv-recipe">
                {recipe.rows.map((r, n) => {
                  const i = nameOf(r.item);
                  const setRow = (patch: Partial<typeof r>) => setRecipe({ ...recipe, rows: recipe.rows.map((x, j) => (j === n ? { ...x, ...patch } : x)) });
                  return (
                    <div className="inv-recipe-row" key={n}>
                      <select aria-label="Ingredient" value={r.item} onChange={(e) => setRow({ item: e.target.value })}>
                        <option value="">Choose ingredient</option>
                        {stock.map((s) => <option key={s.id} value={s.id} disabled={s.id !== r.item && recipe.rows.some((x) => x.item === s.id)}>{s.name}</option>)}
                      </select>
                      <span className="inv-input"><input aria-label="Amount per plate" type="number" min="0" step="any" inputMode="decimal" placeholder="0" value={r.qty} onChange={(e) => setRow({ qty: e.target.value })} /><em>{i ? UNITS[i.unit].recipe : "qty"}</em></span>
                      <button type="button" className="iconbutton" aria-label="Remove ingredient" onClick={() => setRecipe({ ...recipe, rows: recipe.rows.filter((_, j) => j !== n) })}><Trash2 size={16} /></button>
                    </div>
                  );
                })}
              </div>
              {recipe.rows.length < 25 && <button type="button" className="ghost smallbtn inv-addrow" onClick={() => setRecipe({ ...recipe, rows: [...recipe.rows, { item: "", qty: "" }] })}><Plus size={15} /> Add another ingredient</button>}
              <button className="primary wide" disabled={busy}>{busy ? "Saving…" : "Save recipe"}</button>
            </form>
          )}
        </Modal>
      )}

      {remove && (
        <Modal title="Delete ingredient?" close={() => setRemove(null)}>
          <p>{remove.name} will be removed from your stock list{usedBy(remove.id) ? ` and from ${usedBy(remove.id)} recipe${usedBy(remove.id) === 1 ? "" : "s"}` : ""}.</p>
          <button className="primary wide danger" disabled={busy} onClick={async () => { if (await act("stockDelete", { id: remove.id }, "Ingredient removed")) setRemove(null); }}><Trash2 size={16} /> Delete {remove.name}</button>
        </Modal>
      )}
    </>
  );
}
