const shell = "masm3-ppu-shell-1",
  audio = "masm3-audio-v1";
const files = [
  "./",
  "index.html",
  "style.css",
  "icons.js",
  "app.js",
  "manifest.webmanifest",
  "img/icon192.png",
  "img/icon512.png",
  "img/phones.svg",
  ...[245, 250, 255, 269, 279, 289].map((n) => "img/" + n + ".svg"),
  ...[
    "terms",
    "anatomy",
    "abbreviations",
    "sounds",
    "modes",
    "originals",
    "exclusions",
  ].map((n) => "data/" + n + ".json"),
  ...[400, 500, 600, 700, "inter"].map((n) => "fonts/" + n + ".woff2"),
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(shell)
      .then((c) => c.addAll(files))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("masm3-ppu-shell-") && k !== shell)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope))
    return;
  e.respondWith(
    (async () => {
      const sound = req.url.endsWith(".mp3"),
        cache = await caches.open(sound ? audio : shell);
      let res = await cache.match(req.url);
      if (!res) {
        if (!sound) return fetch(req);
        res = await fetch(req.url);
        if (res.status === 200)
          try {
            await cache.put(req.url, res.clone());
          } catch {}
      }
      if (sound && res.ok && req.headers.has("range")) {
        const range = /bytes=(\d+)-(\d*)/.exec(req.headers.get("range"));
        if (range) {
          const buf = await res.arrayBuffer(),
            a = Number(range[1]),
            b = range[2]
              ? Math.min(Number(range[2]), buf.byteLength - 1)
              : buf.byteLength - 1;
          if (a > b) return new Response(null, { status: 416 });
          return new Response(buf.slice(a, b + 1), {
            status: 206,
            headers: {
              "Content-Type": "audio/mpeg",
              "Content-Length": b - a + 1,
              "Content-Range": "bytes " + a + "-" + b + "/" + buf.byteLength,
              "Accept-Ranges": "bytes",
            },
          });
        }
      }
      return res;
    })(),
  );
});
