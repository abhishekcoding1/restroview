import { db } from "@/lib/auth";
import { IMMUTABLE, imageResponse } from "@/lib/images";

export const dynamic = "force-dynamic";

/** Serves a restaurant logo. URLs carry the shop version, so responses can be cached long-term. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("shop") ?? "";
  const row = await db().prepare("SELECT logo FROM shops WHERE id = ?").bind(id.slice(0, 40)).first<{ logo: string }>();
  return imageResponse(row?.logo, IMMUTABLE);
}
