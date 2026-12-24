import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { homePath } from "@/lib/business-access";
import SetupWizard from "@/components/setup/setup-wizard";
import "@/styles/landing.css";
import "@/styles/setup.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up your restaurant | RestroView" };

export default async function Setup() {
  const user = await requireUser();
  const home = await homePath(user);
  if (home !== "/setup") redirect(home);
  return <SetupWizard name={user.name} email={user.email} phone={user.phone} />;
}
