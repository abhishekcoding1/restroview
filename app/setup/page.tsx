import { redirect } from "next/navigation";
import { requireUser } from "../auth";
import { homePath } from "../business-access";
import SetupWizard from "./wizard";
import "../landing.css";
import "./setup.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up your restaurant | RestroView" };

export default async function Setup() {
  const user = await requireUser();
  const home = await homePath(user);
  if (home !== "/setup") redirect(home);
  return <SetupWizard name={user.name} email={user.email} phone={user.phone} />;
}
