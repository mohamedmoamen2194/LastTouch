/* LastTouch service worker — app shell, offline fallback, and web push. */

const VERSION = "lasttouch-v2";
const STATIC_CACHE = `${VERSION}-static`;
const OFFLINE_URLS = ["/en/offline", "/ar/offline", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.all(
          OFFLINE_URLS.map((url) =>
            fetch(url)
              .then((response) => {
                if (response.ok) return cache.put(url, response.clone());
              })
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

function localeFromPath(pathname) {
  const segment = pathname.split("/")[1];
  return segment === "ar" ? "ar" : "en";
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/logo.svg" ||
    url.pathname === "/TAB.svg" ||
    url.pathname === "/hero.jpg" ||
    url.pathname === "/about.jpg"
  );
}

function isCacheableNavigation(pathname) {
  const segments = pathname.split("/").filter(Boolean);
  const locale = segments[0];
  if (locale !== "en" && locale !== "ar") return false;
  const rest = segments.slice(1);

  if (rest.length === 0) return true;
  if (rest.length === 1 && ["partners", "privacy", "terms", "offline"].includes(rest[0])) return true;
  if (rest.length === 2 && ["book", "checkin", "track"].includes(rest[0])) return true;
  return false;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/__clerk/")) return;
  if (url.pathname.startsWith("/auth/")) return;
  if (url.pathname.includes("sso-callback")) return;
  if (url.pathname.startsWith("/oauth/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic" && isCacheableNavigation(url.pathname)) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const offline = await caches.match(`/${localeFromPath(url.pathname)}/offline`);
          if (offline) return offline;
          return new Response("LastTouch is offline", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        })
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === "basic") {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "LastTouch", body: event.data ? event.data.text() : "" };
  }

  const title = payload.title || "LastTouch";
  const options = {
    body: payload.body || "",
    icon: payload.icon || "/icons/icon-192.png",
    badge: payload.badge || "/icons/icon-192.png",
    tag: payload.tag || "lasttouch-notification",
    renotify: true,
    data: { url: payload.url || payload.deepLink || "/" },
    vibrate: [120, 60, 120],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url ? event.notification.data.url : "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          if ("navigate" in client && client.url !== target) client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
