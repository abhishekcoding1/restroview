"use client";
import { useEffect, useRef } from "react";
import { DEFAULT_QR_TEXT, type QrDesign, type QrStyle } from "@/lib/core/model";
import { qrMatrix } from "@/lib/core/qr";

/** Card size in pixels: prints sharp at A6 and looks crisp on any screen. */
const W = 600, H = 840;

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
/** Relative luminance, 0 (black) to 1 (white). */
const luminance = (c: string) => {
  const [r, g, b] = hex(c).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** The code itself is always black on white: every phone camera reads it, whatever the card's theme. */
const QR_INK = "#000000";
/** Dark text in the theme colour, or deep navy when the colour is too light to read on white. */
const inkOf = (c: string) => (luminance(c) < 0.2 ? c : "#142d3e");
const mix = (c: string, to: string, t: number) => {
  const a = hex(c), b = hex(to);
  return "#" + a.map((v, i) => Math.round((v + (b[i] - v) * t) * 255).toString(16).padStart(2, "0")).join("");
};

/** The style a restaurant's cards use: its saved design with the add-on, otherwise classic in its colour. */
export const qrStyleOf = (saved: QrStyle | undefined, allowed: boolean, accent: string): QrStyle =>
  allowed && saved ? saved : { design: "classic", color: accent, text: DEFAULT_QR_TEXT };

type CardText = { restaurant: string; table: string; link: string; logo?: string };

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Writes one line centred at y, shrinking the font until it fits the width. */
function fitText(ctx: CanvasRenderingContext2D, text: string, y: number, max: number, size: number, weight: number, family = "Inter, Arial, sans-serif") {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${family}`; s -= 2; } while (ctx.measureText(text).width > max && s > 14);
  ctx.fillText(text, W / 2, y);
}

/** Letter-spaced capitals, centred (canvas letterSpacing is not in every browser yet). */
function spaced(ctx: CanvasRenderingContext2D, text: string, y: number, size: number, gap: number, weight = 800) {
  ctx.font = `${weight} ${size}px Inter, Arial, sans-serif`;
  const chars = [...text.toUpperCase()];
  const widths = chars.map((c) => ctx.measureText(c).width);
  let total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
  let scale = 1;
  if (total > W - 90) { scale = (W - 90) / total; total = W - 90; }
  let x = W / 2 - total / 2;
  ctx.textAlign = "left";
  chars.forEach((c, i) => { ctx.save(); ctx.translate(x, y); ctx.scale(scale, 1); ctx.fillText(c, 0, 0); ctx.restore(); x += (widths[i] + gap) * scale; });
  ctx.textAlign = "center";
}

/** The scannable code: black modules on a white (or cream) panel. The theme never touches it. */
function drawQr(ctx: CanvasRenderingContext2D, link: string, x: number, y: number, size: number, panel = "#ffffff") {
  ctx.fillStyle = panel;
  roundRect(ctx, x, y, size, size, 24); ctx.fill();
  try {
    const m = qrMatrix(link), quiet = 2, n = m.length + quiet * 2, cell = Math.floor((size - 28) / n), off = (size - cell * n) / 2;
    ctx.fillStyle = QR_INK;
    m.forEach((row, r) => row.forEach((on, c) => { if (on) ctx.fillRect(x + off + (c + quiet) * cell, y + off + (r + quiet) * cell, cell, cell); }));
  } catch { /* link too long: leave the panel empty */ }
}

/** Scanner-style corner brackets around the code, in the card's theme colour. */
function drawFrame(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string, gap = 14, len = 38, width = 5) {
  const a = x - gap, b = y - gap, s = size + gap * 2, r = 14;
  ctx.save();
  ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const [cx, cy, dx, dy] of [[a, b, 1, 1], [a + s, b, -1, 1], [a, b + s, 1, -1], [a + s, b + s, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * len);
    ctx.lineTo(cx, cy + dy * r);
    ctx.quadraticCurveTo(cx, cy, cx + dx * r, cy);
    ctx.lineTo(cx + dx * len, cy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBadge(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null, restaurant: string, cx: number, cy: number, size: number, colour: string, ring: string) {
  ctx.save();
  ctx.fillStyle = ring;
  roundRect(ctx, cx - size / 2 - 5, cy - size / 2 - 5, size + 10, size + 10, 26); ctx.fill();
  roundRect(ctx, cx - size / 2, cy - size / 2, size, size, 22);
  ctx.clip();
  if (logo) {
    ctx.fillStyle = "#fff"; ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
    const k = Math.min(size / logo.width, size / logo.height), w = logo.width * k, h = logo.height * k;
    ctx.drawImage(logo, cx - w / 2, cy - h / 2, w, h);
  } else {
    ctx.fillStyle = colour; ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
    ctx.fillStyle = "#fff"; ctx.font = `800 ${size * 0.38}px Inter, Arial, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(restaurant.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase(), cx, cy + 2);
    ctx.textBaseline = "alphabetic";
  }
  ctx.restore();
}

