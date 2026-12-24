import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { homePath } from "@/lib/business-access";
import Workspace from "@/components/workspace/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard | RestroView" };

export default async function Dashboard() {
  const user = await requireUser();
  const home = await homePath(user);
  if (home !== "/dashboard") redirect(home);
  return <Workspace />;
}
