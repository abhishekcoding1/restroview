// Layout styles first (app/layout.tsx), then each page adds its own.
import "@/styles/base/fonts.css";
import "@/styles/base/globals.css";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";

/**
 * Server-only pages of the Cloudflare version are async components (they load data first). The
 * browser cannot draw those, so they are awaited here and replaced by what they return.
 */
export async function resolveAsync(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveAsync));
  if (!isValidElement(node)) return node;
  const el = node as ReactElement<{ children?: ReactNode }>;
  if (typeof el.type === "function" && el.type.constructor.name === "AsyncFunction") {
    return resolveAsync(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props));
  }
  if (typeof el.type === "string" && el.props.children !== undefined) {
    return cloneElement(el, undefined, await resolveAsync(el.props.children));
  }
  return el;
}

/**
 * Starts a page in the browser. Public pages arrive as finished HTML (for Google and a fast first
 * paint) and are brought to life in place; private pages are drawn here.
 */
export function mount(render: () => ReactNode | Promise<ReactNode>) {
  if (typeof document === "undefined") return;
  const root = document.getElementById("rv-root");
  if (!root) return;
  Promise.resolve(render()).then(resolveAsync).then((page) => {
    if (root.hasChildNodes()) hydrateRoot(root, page, { onRecoverableError: () => {} });
    else createRoot(root).render(page);
  });
}
