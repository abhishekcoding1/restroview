import { mount } from "../shims/mount";
import { rv } from "../shims/data";
import Reset from "@/app/(auth)/reset/page";
export const render = () => Reset({ searchParams: Promise.resolve({ token: String(rv().props?.token ?? "") }) });
mount(render);
