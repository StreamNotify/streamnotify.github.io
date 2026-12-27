const STREAM_IMAGE_CACHE = "streamhub-stream-images-v1";
const STREAM_IMAGE_CACHE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

function isStreamHubImageRequest(request) {
  if (request.method !== "GET" || request.destination !== "image") return false;
  let url;
  try { url = new URL(request.url); } catch { return false; }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  return host === "jtvnw.net" || host.endsWith(".jtvnw.net") ||
    host === "twitch.tv" || host.endsWith(".twitch.tv") ||
    host === "kick.com" || host.endsWith(".kick.com") ||
    host === "kickcdn.com" || host.endsWith(".kickcdn.com");
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (!isStreamHubImageRequest(request)) return;

  event.respondWith((async () => {
    const cache = await caches.open(STREAM_IMAGE_CACHE);
    const cached = await cache.match(request);
    const cachedAt = Number(cached?.headers.get("x-streamhub-cached-at") || 0);
    const cacheIsFresh = cached && (!cachedAt || Date.now() - cachedAt < STREAM_IMAGE_CACHE_MAX_AGE);
    if (cacheIsFresh) return cached;

    try {
      const response = await fetch(request);
      const contentType = response.headers.get("content-type") || "";
      if (response.type === "opaque" || (response.ok && contentType.toLowerCase().startsWith("image/"))) {
        try {
          if (response.type === "opaque") {
            await cache.put(request, response.clone());
          } else {
            const headers = new Headers(response.headers);
            headers.set("x-streamhub-cached-at", String(Date.now()));
            await cache.put(request, new Response(response.clone().body, {
              status: response.status,
              statusText: response.statusText,
              headers
            }));
          }
        } catch (error) {
          console.warn("Stream image cache write failed:", error);
        }
      }
      return response;
    } catch (error) {
      if (cached) return cached;
      throw error;
    }
  })());
});

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch {}
  const title = data.title || "StreamHub";
  const options = {
    body: data.body || "Your stream is live",
    icon: "./favicon.ico",
    badge: "./favicon.ico",
    tag: data.tag || "streamhub-live",
    data: { url: data.url || "./" },
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && "focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
