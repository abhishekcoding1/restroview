// PHP sends people to the right page before React runs, so these never need to act in the browser.
export function redirect(_to: string): never { return undefined as never; }
export function notFound(): never { return undefined as never; }
