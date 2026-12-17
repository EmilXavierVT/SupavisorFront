// Push-only service worker: never cache authenticated API responses or application HTML.
self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()))
self.addEventListener("push", event => {
  let payload = {}
  try { payload = event.data?.json() || {} } catch { /* Show a safe fallback for malformed payloads. */ }
  event.waitUntil(self.registration.showNotification(payload.title || "Supavisor", {
    body: payload.body || "Your shift schedule has changed. Open Supavisor for details.",
    icon: "/icons/icon-192.png", badge: "/icons/icon-192.png",
    tag: payload.tag || "supavisor-update", data: { url: payload.url || "/employee" },
  }))
})
self.addEventListener("notificationclick", event => {
  event.notification.close()
  event.waitUntil((async () => {
    let target = new URL("/employee", self.location.origin)
    try {
      const candidate = new URL(event.notification.data?.url || "/employee", self.location.origin)
      if (candidate.origin === self.location.origin && candidate.pathname === "/employee") target = candidate
    } catch { /* Keep navigation on the employee page. */ }
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
    const existing = windows.find(client => new URL(client.url).origin === target.origin)
    if (existing) { await existing.navigate(target.href); return existing.focus() }
    return self.clients.openWindow(target.href)
  })())
})
