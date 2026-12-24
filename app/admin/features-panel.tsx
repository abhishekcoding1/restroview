"use client";
import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardList, Gift, Grid2X2, LayoutDashboard, Link2, Lock, Palette, Receipt, Search, Sparkles, Users, Utensils } from "lucide-react";
import type { BusinessSummary } from "../business-access";
import { CORE_FEATURES, effectiveFeatures, FEATURE_INFO, FEATURE_KEYS, type FeatureKey, type Features } from "../model";

const ICONS: Record<FeatureKey, typeof Gift> = { ordering: ClipboardList, billing: Receipt, loyalty: Gift, staff: Users, branding: Palette };
const CORE_ICONS = [Utensils, Grid2X2, LayoutDashboard];
const DEFAULTS = "defaults";

const onCount = (f: Features) => FEATURE_KEYS.filter((k) => effectiveFeatures(f)[k]).length;
const initials = (name: string) => name.split(" ").filter(Boolean).map((s) => s[0]).slice(0, 2).join("").toUpperCase();

export default function FeaturesPanel({ businesses, defaults, selected, onSelect, onSave }: {
  businesses: BusinessSummary[];
  defaults: Features;
  selected: string;
  onSelect: (id: string) => void;
  /** Saves the features of a restaurant, or the defaults when id is empty. */
  onSave: (id: string, features: Features) => Promise<boolean>;
}) {
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState<FeatureKey | "all" | "">("");
  const visible = useMemo(
    () => businesses.filter((b) => b.status !== "Removed" && [b.name, b.ownerName, b.email].join(" ").toLowerCase().includes(query.toLowerCase())),
    [businesses, query],
  );
  const business = selected === DEFAULTS ? undefined : businesses.find((b) => b.id === selected);
  const current = business ? business.features : defaults;
  const effective = effectiveFeatures(current);

  const save = async (next: Features, key: FeatureKey | "all") => {
    setSaving(key);
    await onSave(business?.id ?? "", next);
    setSaving("");
  };

  return (
    <div className="feature-layout">
      <aside className="platform-card feature-list" aria-label="Choose a restaurant">
        <div className="search"><Search size={17} /><input placeholder="Search restaurants" aria-label="Search restaurants" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        <button className={"feature-target" + (selected === DEFAULTS ? " selected" : "")} onClick={() => onSelect(DEFAULTS)}>
          <span className="feature-avatar defaults"><Sparkles size={18} /></span>
          <span className="feature-target-text"><b>New restaurants</b><small>Default for every new sign-up</small></span>
          <span className="feature-count">{onCount(defaults)}/{FEATURE_KEYS.length}</span>
        </button>
        <div className="feature-list-label">RESTAURANTS · {visible.length}</div>
        <div className="feature-targets">
          {visible.map((b) => (
            <button key={b.id} className={"feature-target" + (selected === b.id ? " selected" : "")} onClick={() => onSelect(b.id)}>
              <span className="feature-avatar" style={{ background: b.logo ? "#fff" : b.accent }}>{b.logo ? <img src={b.logo} alt="" /> : initials(b.name)}</span>
              <span className="feature-target-text"><b>{b.name}</b><small><i className={"status-dot " + b.status.toLowerCase()} /> {b.status} · {b.ownerName}</small></span>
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
            <h2>{business ? business.name : "Default features for new restaurants"}</h2>
            <p>{business ? `${business.ownerName} · ${business.email}` : "Applied automatically when a new restaurant registers. Existing restaurants keep their own settings."}</p>
          </div>
          {business && <span className={"access-badge " + business.status.toLowerCase()}>{business.status}</span>}
        </header>

        <div className="feature-summary">
          <div className="feature-meter" aria-hidden="true"><i style={{ width: `${(onCount(current) / FEATURE_KEYS.length) * 100}%` }} /></div>
          <span><b>{onCount(current)} of {FEATURE_KEYS.length}</b> optional modules active</span>
          <button className="secondary smallbtn" disabled={!!saving || FEATURE_KEYS.every((k) => current[k])} onClick={() => save({ ordering: true, billing: true, loyalty: true, staff: true, branding: true }, "all")}>
            <CheckCircle2 size={15} /> Enable all
          </button>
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
                  {info.requires && <small className={"feature-dep" + (blocked ? " blocked" : "")}><Link2 size={13} /> {blocked ? `Inactive until ${FEATURE_INFO[info.requires].name} is on` : `Requires ${FEATURE_INFO[info.requires].name}`}</small>}
                </div>
                <span className={"feature-state" + (effective[k] ? " on" : "")}>{effective[k] ? "On" : blocked ? "Waiting" : "Off"}</span>
                <button
                  className="switch" role="switch" aria-checked={current[k]} data-on={current[k]} aria-label={`${info.name} for ${business?.name ?? "new restaurants"}`}
                  disabled={!!saving} onClick={() => save({ ...current, [k]: !current[k] }, k)}
                />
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
        <p className="plat-footnote"><Lock size={15} /> Changes apply immediately. Turned-off modules appear locked in the owner&apos;s dashboard, and guests and staff can no longer use them. No restaurant data is deleted.</p>
      </section>
    </div>
  );
}
