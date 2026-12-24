import { redirect } from "next/navigation";
import { requireUser } from "../auth";
import { homePath } from "../business-access";
import Workspace from "../workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard | RestroView" };

export default async function Dashboard() {
  const user = await requireUser();
  const home = await homePath(user);
  if (home !== "/dashboard") redirect(home);
  return <Workspace />;
}
