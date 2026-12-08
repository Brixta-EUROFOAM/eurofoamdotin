const adminRoutes = new Set(["/admin/crm", "/admin/orders"]);

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    const alert = event.data?.json();
    if (!alert || typeof alert.title !== "string" || !adminRoutes.has(alert.path)) return;
    await self.registration.showNotification(alert.title, {
      body: "Open GADDA Admin to view.",
      icon: "/icons/icon-192.png",
      data: { path: alert.path },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.path;
  if (!adminRoutes.has(path)) return;
  event.waitUntil((async () => {
    const url = new URL(path, self.location.origin).href;
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = tabs.find(tab => tab.url === url);
    return existing ? existing.focus() : self.clients.openWindow(url);
  })());
});
