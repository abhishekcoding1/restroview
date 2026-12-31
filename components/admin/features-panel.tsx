"use client";
import { useMemo, useState } from "react";
import { Boxes, Check, ClipboardList, Crown, Gift, Grid2X2, LayoutDashboard, Link2, Lock, Minus, Palette, Plus, QrCode, Receipt, ScanLine, Search, Sparkles, Users, Utensils, X } from "lucide-react";
import type { BusinessSummary } from "@/lib/account/business-access";
import { ADDON_ONLY, CORE_FEATURES, effectiveFeatures, FEATURE_INFO, FEATURE_KEYS, TRIAL_PLAN, type FeatureKey, type Features } from "@/lib/core/model";
import { inr, planFeatures, type Pricing } from "@/lib/billing/pricing";

const ICONS: Record<FeatureKey, typeof Gift> = { ordering: ClipboardList, billing: Receipt, loyalty: Gift, staff: Users, branding: Palette, inventory: Boxes, upi: QrCode, qrdesign: ScanLine };
const CORE_ICONS = [Utensils, Grid2X2, LayoutDashboard];
const DEFAULTS = "defaults";

const onCount = (f: Features) => FEATURE_KEYS.filter((k) => effectiveFeatures(f)[k]).length;
const initials = (name: string) => name.split(" ").filter(Boolean).map((s) => s[0]).slice(0, 2).join("").toUpperCase();

/**
 * Feature access follows plans: pick a restaurant's plan and its modules switch on or off
 * automatically. "New restaurants" sets the plan every new sign-up starts on.
 */
