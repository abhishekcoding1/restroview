// Pages read the signed-in person from PHP. Logins, sessions and passwords live in app/lib/account/auth.php.
import { rv } from "./data";
export type User = { id: string; email: string; name: string; phone: string; isAdmin: boolean };
export const getUser = async (): Promise<User | null> => rv().user ?? null;
export const requireUser = async (): Promise<User> => rv().user as User;
export const resetLinkUser = async (_token: string) => rv().resetUser ?? null;
