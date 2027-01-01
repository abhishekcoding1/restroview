import { mount } from "../shims/mount";
import Login from "@/app/(auth)/login/page";
export const render = () => Login();
mount(render);
