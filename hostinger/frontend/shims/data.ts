/**
 * What PHP hands the page: window.__RV = { site, user, pricing, home, resetUser, props, t }.
 * While the build prepares the HTML of public pages, the same object is filled with sample values.
 */
export type RvData = {
  site?: string;
  user?: { id: string; email: string; name: string; phone: string; isAdmin: boolean } | null;
  pricing?: unknown;
  home?: string;
  resetUser?: { id: string; email: string; name: string } | null;
  props?: Record<string, unknown>;
  t?: string;
};
export const rv = (): RvData => ((globalThis as { __RV?: RvData }).__RV ?? {});
