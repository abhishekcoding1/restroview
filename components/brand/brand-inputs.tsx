"use client";
import { useRef } from "react";
import { Check, ImagePlus, Palette, Trash2 } from "lucide-react";
import { THEMES, themeName } from "@/lib/core/model";

export const MAX_LOGO_BYTES = 180_000;

/** Reads an image file as a data URL, or rejects with a readable message. */
export function readLogo(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error("Please choose a PNG, JPG or WebP image."));
    if (file.size > MAX_LOGO_BYTES) return reject(new Error("Please choose a logo under 180 KB."));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read this image."));
    reader.readAsDataURL(file);
  });
}

const initials = (name: string) => name.split(" ").filter(Boolean).map((s) => s[0]).slice(0, 2).join("").toUpperCase() || "TT";

export function LogoPicker({ value, name, accent, onChange, onError }: {
  value: string; name: string; accent: string; onChange: (logo: string) => void; onError: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="logo-picker">
      <div className="logo-picker-preview" style={{ background: value ? "#fff" : accent }}>
        {value ? <img src={value} alt="Restaurant logo preview" /> : <span>{initials(name)}</span>}
      </div>
      <div className="logo-picker-body">
        <div className="logo-picker-actions">
          <button type="button" className="secondary smallbtn" onClick={() => input.current?.click()}>
            <ImagePlus size={15} /> {value ? "Change logo" : "Upload logo"}
          </button>
          {value && <button type="button" className="ghost smallbtn danger-text" onClick={() => onChange("")}><Trash2 size={15} /> Remove</button>}
        </div>
        <small>PNG, JPG or WebP · up to 180 KB. Square images look best.</small>
        <input
          ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try { onChange(await readLogo(file)); } catch (err) { onError((err as Error).message); }
          }}
        />
      </div>
    </div>
  );
}

export function ThemePicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const custom = !THEMES.some((t) => t.color.toLowerCase() === value.toLowerCase());
  return (
    <div className="theme-picker">
      <div className="theme-swatches" role="radiogroup" aria-label="Theme colour">
        {THEMES.map((t) => {
          const on = t.color.toLowerCase() === value.toLowerCase();
          return (
            <button
              key={t.color} type="button" role="radio" aria-checked={on} title={t.name} aria-label={t.name}
              className={"theme-swatch" + (on ? " on" : "")} style={{ background: t.color }} onClick={() => onChange(t.color)}
            >
              {on && <Check size={16} strokeWidth={3} />}
            </button>
          );
        })}
        <label className={"theme-swatch theme-custom" + (custom ? " on" : "")} title="Custom colour" style={custom ? { background: value } : undefined}>
          {custom ? <Check size={16} strokeWidth={3} /> : <Palette size={16} />}
          <input type="color" aria-label="Custom theme colour" value={value} onChange={(e) => onChange(e.target.value)} />
        </label>
      </div>
      <div className="theme-caption"><i style={{ background: value }} /> {themeName(value)} <span>{value.toUpperCase()}</span></div>
    </div>
  );
}
