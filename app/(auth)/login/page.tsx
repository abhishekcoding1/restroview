import { pageMetadata } from "@/lib/seo/metadata";
import AccountScreen from "@/components/account/account-screen";
export const dynamic="force-dynamic";
export const metadata=pageMetadata({title:"Log in",description:"Log in to your restaurant's RestroView workspace: QR menu, orders, billing and staff.",path:"/login"});
export default function Login(){return <AccountScreen mode="login"/>}
