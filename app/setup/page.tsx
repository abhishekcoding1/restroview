import { privateMetadata } from "@/lib/seo/metadata";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { homePath, loadPricing } from "@/lib/business-access";
import SetupWizard from "@/components/setup/setup-wizard";
import "@/styles/landing.css";
import "@/styles/setup.css";

export const dynamic = "force-dynamic";
export const metadata = privateMetadata("Set up your restaurant");

export default async function Setup() {
  const user = await requireUser();
  const home = await homePath(user);
  if (home !== "/setup") redirect(home);
  const { trial } = await loadPricing();
  return <SetupWizard name={user.name} email={user.email} phone={user.phone} trialDays={trial.enabled ? trial.days : 0} />;
}
