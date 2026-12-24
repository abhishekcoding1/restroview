import { redirect } from "next/navigation";
import { requireUser } from "../auth";
import { canOpen, myShops } from "../business-access";
import Workspace from "../workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard | RestroView" };

export default async function Dashboard() {
  const user = await requireUser();
  if (!(await myShops(user)).some((r) => canOpen(r, r.role))) redirect(user.isAdmin ? "/admin" : "/business-account");
  return <Workspace />;
}
