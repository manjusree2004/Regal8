// Alert handler 4. The phone picks this up the next time REGAL 8 is opened.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// No fetch handler on purpose. Routing every page load through the worker with
// cache: "no-store" added a hop to each navigation and turned off the browser's instant
// Back/Forward cache. The worker is only needed for push notifications.

self.addEventListener("push", (event) => {
  let payload = { title: "REGAL 8", body: "", link: "/", tag: "" };
  try {
    payload = { ...payload, ...(event.data ? event.data.json() : {}) };
  } catch {
    payload.body = event.data ? event.data.text() : "";
  }
  const title = payload.title || "REGAL 8";
  const tag = payload.tag || `regal8-${Date.now()}`;
  const icon = new URL("/pwa-icon/192", self.location.origin).href;
  const safe = {
    body: payload.body || "Open REGAL 8",
    data: { url: payload.link || "/" },
    icon,
    tag,
    silent: false,
  };
  event.waitUntil((async () => {
    // Always show the notification, even when REGAL 8 is open. iPhone and Mac Safari cancel
    // the device's notifications after a few pushes that show nothing, and a laptop with
    // REGAL 8 open in a window still needs the pop-up. Open windows also refresh their bell.
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      client.postMessage({ type: "REGAL_NOTICE", tag });
    }
    try {
      await self.registration.showNotification(title, safe);
    } catch {
      await self.registration.showNotification(title, { body: safe.body, tag });
    }
  })());
});

function sameOrigin(raw) {
  try {
    const url = new URL(raw || "/", self.location.origin);
    return `${self.location.origin}${url.pathname}${url.search}`;
  } catch {
    return `${self.location.origin}/`;
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = sameOrigin(event.notification.data?.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((windowClient) => windowClient.url.startsWith(self.location.origin));
      if (open && "navigate" in open) {
        try {
          const client = await open.navigate(url);
          return client?.focus();
        } catch {
          if (self.clients.openWindow) return self.clients.openWindow(url);
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      if (open && "focus" in open) return open.focus();
      return undefined;
    }),
  );
});
