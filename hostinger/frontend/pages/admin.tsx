import { mount } from "../shims/mount";
import { rv } from "../shims/data";
import AdminScreen from "@/components/admin/admin-screen";
export const render = () => <AdminScreen {...(rv().props as { name: string; email: string })} />;
mount(render);
