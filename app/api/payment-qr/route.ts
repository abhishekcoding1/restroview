import { db } from "@/lib/account/auth";
import { IMMUTABLE, imageResponse } from "@/lib/core/images";

export const dynamic = "force-dynamic";

/**
 * Serves an uploaded UPI scanner: a restaurant's (?shop=ID, shown to its guests) or, without
 * a shop, RestroView's own (shown to owners buying a plan). URLs carry a version, so they cache.
 */
export async function GET(req: Request) {
  const shop = new URL(req.url).searchParams.get("shop");
  const row = shop
    ? await db().prepare("SELECT pay_qr AS image FROM shops WHERE id = ?").bind(shop.slice(0, 40)).first<{ image: string }>()
    : await db().prepare("SELECT value AS image FROM platform_settings WHERE key = 'payment_qr'").first<{ image: string }>();
  return imageResponse(row?.image, IMMUTABLE);
}
