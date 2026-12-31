// Uploaded images (restaurant logos, UPI scanners) are stored in D1 as data URLs.

/** PNG, JPG or WebP data URL of at most ~180 KB. */
export const isValidImage = (v: string) => v.length <= 250000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

/** Serves a stored data URL as an image, or 404 when there is none. */
export function imageResponse(dataUrl: string | undefined | null, cache: string) {
  const match = dataUrl?.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  if (!match) return new Response("Not found", { status: 404 });
  const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { "Content-Type": match[1], "Cache-Control": cache, "X-Content-Type-Options": "nosniff" } });
}

export const IMMUTABLE = "public, max-age=31536000, immutable";
