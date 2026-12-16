// Service worker do Sūji Player: guarda o app para funcionar sem internet
// e recebe os arquivos do "Compartilhar → Sūji Player" no Android.
const VERSAO = "suji-player-v3";
const ARQUIVOS = ["./", "index.html", "style.css", "app.js", "acordes.js", "banco.js", "zip.js",
  "manifest.webmanifest", "icones/icone-192.png", "icones/icone-512.png", "icones/icone-maskable-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(
    ks.filter((k) => k.startsWith("suji-player-") && k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === "POST" && url.pathname.endsWith("/compartilhar")) {
    e.respondWith((async () => {
      const dados = await e.request.formData();
      const cache = await caches.open("suji-compartilhados");
      let n = 0;
      for (const f of dados.getAll("arquivos")) {
        if (!(f instanceof File)) continue;
        await cache.put(`./pendente?n=${Date.now()}-${n++}&nome=${encodeURIComponent(f.name)}`, new Response(f));
      }
      return Response.redirect("./?compartilhado=1", 303);
    })());
    return;
  }
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Rede primeiro (pega atualizações); sem internet, usa a cópia guardada.
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
