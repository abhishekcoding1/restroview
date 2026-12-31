import { privateMetadata } from "@/lib/seo/metadata";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { homePath } from "@/lib/business-access";
import BusinessAccount from "@/components/account/business-account-screen";

export const dynamic = "force-dynamic";
export const metadata = privateMetadata("My Businesses");

export default async function Page() {
  const user = await requireUser();
  if ((await homePath(user)) === "/setup") redirect("/setup");
  return <BusinessAccount />;
}
