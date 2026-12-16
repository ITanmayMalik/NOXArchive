/* NOX Archive service worker: installable, and opens without a connection.
   - Hashed build assets (/assets/*) and fonts: cache-first, they never change.
   - Everything else from this site: network first, so an update is never held back; the cache is only the offline copy.
   - /api, /downloads and cross-origin requests (accounts, sync, files) are never touched or stored. */
const VERSION = "nox-v5-default-workspace";
const SHELL = "nox-shell-" + VERSION;
const ASSETS = "nox-assets-" + VERSION;

/** The page and the script and style it loads, so the first visit is enough to open offline. */
async function precache() {
  const page = await fetch("./", { cache: "no-cache" });
  if (!page.ok) return;
  const files = [...(await page.clone().text()).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  await (await caches.open(SHELL)).put("./", page);
  await (await caches.open(ASSETS)).addAll(files);
}

self.addEventListener("install", (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, ASSETS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/downloads")) return;

  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/fonts/")) {
    e.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // Every app address is the same page, saved once. The legal pages are their own files and are saved as themselves.
  const appPage = false; // Cache each navigation separately; public pages never substitute for workspace HTML.
  e.respondWith(
    caches.open(SHELL).then(async (cache) => {
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(appPage ? "./" : req, res.clone());
        return res;
      } catch (error) {
        const hit = await cache.match(appPage ? "./" : req);
        if (hit) return hit;
        throw error;
      }
    })
  );
});
