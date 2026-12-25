"use client";
import { useRef, useState } from "react";
import { ImagePlus, Trash2, Utensils } from "lucide-react";

const MAX_CHARS = 240_000; // stays under the server's ~180 KB image limit

/** URL of a menu item's photo, or "" when it has none. */
export const photoUrl = (shop: string, item: { id: string; photo?: string }) =>
  item.photo ? `/api/menu-image?shop=${encodeURIComponent(shop)}&item=${encodeURIComponent(item.id)}&v=${item.photo}` : "";

/** Reads a food photo, centre-cropped to 4:3 and compressed as JPEG to fit the upload limit. */
export function readFoodPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error("Please choose a PNG, JPG or WebP photo."));
    if (file.size > 15_000_000) return reject(new Error("This photo is too large. Please choose one under 15 MB."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = 4 / 3;
      let sw = img.width, sh = img.height;
      if (sw / sh > ratio) sw = sh * ratio; else sh = sw / ratio;
      const sx = (img.width - sw) / 2, sy = (img.height - sh) / 2;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Could not read this photo."));
      for (const width of [960, 800, 640, 480]) {
        canvas.width = Math.min(width, Math.round(sw));
        canvas.height = Math.round(canvas.width / ratio);
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        for (const q of [0.82, 0.72, 0.6]) {
          const out = canvas.toDataURL("image/jpeg", q);
          if (out.length <= MAX_CHARS) return resolve(out);
        }
      }
      reject(new Error("Could not make this photo small enough. Try another one."));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read this photo.")); };
    img.src = url;
  });
}

/** A food photo, or a quiet placeholder when there is none. */
export function FoodImage({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return src
    ? <img className={"foodimg " + className} src={src} alt={alt} loading="lazy" decoding="async" />
    : <span className={"foodimg foodimg-empty " + className} aria-hidden="true"><Utensils size={22} /></span>;
}

/** Upload, change or remove a menu item's photo. `value` is a URL or data URL; "" means none. */
export function FoodPhotoPicker({ value, name, onChange, onError }: { value: string; name: string; onChange: (dataUrl: string) => void; onError: (message: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    setReading(true);
    try { onChange(await readFoodPhoto(file)); } catch (e) { onError((e as Error).message); } finally { setReading(false); if (input.current) input.current.value = ""; }
  };
  return (
    <div className="foodpicker">
      <button type="button" className="foodpicker-frame" onClick={() => input.current?.click()} aria-label={value ? "Change food photo" : "Upload food photo"}>
        {value ? <img src={value} alt={name ? `Photo of ${name}` : "Food photo"} /> : <span className="foodpicker-empty"><ImagePlus size={26} /><b>{reading ? "Preparing photo…" : "Upload a food photo"}</b><small>JPG, PNG or WebP · cropped to 4:3</small></span>}
      </button>
      <div className="foodpicker-actions">
        <button type="button" className="secondary smallbtn" disabled={reading} onClick={() => input.current?.click()}><ImagePlus size={15} /> {value ? "Change photo" : "Choose photo"}</button>
        {value && <button type="button" className="ghost smallbtn danger-text" onClick={() => onChange("")}><Trash2 size={15} /> Remove</button>}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
