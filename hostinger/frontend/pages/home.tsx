import { mount } from "../shims/mount";
import { rv } from "../shims/data";
import Landing from "@/app/(marketing)/page";
// "/" is the website; "/?t=…" is a guest's table menu (same page, as in the Cloudflare version).
export const render = () => Landing({ searchParams: Promise.resolve(rv().t ? { t: rv().t } : {}) });
mount(render);
