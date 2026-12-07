// Alert handler 2. The phone picks this up the next time REGAL 8 is opened.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.mode !== "navigate" && request.destination !== "document") return;
  event.respondWith(
    fetch(request, { cache: "no-store" }).catch(
      () => new Response("REGAL 8 needs a connection to open the latest version.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      }),
    ),
  );
});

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
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const visible = windows.filter((client) => client.visibilityState === "visible");
    if (visible.length > 0) {
      for (const client of visible) {
        client.postMessage({ type: "REGAL_NOTICE", tag });
      }
      return;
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