/** Paints a table QR card in one of the four designs. */
export function paintCard(canvas: HTMLCanvasElement, style: QrStyle, t: CardText, logo: HTMLImageElement | null) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const c = style.color, text = style.text || DEFAULT_QR_TEXT;
  ctx.textAlign = "center";
  const design: QrDesign = style.design;

  if (design === "bold") {
    ctx.fillStyle = c; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = mix(c, "#ffffff", 0.12);
    ctx.beginPath(); ctx.arc(W - 40, 60, 170, 0, Math.PI * 2); ctx.fill();
    drawBadge(ctx, logo, t.restaurant, W / 2, 104, 92, mix(c, "#000000", 0.25), "#ffffff");
    ctx.fillStyle = "#ffffff"; fitText(ctx, t.restaurant, 206, W - 80, 36, 800);
    ctx.fillStyle = "#ffffffcc"; spaced(ctx, "Table", 252, 17, 5, 700);
    ctx.fillStyle = "#ffffff"; fitText(ctx, t.table.replace(/^table\s*/i, "") || t.table, 318, W - 80, 66, 900);
    drawQr(ctx, t.link, 145, 360, 310);
    drawFrame(ctx, 145, 360, 310, "#ffffff");
    ctx.fillStyle = "#ffffff"; spaced(ctx, text, 738, 19, 3);
    ctx.fillStyle = "#ffffffb3"; ctx.font = "500 15px Inter, Arial, sans-serif"; ctx.fillText("Point your phone camera at the code", W / 2, 768);
    ctx.fillStyle = "#ffffff80"; ctx.font = "600 13px Inter, Arial, sans-serif"; ctx.fillText("Powered by RestroView", W / 2, 808);
    return;
  }

  if (design === "elegant") {
    const bg = luminance(c) < 0.12 ? c : "#0b2a43", gold = "#e6b34a";
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = gold; ctx.lineWidth = 3; roundRect(ctx, 26, 26, W - 52, H - 52, 22); ctx.stroke();
    ctx.lineWidth = 1.2; roundRect(ctx, 38, 38, W - 76, H - 76, 16); ctx.stroke();
    drawBadge(ctx, logo, t.restaurant, W / 2, 118, 84, mix(bg, "#ffffff", 0.15), gold);
    ctx.fillStyle = gold; fitText(ctx, t.restaurant, 222, W - 120, 40, 700, "Georgia, 'Times New Roman', serif");
    ctx.fillStyle = "#f4e6c4"; ctx.font = "italic 400 24px Georgia, 'Times New Roman', serif"; ctx.fillText(t.table, W / 2, 262);
    ctx.strokeStyle = gold; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(220, 290); ctx.lineTo(380, 290); ctx.stroke();
    drawQr(ctx, t.link, 150, 326, 300, "#fffdf7");
    drawFrame(ctx, 150, 326, 300, gold, 14, 34, 3);
    ctx.fillStyle = gold; spaced(ctx, text, 702, 17, 4, 700);
    ctx.fillStyle = "#f4e6c4bb"; ctx.font = "italic 400 17px Georgia, 'Times New Roman', serif"; ctx.fillText("Point your phone camera at the code", W / 2, 734);
    ctx.fillStyle = "#f4e6c480"; ctx.font = "500 13px Inter, Arial, sans-serif"; ctx.fillText("Powered by RestroView", W / 2, 784);
    return;
  }

  if (design === "minimal") {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = c; ctx.lineWidth = 6; roundRect(ctx, 22, 22, W - 44, H - 44, 28); ctx.stroke();
    ctx.fillStyle = "#6b7c8a"; spaced(ctx, t.restaurant, 110, 20, 4, 700);
    ctx.fillStyle = "#142d3e"; fitText(ctx, t.table, 186, W - 100, 58, 300);
    drawQr(ctx, t.link, 130, 246, 340);
    drawFrame(ctx, 130, 246, 340, c, 16, 40, 5);
    ctx.fillStyle = c; ctx.fillRect(W / 2 - 30, 636, 60, 4);
    ctx.fillStyle = "#142d3e"; spaced(ctx, text, 690, 18, 3, 700);
    ctx.fillStyle = "#6b7c8a"; ctx.font = "500 15px Inter, Arial, sans-serif"; ctx.fillText("Point your phone camera at the code", W / 2, 722);
    ctx.fillStyle = "#9aa8b4"; ctx.font = "500 13px Inter, Arial, sans-serif"; ctx.fillText("Powered by RestroView", W / 2, 784);
    return;
  }

  // Classic
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  // Tinted header that curves into the white body, so the table pill sits on the edge.
  ctx.fillStyle = mix(c, "#ffffff", 0.88);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 230); ctx.quadraticCurveTo(W / 2, 290, 0, 230); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = mix(c, "#ffffff", 0.75); ctx.setLineDash([10, 8]); ctx.lineWidth = 3; roundRect(ctx, 16, 16, W - 32, H - 32, 26); ctx.stroke(); ctx.setLineDash([]);
  drawBadge(ctx, logo, t.restaurant, W / 2, 104, 86, c, "#ffffff");
  ctx.fillStyle = "#142d3e"; fitText(ctx, t.restaurant, 208, W - 90, 36, 800);
  ctx.font = "800 22px Inter, Arial, sans-serif";
  const tw = Math.min(W - 120, ctx.measureText(t.table).width + 48);
  ctx.fillStyle = c; roundRect(ctx, W / 2 - tw / 2, 230, tw, 46, 23); ctx.fill();
  ctx.fillStyle = luminance(c) > 0.55 ? "#142d3e" : "#ffffff"; fitText(ctx, t.table, 261, tw - 24, 22, 800);
  drawQr(ctx, t.link, 135, 318, 330);
  drawFrame(ctx, 135, 318, 330, c);
  ctx.fillStyle = inkOf(c); spaced(ctx, text, 716, 19, 3);
  ctx.fillStyle = "#657686"; ctx.font = "500 15px Inter, Arial, sans-serif"; ctx.fillText("Point your phone camera at the code", W / 2, 748);
  ctx.fillStyle = "#9aa8b4"; ctx.font = "500 13px Inter, Arial, sans-serif"; ctx.fillText("Powered by RestroView", W / 2, 792);
}

/** A table QR card, painted on a canvas so the same pixels can be downloaded and printed. */
export function QrCard({ style, restaurant, table, link, logo, className }: CardText & { style: QrStyle; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let live = true;
    paintCard(canvas, style, { restaurant, table, link }, null);
    if (logo) {
      const img = new Image();
      img.onload = () => { if (live) paintCard(canvas, style, { restaurant, table, link }, img); };
      img.src = logo;
    }
    return () => { live = false; };
  }, [style, restaurant, table, link, logo]);
  return <canvas ref={ref} className={"qrcard-canvas " + (className ?? "")} role="img" aria-label={`QR card for ${table} at ${restaurant}`} />;
}

/** Saves a painted card as a PNG file. */
export function downloadCard(canvas: HTMLCanvasElement | null, name: string) {
  if (!canvas) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = name.replace(/\s+/g, "-") + "-QR-card.png";
  a.click();
}
