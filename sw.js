// Kálamos — service worker: funciona offline depois que os dados foram abertos ou baixados.
// Os caminhos são relativos ao escopo, então funciona na raiz ou numa subpasta (GitHub Pages).
const VERSION = "kalamos-v4"; // v4: Tradução Pública e dados com versão no endereço
const DATA = "kalamos-dados"; // arquivos data/…?v=<versão>; só a versão mais nova fica guardada
const BASE = new URL(self.registration.scope).pathname; // ex.: "/" ou "/kalamos/"
const SHELL = ["", "index.html", "manifest.webmanifest", "kalamos.svg", "icons/icon-192.png"].map((p) => BASE + p);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== DATA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  const path = url.pathname.slice(BASE.length);

  // páginas: rede primeiro, cópia local se estiver offline
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(BASE + "index.html", copy));
          }
          return res;
        })
        .catch(() => caches.match(BASE + "index.html")),
    );
    return;
  }

  // arquivos com hash e fontes: cache primeiro
  if (path.startsWith("assets/") || path.startsWith("icons/")) {
    event.respondWith(caches.match(req).then((hit) => hit || fetchAndStore(req)));
    return;
  }

  // dados do NT e do léxico: o endereço traz a versão, então o que está guardado nunca fica velho
  if (path.startsWith("data/")) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetchAndStore(req, DATA).then((res) => (dropOldData(url.search), res))),
    );
  }
});

/** Apaga arquivos de dados de outras versões, uma vez por versão nova. */
let cleaned = "";
function dropOldData(search) {
  if (cleaned === search) return;
  cleaned = search;
  caches.open(DATA).then((c) =>
    c.keys().then((keys) => keys.filter((k) => new URL(k.url).search !== search).forEach((k) => c.delete(k))),
  );
}

function fetchAndStore(req, cache = VERSION) {
  return fetch(req).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(cache).then((c) => c.put(req, copy));
    }
    return res;
  });
}
