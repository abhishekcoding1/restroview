import { db } from "@/lib/auth";
import { IMMUTABLE, imageResponse } from "@/lib/images";

export const dynamic = "force-dynamic";

/** Serves a menu item's food photo. URLs carry the photo's version, so responses can be cached long-term. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const row = await db().prepare("SELECT image FROM menu_images WHERE shop = ? AND item = ?")
    .bind((q.get("shop") ?? "").slice(0, 40), (q.get("item") ?? "").slice(0, 40)).first<{ image: string }>();
  return imageResponse(row?.image, IMMUTABLE);
}
