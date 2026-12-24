import { requireUser } from "../auth";
import BusinessAccount from "./screen";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Businesses | RestroView" };

export default async function Page() {
  await requireUser();
  return <BusinessAccount />;
}
