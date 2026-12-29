/* Service worker of the public Kartenwerk: images (bilder/) and data (daten/) are stored only encrypted in tresor/.
   Every request for such a file is answered with the decrypted content, using the key the page derived from the group
   password and stored in IndexedDB (non-extractable CryptoKey). Without a key nothing is served. */
"use strict";
const DB = "rs-tresor", SPEICHER = "schluessel", ABLAGE = "rs-tresor-dateien-1";
let schluessel = null, meta = null, inhalt = null;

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
/* Zwischenspeicher (einmal laden, danach nicht mehr): jede verschlüsselte Datei bleibt im Browser liegen und
   wird nur neu geholt, wenn tresor/inhalt.json eine andere Version nennt. Die Adresse trägt die Version (?v=), so kommt nach
   einem Update nie eine alte Kopie aus dem Zwischenspeicher des Browsers. Im Speicher liegen nur die verschlüsselten Bytes. */
const adresse = (n, v) => new URL("tresor/" + n + ".bin" + (v ? "?v=" + v : ""), self.registration.scope).href;
async function inhaltHolen() {
  if (!inhalt) { try { inhalt = await (await fetch("tresor/inhalt.json", { cache: "no-store" })).json(); } catch (e) { inhalt = {}; } }
  return inhalt;
}
async function verschluesselt(n) {
  const v = ((await inhaltHolen())[n] || [])[0], url = adresse(n, v);
  if (!v) return fetch(url, { cache: "no-store" });             // Datei fehlt in der Liste: nicht speichern
  const ablage = await caches.open(ABLAGE);
  const da = await ablage.match(url);
  if (da) return da;
  const r = await fetch(url);
  if (r.ok) await ablage.put(url, r.clone());
  return r;
}
/* Nach dem Start einmal alles holen, was noch fehlt: erst Stufe 0 (Karten, Clans, Tierliste), dann 1 (große
   Kartenbilder), dann 2 (Scans, Card Maker); Stufe 3 nur bei Bedarf. Mit niedrigem Vorrang: ein Klick geht vor. Alte Versionen fliegen raus. Höchstens 4 Abrufe gleichzeitig (eigene Wahl, damit die Seite
   selbst nicht warten muss). */
let vorladenLaeuft = null;
function vorladen(bisStufe) {
  return vorladenLaeuft || (vorladenLaeuft = (async () => {
    const liste = await inhaltHolen(), ablage = await caches.open(ABLAGE);
    const gewollt = new Set(Object.entries(liste).map(([n, x]) => adresse(n, x[0])));
    const da = new Set((await ablage.keys()).map(r => r.url));
    for (const u of da) if (!gewollt.has(u)) await ablage.delete(u);
    for (let stufe = 0; stufe <= bisStufe; stufe++) {
      const offen = Object.entries(liste).filter(([, x]) => x[1] === stufe).map(([n, x]) => adresse(n, x[0])).filter(u => !da.has(u));
      let i = 0;
      await Promise.all([0, 1, 2, 3].map(async () => {
        while (i < offen.length) { const u = offen[i++]; try { const r = await fetch(u, { priority: "low" }); if (r.ok) await ablage.put(u, r); } catch (e) { /* nächstes Mal */ } }
      }));
    }
  })().finally(() => { vorladenLaeuft = null; }));
}
async function liefern(pfad) {
  if (!(await bereit())) return new Response("gesperrt", { status: 403 });
  const r = await verschluesselt(await name(pfad));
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
self.addEventListener("message", e => {
  if (e.data === "abmelden") { schluessel = null; idb("loeschen"); }
  if (e.data === "neu") schluessel = null;
  if (e.data && typeof e.data.vorladen === "number") e.waitUntil(vorladen(e.data.vorladen));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const basis = new URL("./", self.registration.scope).pathname;
  if (!url.pathname.startsWith(basis)) return;
  if (e.request.mode === "navigate") { meta = null; inhalt = null; }   // neu laden = neue Fassung möglich: Listen frisch holen
  const pfad = decodeURIComponent(url.pathname.slice(basis.length));
  if (/^(bilder|daten)\//.test(pfad)) e.respondWith(liefern(pfad));
});
