import RecoveryScreen from "@/components/account/recovery-screen";
export const dynamic = "force-dynamic";
export const metadata = { title: "Choose a new password | RestroView", robots: { index: false } };
export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return <RecoveryScreen mode="reset" token={String(token).slice(0, 100)} />;
}
