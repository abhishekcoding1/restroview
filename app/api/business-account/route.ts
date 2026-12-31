import { clean, db, getUser, json, sameOrigin } from "@/lib/account/auth";
import { myShops, newShopAccess, summarize } from "@/lib/account/business-access";
import { makeSettings, uid } from "@/lib/core/model";

export const dynamic = "force-dynamic";

async function list(user: NonNullable<Awaited<ReturnType<typeof getUser>>>) {
  return (await myShops(user)).map((r) => summarize(r, r.role, r.role === "Owner" ? user : undefined));
}

export async function GET() {
  const user = await getUser();
  if (!user) return json({ error: "Please sign in." }, 401);
  try {
    return json({ name: user.name, email: user.email, superAdmin: user.isAdmin, businesses: await list(user) });
  } catch {
    return json({ error: "Could not load your businesses." }, 500);
  }
}

/** Apply for an additional restaurant. Only one application may be pending at a time. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  const user = await getUser();
  if (!user) return json({ error: "Please sign in." }, 401);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const name = clean(p.name), ownerName = clean(p.ownerName) || user.name, address = clean(p.address, 200);
    if (!name || !address) return json({ error: "Restaurant name and address are required." }, 400);

    const access = await newShopAccess();
    const result = await db()
      .prepare(
        `INSERT INTO shops (id, owner_id, settings, features, plan, created_at)
         SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM shops WHERE owner_id = ? AND access_status = 'pending')`,
      )
      .bind(uid(), user.id, JSON.stringify(makeSettings(name, ownerName, address, user.phone)), access.features, access.plan, Date.now(), user.id)
      .run();
    if (!result.meta.changes) return json({ error: "You already have an application awaiting review." }, 409);
    return json({ businesses: await list(user) }, 201);
  } catch {
    return json({ error: "Could not submit your application. Please try again." }, 500);
  }
}
