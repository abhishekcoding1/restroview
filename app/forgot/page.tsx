import { privateMetadata } from "@/lib/seo/metadata";
import RecoveryScreen from "@/components/account/recovery-screen";
export const dynamic = "force-dynamic";
export const metadata = privateMetadata("Forgot password");
export default function Forgot() { return <RecoveryScreen mode="forgot" />; }
