import { destroySession, sameOrigin } from "@/lib/account/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Invalid request origin.", { status: 403 });
  const cookie = await destroySession(req);
  return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": cookie, "Cache-Control": "no-store" } });
}
