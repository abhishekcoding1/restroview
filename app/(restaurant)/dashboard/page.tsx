import { privateMetadata } from "@/lib/seo/metadata";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/account/auth";
import { homePath } from "@/lib/account/business-access";
import Workspace from "@/components/workspace/workspace";

export const dynamic = "force-dynamic";
export const metadata = privateMetadata("Dashboard");

export default async function Dashboard() {
  const user = await requireUser();
  const home = await homePath(user);
  if (home !== "/dashboard") redirect(home);
  return <Workspace />;
}
