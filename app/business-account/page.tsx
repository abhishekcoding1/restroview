import { redirect } from "next/navigation";
import { requireUser } from "../auth";
import { homePath } from "../business-access";
import BusinessAccount from "./screen";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Businesses | RestroView" };

export default async function Page() {
  const user = await requireUser();
  if ((await homePath(user)) === "/setup") redirect("/setup");
  return <BusinessAccount />;
}
