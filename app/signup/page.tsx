import { pageMetadata } from "@/lib/seo/metadata";
import AccountScreen from "@/components/account/account-screen";
export const dynamic="force-dynamic";
export const metadata=pageMetadata({title:"Start free: Register your restaurant",description:"Create your restaurant's RestroView workspace in minutes. QR menu, table ordering and billing, free for your first month. No card needed.",path:"/signup"});
export default function Signup(){return <AccountScreen mode="signup"/>}
