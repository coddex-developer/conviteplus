/* This worker handles user-authorized notifications only; it never caches pages or API responses. */
const CENTERS = new Set(["/admin/notificacoes", "/organizador/notificacoes", "/convidado/notificacoes"]);

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    const parsed = event.data ? event.data.json() : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) payload = parsed;
  } catch { /* Still display the generic notification. */ }
  const path = CENTERS.has(payload.url) ? payload.url : "/convidado/notificacoes";
  event.waitUntil(self.registration.showNotification("ConvitePlus", {
    body: "Você tem novas atualizações na sua central de notificações.",
    icon: "/icons/notification-192.png",
    badge: "/icons/notification-192.png",
    tag: `conviteplus-${path.split("/")[1]}`,
    renotify: false,
    data: { path },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = CENTERS.has(event.notification.data?.path) ? event.notification.data.path : "/convidado/notificacoes";
  const url = new URL(path, self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && "focus" in client) {
        await client.navigate(url);
        await client.focus();
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  // Do not bind a renewed endpoint to an account without a fresh authenticated user action.
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    windows.forEach((client) => client.postMessage({ type: "CONVITEPLUS_PUSH_SUBSCRIPTION_CHANGED" }));
  })());
});
