/* VérifMaPaie — service worker
 * - pages : réseau d'abord, repli cache, puis page /hors-ligne
 * - assets statiques (_next/static, polices, icônes) : cache d'abord
 * - synchronisation en arrière-plan de la file de pointages (Background Sync si disponible)
 * - notifications de rappel (Web Push)
 */
const VERSION = "vmp-v1";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = "/hors-ligne";
const PRECACHE = [OFFLINE_URL, "/app", "/manifest.webmanifest", "/icons/192"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(new Request(u, { credentials: "same-origin" })))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isStatic(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(woff2|svg|png|webp|avif)$/.test(url.pathname);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return;

  if (isStatic(url)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(STATIC_CACHE).then((c) => c.put(req, res.clone()));
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && url.pathname.startsWith("/app")) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match("/app")) || caches.match(OFFLINE_URL)),
    );
  }
});

/* ---------- Synchronisation de la file IndexedDB ---------- */
function idbOpen() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("vmp-offline", 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains("queue")) db.createObjectStore("queue", { keyPath: "id", autoIncrement: true });
      if (!db.objectStoreNames.contains("state")) db.createObjectStore("state");
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function idbAll(db) {
  return new Promise((resolve, reject) => {
    const r = db.transaction("queue").objectStore("queue").getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function idbDelete(db, ids) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("queue", "readwrite");
    ids.forEach((id) => tx.objectStore("queue").delete(id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function syncQueue() {
  const db = await idbOpen();
  const items = await idbAll(db);
  if (!items.length) return;
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ops: items.map((i) => i.op) }),
    credentials: "same-origin",
  });
  if (!res.ok) throw new Error("sync failed");
  const body = await res.json();
  const ok = new Set(body.results.filter((r) => r.ok).map((r) => r.clientId));
  await idbDelete(
    db,
    items.filter((i) => ok.has(i.op.clientId)).map((i) => i.id),
  );
  const clients = await self.clients.matchAll({ type: "window" });
  clients.forEach((c) => c.postMessage({ type: "vmp-synced" }));
}

self.addEventListener("sync", (event) => {
  if (event.tag === "vmp-sync") event.waitUntil(syncQueue());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "logout") {
    event.waitUntil(caches.delete(PAGE_CACHE));
  }
});

/* ---------- Rappels ---------- */
self.addEventListener("push", (event) => {
  let data = { title: "VérifMaPaie", body: "Pensez à pointer vos heures.", url: "/app" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/192",
      badge: "/icons/96",
      data: { url: data.url },
      tag: "vmp-reminder",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/app";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const existing = list.find((c) => c.url.includes(url));
      return existing ? existing.focus() : self.clients.openWindow(url);
    }),
  );
});
