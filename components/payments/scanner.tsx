"use client";
import { useRef, useState } from "react";
import { ImagePlus, QrCode, Trash2 } from "lucide-react";

const MAX_CHARS = 240_000; // stays under the server's ~180 KB image limit
const MAX_SIDE = 900;

/**
 * Reads a UPI scanner photo or screenshot as a data URL, scaled down so it fits the upload limit
 * while staying sharp enough to scan.
 */
export function readScanner(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error("Please choose a PNG, JPG or WebP image."));
    if (file.size > 8_000_000) return reject(new Error("This image is too large. Please choose one under 8 MB."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Could not read this image."));
      for (const side of [MAX_SIDE, 720, 560]) {
        const scale = Math.min(1, side / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        for (const out of [canvas.toDataURL("image/png"), canvas.toDataURL("image/jpeg", 0.9), canvas.toDataURL("image/jpeg", 0.8)]) {
          if (out.length <= MAX_CHARS) return resolve(out);
        }
      }
      reject(new Error("Could not make this image small enough. Try a cropped screenshot of the QR code."));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read this image.")); };
    img.src = url;
  });
}

/** Upload, replace or remove a UPI scanner image. Saves as soon as a file is picked. */
export function ScannerPicker({ value, onSave, busy, hint }: {
  value: string; busy?: boolean; hint?: string;
  /** Data URL of the new scanner, or "" to remove it. Resolve false to show nothing else. */
  onSave: (qr: string) => Promise<unknown> | void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  return (
    <div className="scanner-picker">
      <div className={"scanner-preview" + (value ? "" : " empty")}>
        {value ? <img src={value} alt="Uploaded UPI scanner" /> : <QrCode size={30} aria-hidden="true" />}
      </div>
      <div className="scanner-body">
        <b>{value ? "Scanner uploaded" : "No scanner uploaded"}</b>
        <small>{hint ?? "Upload the QR code from your UPI or bank app (PhonePe, Paytm, GPay, BharatPe…). A screenshot works."}</small>
        <div className="scanner-actions">
          <button type="button" className="secondary smallbtn" disabled={busy} onClick={() => input.current?.click()}>
            <ImagePlus size={15} /> {value ? "Replace" : "Upload scanner"}
          </button>
          {value && <button type="button" className="ghost smallbtn danger-text" disabled={busy} onClick={() => onSave("")}><Trash2 size={15} /> Remove</button>}
        </div>
        {error && <small className="error" role="alert">{error}</small>}
      </div>
      <input
        ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setError("");
          try { await onSave(await readScanner(file)); } catch (err) { setError((err as Error).message); }
        }}
      />
    </div>
  );
}

/** The uploaded scanner as guests or owners see it at payment. */
export function ScannerCard({ src, title, detail }: { src: string; title: string; detail: string }) {
  return (
    <div className="scanner-card">
      <img src={src} alt="UPI scanner" />
      <div><b>{title}</b><small>{detail}</small></div>
    </div>
  );
}