export default function FeaturesPanel({ businesses, pricing, defaults, selected, onSelect, onSetPlan, onDefaultPlan, onEditPlans, onAddon }: {
  businesses: BusinessSummary[];
  pricing: Pricing;
  defaults: Features;
  selected: string;
  onSelect: (id: string) => void;
  onSetPlan: (id: string, plan: string) => Promise<boolean>;
  onDefaultPlan: (plan: string) => Promise<boolean>;
  onEditPlans: () => void;
  /** Give a restaurant one module outside its plan, or take it back. */
  onAddon: (id: string, feature: FeatureKey, on: boolean) => Promise<boolean>;
}) {
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState("");
  const plans = pricing.plans;
  const planName = (id: string) => (id === TRIAL_PLAN ? "Free trial" : plans.find((p) => p.id === id)?.name ?? "");
  const visible = useMemo(
    () => businesses.filter((b) => b.status !== "Removed" && [b.name, b.ownerName, b.email, planName(b.plan)].join(" ").toLowerCase().includes(query.toLowerCase())),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [businesses, query, plans],
  );
  const business = selected === DEFAULTS ? undefined : businesses.find((b) => b.id === selected);
  const currentPlan = business ? business.plan : pricing.defaultPlan;
  const plan = plans.find((p) => p.id === currentPlan);
  const current = business ? business.features : plan ? planFeatures(plan.features) : defaults;
  const effective = effectiveFeatures(current);

  const choose = async (id: string) => {
    if (id === currentPlan) return;
    setSaving(id || "none");
    if (business) await onSetPlan(business.id, id);
    else await onDefaultPlan(id);
    setSaving("");
  };

  const addon = async (k: FeatureKey, on: boolean) => {
    if (!business) return;
    setSaving("addon-" + k);
    await onAddon(business.id, k, on);
    setSaving("");
  };

  return (
    <div className="feature-layout">
      <aside className="platform-card feature-list" aria-label="Choose a restaurant">
        <div className="search"><Search size={17} /><input placeholder="Search restaurants or plans" aria-label="Search restaurants" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        <button className={"feature-target" + (selected === DEFAULTS ? " selected" : "")} onClick={() => onSelect(DEFAULTS)}>
          <span className="feature-avatar defaults"><Sparkles size={18} /></span>
          <span className="feature-target-text"><b>New restaurants</b><small>{planName(pricing.defaultPlan) ? `Start on ${planName(pricing.defaultPlan)}` : "Default for every new sign-up"}</small></span>
          <span className="feature-count">{onCount(plan && !business ? planFeatures(plan.features) : defaults)}/{FEATURE_KEYS.length}</span>
        </button>
        <div className="feature-list-label">RESTAURANTS · {visible.length}</div>
        <div className="feature-targets">
          {visible.map((b) => (
            <button key={b.id} className={"feature-target" + (selected === b.id ? " selected" : "")} onClick={() => onSelect(b.id)}>
              <span className="feature-avatar" style={{ background: b.logo ? "#fff" : b.accent }}>{b.logo ? <img src={b.logo} alt="" /> : initials(b.name)}</span>
              <span className="feature-target-text"><b>{b.name}</b><small><i className={"status-dot " + b.status.toLowerCase()} /> {b.status} · {planName(b.plan) || "No plan"}</small></span>
              <span className="feature-count">{onCount(b.features)}/{FEATURE_KEYS.length}</span>
            </button>
          ))}
          {!visible.length && <p className="feature-list-empty">{businesses.length ? "No restaurants match your search." : "Restaurants appear here as owners register."}</p>}
        </div>
      </aside>

      <section className="platform-card feature-panel">
        <header className="feature-panel-head">
          {business
            ? <span className="feature-avatar large" style={{ background: business.logo ? "#fff" : business.accent }}>{business.logo ? <img src={business.logo} alt="" /> : initials(business.name)}</span>
            : <span className="feature-avatar large defaults"><Sparkles size={24} /></span>}
          <div className="feature-panel-title">
            <h2>{business ? business.name : "Plan for new restaurants"}</h2>
            <p>{business ? `${business.ownerName} · ${business.email}` : "Every new restaurant starts on this plan. Existing restaurants keep their own plan."}</p>
          </div>
          {business && <span className={"access-badge " + business.status.toLowerCase()}>{business.status}</span>}
        </header>

        <div className="plan-picker-wrap">
          <div className="plan-picker-head">
            <h3><Crown size={16} /> {business ? "Plan" : "Starting plan"}</h3>
            <button className="ghost smallbtn" onClick={onEditPlans}>Edit plans & prices</button>
          </div>
          {plans.length ? (
            <div className="plan-picker" role="radiogroup" aria-label="Choose plan">
              {plans.map((p) => {
                const on = p.id === currentPlan;
                return (
                  <button key={p.id} role="radio" aria-checked={on} className={"plan-pick" + (on ? " on" : "")} disabled={!!saving} onClick={() => choose(p.id)}>
                    <span className="plan-pick-top"><b>{p.name}</b>{on ? <i><Check size={14} strokeWidth={3} /></i> : saving === p.id ? <small>Saving…</small> : null}</span>
                    <span className="plan-pick-price">{p.monthly ? <>{inr(p.monthly)}<small>/month</small></> : "Free"}</span>
                    <span className="plan-pick-count">{p.features.length} of {FEATURE_KEYS.length} modules{!p.active && " · hidden"}</span>
                  </button>
                );
              })}
            </div>
          ) : <p className="feature-list-empty">No plans yet. Create plans in Plans &amp; pricing.</p>}
          {!plan && <p className="plan-picker-note">{business ? "No plan assigned — this restaurant uses the standard features below until you choose a plan." : "No starting plan chosen — new restaurants get every module until you pick one."}</p>}
        </div>

        <div className="feature-summary">
          <div className="feature-meter" aria-hidden="true"><i style={{ width: `${(onCount(current) / FEATURE_KEYS.length) * 100}%` }} /></div>
          <span><b>{onCount(current)} of {FEATURE_KEYS.length}</b> modules included{plan ? ` in ${plan.name}` : ""}</span>
        </div>

        <div className="feature-rows">
          {FEATURE_KEYS.map((k) => {
            const info = FEATURE_INFO[k], Icon = ICONS[k];
            const blocked = current[k] && !effective[k];
            return (
              <div key={k} className={"feature-row" + (effective[k] ? " on" : "")}>
                <span className="feature-icon"><Icon size={20} /></span>
                <div className="feature-row-text">
                  <b>{info.name}</b>
                  <p>{info.description}</p>
                  {info.requires && <small className={"feature-dep" + (blocked ? " blocked" : "")}><Link2 size={13} /> {blocked ? `Inactive until ${FEATURE_INFO[info.requires].name} is in the plan` : `Requires ${FEATURE_INFO[info.requires].name}`}</small>}
                </div>
                {business && !business.planFeatures[k]
                  ? business.addons.includes(k)
                    ? <span className="feature-addon on"><span className="feature-included on"><Check size={15} strokeWidth={3} /> Add-on</span><button className="ghost smallbtn" disabled={!!saving} onClick={() => addon(k, false)}><X size={14} /> Remove</button></span>
                    : <span className="feature-addon"><span className="feature-included"><Minus size={15} /> Not in plan</span><button className="secondary smallbtn" disabled={!!saving} onClick={() => addon(k, true)}><Plus size={14} /> {saving === "addon-" + k ? "Adding…" : "Give as add-on"}</button></span>
                  : <span className={"feature-included" + (effective[k] ? " on" : "")}>{effective[k] ? <><Check size={15} strokeWidth={3} /> {business ? "In plan" : "Included"}</> : <><Minus size={15} /> {ADDON_ONLY.includes(k) ? "Add-on only" : "Not in plan"}</>}</span>}
              </div>
            );
          })}
        </div>

        <h3 className="feature-core-title"><Lock size={15} /> Always included</h3>
        <div className="feature-core">
          {CORE_FEATURES.map((c, i) => {
            const Icon = CORE_ICONS[i];
            return <div key={c.name}><span className="feature-icon small"><Icon size={17} /></span><div><b>{c.name}</b><small>{c.description}</small></div></div>;
          })}
        </div>
        <p className="plat-footnote"><Lock size={15} /> Modules follow the plan automatically. To give one restaurant something extra, use “Give as add-on”: it stays on even when their plan changes, until you remove it. No restaurant data is deleted when a module turns off.</p>
      </section>
    </div>
  );
}
