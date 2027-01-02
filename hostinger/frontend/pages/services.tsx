import { mount } from "../shims/mount";
import Services from "@/app/(marketing)/services/page";
export const render = () => Services();
mount(render);
