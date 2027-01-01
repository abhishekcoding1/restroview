import { mount } from "../shims/mount";
import "@/styles/marketing/landing.css";
import "@/styles/app/setup.css";
import { rv } from "../shims/data";
import SetupWizard from "@/components/setup/setup-wizard";
type Props = { name: string; email: string; phone: string; trialDays: number; tables: number };
export const render = () => <SetupWizard {...(rv().props as Props)} />;
mount(render);
