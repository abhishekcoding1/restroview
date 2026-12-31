// RestroView service worker: shows order alerts (also pushed while the site is closed) and
// opens the page when one is tapped. It does not cache anything, so the site always loads fresh.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch { msg = { body: event.data ? event.data.text() : "" }; }
  const url = msg.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      // The page itself alerts when it is open in front of the user.
      const target = new URL(url, self.location.origin);
      const watching = list.some((c) => {
        const u = new URL(c.url);
        return c.visibilityState === "visible" && c.focused && u.pathname === target.pathname && u.search === target.search;
      });
      if (watching) return;
      return self.registration.showNotification(msg.title || "RestroView", {
        body: msg.body || "", tag: msg.tag || undefined, renotify: !!msg.tag, icon: "/brand/logo-icon.png", badge: "/icons/favicon-64.png",
        vibrate: [220, 120, 220], data: { url },
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const target = new URL(url, self.location.origin).href;
      const open = list.find((c) => c.url === target) || list.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) return open.focus();
      return self.clients.openWindow(target);
    }),
  );
});
