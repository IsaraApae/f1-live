// Service worker: lets the site install as an app and open without a connection.
//   the app's own files (js, css, icons, manifest): from the cache, fetched once per release
//   pages and news.json: the network first, the saved copy when offline
//   anything from another site (OpenF1, Jolpica, F1 live timing, photos): not touched, so live data is always live
const VERSION = "dev";   // the publish job writes the commit here, so every release gets a fresh cache
const CACHE = "f1live-" + VERSION;
const SHELL = [
  "./", "manifest.webmanifest", "icons/icon.svg", "icons/icon-180.png", "icons/icon-192.png",
  "fonts/titillium-web-600-latin.woff2", "fonts/titillium-web-700-latin.woff2", "fonts/titillium-web-900-latin.woff2",
  "css/app.css", "css/timing.css", "css/calendar.css", "css/standings.css", "css/battle.css", "css/news.css",
  "js/main.js", "js/util.js", "js/pick.js", "js/api.js", "js/final.js", "js/season.js", "js/news.js", "js/timing.js", "js/analysis.js", "js/stats.js", "js/calendar-ui.js", "js/geomap.js", "js/car3d.js", "js/onboard.js", "js/cockpit-paint.js", "js/liveries.js", "js/liveries-2025.js", "js/liveries-2024.js", "js/liveries-2023.js", "js/trackworld.js", "js/runoff.js", "js/cutout.js", "js/livepos.js", "js/tv-sync.js", "js/lap-timing.js", "js/battle-film.js",
  "js/views/home.js", "js/views/live.js", "js/views/calendar.js", "js/views/weekend.js", "js/views/standings.js", "js/views/driver.js",
  "js/views/team.js", "js/views/replay.js", "js/views/battle.js", "js/views/news.js", "js/views/settings.js", "js/views/result.js", "js/race-flow.js"
];
const STATIC = /\.(?:js|css|svg|png|glb|webmanifest|woff2?)$|\/tracks\/\d+\.json$/;

self.addEventListener("install", e => {
  // each file from an address only this release asks for, so no browser can hand back yesterday's copy (Safari can ignore
  // cache: "reload", and kept an old season.js under a new release); a missing file is skipped, not fatal
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(SHELL.map(u => fetch(fresh(u), { cache: "no-store" }).then(r => r.ok && c.put(u, r)).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
function fresh(u) { const url = new URL(u, self.location.href); url.searchParams.set("v", VERSION); return url.href; }

self.addEventListener("activate", e => {
  // only our own old caches: other sites on the same github.io origin keep theirs
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("f1live-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (req.mode === "navigate" || url.pathname.endsWith("/news.json")) e.respondWith(networkFirst(req, url));
  else if (STATIC.test(url.pathname)) e.respondWith(cacheFirst(req));
});

async function cacheFirst(req) {
  // js/util.js?v=<release> (index.html's import map and stylesheet tags, tools/stamp.mjs) is this cache's js/util.js, but only
  // for this release: a page of the next release, opened before that release's worker takes over, gets its own files from the
  // site instead of this release's under the new address (8 Nov 2026: the Live tab ran the last release's timing.js after a
  // publish). The same for css/timing.css?v=<release>.
  const v = new URL(req.url).searchParams.get("v");
  if (v && v !== VERSION) return fetch(req, { cache: "no-store" });
  const cache = await caches.open(CACHE), hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(fresh(req.url), { cache: "no-store" });   // this release's file, never an older stored copy
  if (res.ok) cache.put(req, res.clone()).catch(() => {});
  return res;
}

async function networkFirst(req, url) {
  const cache = await caches.open(CACHE), key = url.origin + url.pathname;   // one copy per page, whatever its ?query
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(key, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    return (await cache.match(key)) || (req.mode === "navigate" && await cache.match("./")) || Response.error();
  }
}
