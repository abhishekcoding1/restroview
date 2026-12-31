import { privateMetadata } from "@/lib/seo/metadata";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/account/auth";
import AdminScreen from "@/components/admin/admin-screen";

export const dynamic = "force-dynamic";
export const metadata = privateMetadata("Super Admin");

export default async function Page() {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/dashboard");
  return <AdminScreen name={user.name} email={user.email} />;
}
