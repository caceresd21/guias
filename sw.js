const CACHE = "guias-v1";
const ARCHIVOS = ["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

function abrirDB() {
  return new Promise((ok, no) => {
    const r = indexedDB.open("guias", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("items", { keyPath: "id" });
      r.result.createObjectStore("compartidos", { autoIncrement: true });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}

// Recibe lo que compartes desde WhatsApp. Se queda en el celular, no sale a internet.
async function recibir(req) {
  const datos = await req.formData();
  const archivos = datos.getAll("archivos");
  if (archivos.length) {
    const db = await abrirDB();
    await new Promise((ok, no) => {
      const t = db.transaction("compartidos", "readwrite");
      t.objectStore("compartidos").add({ archivos, nota: datos.get("text") || "" });
      t.oncomplete = ok;
      t.onerror = () => no(t.error);
    });
  }
  return Response.redirect("./?compartido=1", 303);
}

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === "POST" && url.pathname.endsWith("/compartir")) {
    e.respondWith(recibir(e.request));
    return;
  }
  if (e.request.method !== "GET") return;
  // Primero internet (para recibir mejoras); sin señal, usa la copia guardada.
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r.ok) {
          const copia = r.clone();
          caches.open(CACHE).then(c => c.put(e.request, copia));
        }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
