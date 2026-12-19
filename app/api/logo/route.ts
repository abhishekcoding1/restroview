import { db } from "../../auth";

export const dynamic = "force-dynamic";

/** Serves a restaurant logo. URLs carry the shop version, so responses can be cached long-term. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("shop") ?? "";
  const row = await db().prepare("SELECT logo FROM shops WHERE id = ?").bind(id.slice(0, 40)).first<{ logo: string }>();
  const match = row?.logo.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  if (!match) return new Response("Not found", { status: 404 });
  const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
  return new Response(bytes, {
    headers: { "Content-Type": match[1], "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
