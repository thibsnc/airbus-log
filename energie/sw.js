// Suivi énergie: works offline once opened, always fresh when online, and shows charge notifications.
const CACHE = "energie-v5";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icons/apple-touch-icon.png", "./icons/icon-192.png", "./icons/icon-512.png"];

self.addEventListener("install", (e) => {
  // One missing file must never stop the worker from installing (no worker = no notifications).
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("energie-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) {
    // Google Fonts: cache-first so text keeps its look offline. Everything else (push API) goes to the network.
    if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
      e.respondWith(caches.open(CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === "opaque") c.put(req, res.clone());
        return res;
      }));
    }
    return;
  }
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  // Claude's mailbox must always come fresh from the network.
  if (url.pathname.endsWith("/inbox.json") || url.pathname.endsWith("/version.json")) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const nav = req.mode === "navigate";
    if (nav) {
      // The page: network first (so updates show at once), the copy on the phone after 4 s or when offline.
      try {
        const res = await Promise.race([fetch(req, { cache: "no-cache" }), new Promise((_, ko) => setTimeout(() => ko(new Error("slow")), 4000))]);
        if (res.ok) c.put("./index.html", res.clone());
        return res;
      } catch (_) {
        return (await c.match("./index.html")) || (await c.match("./")) || Response.error();
      }
    }
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then((res) => { if (res.ok && res.type === "basic") c.put(req, res.clone()); return res; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })());
});

// Charge notifications (sent by aci-log.netlify.app/api/push). They all share one tag so each new one replaces the previous.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: "Suivi énergie", body: e.data ? e.data.text() : "" }; }
  const tag = d.tag && String(d.tag).startsWith("ch-") ? "charge" : (d.tag || undefined);
  e.waitUntil(self.registration.showNotification(d.title || "Suivi énergie", {
    body: d.body || "", tag, icon: "./icons/icon-192.png", badge: "./icons/icon-192.png", data: { url: "./" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow("./");
  }));
});
