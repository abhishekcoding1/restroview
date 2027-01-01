import { privateMetadata } from "@/lib/seo/metadata";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/account/auth";
import { homePath, newShopAccess, startTables } from "@/lib/account/business-access";
import SetupWizard from "@/components/setup/setup-wizard";
import "@/styles/marketing/landing.css";
import "@/styles/app/setup.css";

export const dynamic = "force-dynamic";
export const metadata = privateMetadata("Set up your restaurant");

export default async function Setup() {
  const user = await requireUser();
  const home = await homePath(user);
  if (home !== "/setup") redirect(home);
  const access = await newShopAccess(true);
  return <SetupWizard name={user.name} email={user.email} phone={user.phone} trialDays={access.trialDays} tables={startTables(access.maxTables)} />;
}
