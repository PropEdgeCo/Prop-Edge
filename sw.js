const CACHE = "prop-edge-v78";
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        c.addAll([
          "./",
          "./index.html",
          "./research.js?v=58",
          "./arena.js?v=78",
          "./arena.css?v=78",
          "./assets/teko.ttf",
          "./assets/manrope.ttf",
          "./assets/barlow-bold.ttf",
          "./assets/route.svg",
          "./assets/court.svg",
          "./directory.js?v=77",
          "./snapshots.js?v=58",
          "./line-model.js?v=67",
          "./props.js?v=76",
          "./book-links.js?v=26",
          "./builder.js?v=74",
          "./propline.js?v=70",
          "./books.js?v=78",
          "./availability.js?v=77",
          "./slip-research.js?v=59",
          "./ehr.js?v=66",
          "./share.js?v=73",
          "./touchdowns.js?v=50",
          "./matchday.js?v=78",
          "./desk.js?v=74",
          "./navigation.js?v=76",
          "./app.js?v=74",
          "./manifest.webmanifest",
          "./assets/prop-192.png",
          "./assets/prop-512.png",
        ]),
      ),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (/^prop-edge-v[0-9]+$/.test(key) && key !== CACHE)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});
// Only the versioned shell can be served offline. Never match data feeds,
// odds, player JSON or another application on the same Pages origin.
const root = new URL(self.registration.scope);
async function shellResponse(request, navigation) {
  // A late request from a retiring worker must not recreate a deleted cache.
  const fallback = () => caches.match(navigation ? root.href : request, { cacheName: CACHE });
  // During an outage WebKit can report online even as origin connections drop.
  // Load the exact installed script/style version as one consistent shell.
  const url = new URL(request.url);
  const versioned = /\.(js|css)$/.test(url.pathname) && url.searchParams.has("v");
  if (versioned || self.navigator.onLine === false) {
    const hit = await fallback();
    if (hit) return hit;
  }
  try {
    const response = await fetch(
      request,
      navigation ? { signal: AbortSignal.timeout(8000) } : {},
    );
    if (response.status < 500) return response;
    return (await fallback()) || response;
  } catch {
    return (await fallback()) || Response.error();
  }
}
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== root.origin ||
    !url.pathname.startsWith(root.pathname)
  )
    return;
  const path = url.pathname.slice(root.pathname.length);
  const navigation =
    request.mode === "navigate" && (path === "" || path === "index.html");
  if (
    navigation ||
    /^(?:assets\/[^/]+|[^/]+\.(?:css|js|webmanifest))$/.test(path)
  )
    event.respondWith(shellResponse(request, navigation));
});
