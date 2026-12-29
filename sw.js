/* Service worker of the public Kartenwerk: images (bilder/) and data (daten/) are stored only encrypted in tresor/.
   Every request for such a file is answered with the decrypted content, using the key the page derived from the group
   password and stored in IndexedDB (non-extractable CryptoKey). Without a key nothing is served. */
"use strict";
const DB = "rs-tresor", SPEICHER = "schluessel";
let schluessel = null, meta = null;

function idb(art, wert) {
  return new Promise((ok, fehler) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(SPEICHER);
    r.onerror = () => fehler(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction(SPEICHER, art === "lesen" ? "readonly" : "readwrite"), st = tx.objectStore(SPEICHER);
      const q = art === "lesen" ? st.get("key") : art === "loeschen" ? st.delete("key") : st.put(wert, "key");
      q.onsuccess = () => ok(q.result); q.onerror = () => fehler(q.error);
    };
  });
}
async function bereit() {
  if (!meta) meta = await (await fetch("tresor/schluessel.json", { cache: "no-store" })).json();
  if (!schluessel) schluessel = await idb("lesen");
  return !!schluessel;
}
async function name(pfad) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(meta.namensalz + ":" + pfad)));
  return Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, "0")).join("");
}
const TYP = { js: "text/javascript; charset=utf-8", json: "application/json; charset=utf-8", jpg: "image/jpeg", jpeg: "image/jpeg",
  png: "image/png", webp: "image/webp", svg: "image/svg+xml", gif: "image/gif", css: "text/css; charset=utf-8", html: "text/html; charset=utf-8" };
async function liefern(pfad) {
  if (!(await bereit())) return new Response("gesperrt", { status: 403 });
  const r = await fetch("tresor/" + (await name(pfad)) + ".bin");
  if (!r.ok) return new Response("nicht gefunden", { status: 404 });
  const b = new Uint8Array(await r.arrayBuffer());
  try {
    const klar = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, schluessel, b.slice(12));
    return new Response(klar, { headers: { "Content-Type": TYP[(pfad.split(".").pop() || "").toLowerCase()] || "application/octet-stream" } });
  } catch (e) {
    schluessel = null; return new Response("Schlüssel passt nicht", { status: 403 });
  }
}
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("message", e => { if (e.data === "abmelden") { schluessel = null; idb("loeschen"); } if (e.data === "neu") schluessel = null; });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const basis = new URL("./", self.registration.scope).pathname;
  if (!url.pathname.startsWith(basis)) return;
  const pfad = decodeURIComponent(url.pathname.slice(basis.length));
  if (/^(bilder|daten)\//.test(pfad)) e.respondWith(liefern(pfad));
});
