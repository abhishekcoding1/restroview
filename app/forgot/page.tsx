import RecoveryScreen from "@/components/account/recovery-screen";
export const dynamic = "force-dynamic";
export const metadata = { title: "Forgot password | RestroView", description: "Reset your RestroView password." };
export default function Forgot() { return <RecoveryScreen mode="forgot" />; }
