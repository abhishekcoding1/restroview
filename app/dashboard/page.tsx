import { redirect } from "next/navigation";
import { requireUser } from "../auth";
import { isActive, myShops } from "../business-access";
import Workspace from "../workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard | TableTap" };

export default async function Dashboard() {
  const user = await requireUser();
  if (!(await myShops(user)).some(isActive)) redirect(user.isAdmin ? "/admin" : "/business-account");
  return <Workspace />;
}
