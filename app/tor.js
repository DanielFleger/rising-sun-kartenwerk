/* Entrance of the Kartenwerk: loads the app scripts in order. Local working copy (plain data files present, or opened
   from disk): loads straight away. Public site (only tresor/ online): registers the service worker, asks once for the
   group password, keeps the derived key in IndexedDB of this browser, then loads. */
(function () {
  "use strict";
  const SKRIPTE = ["app/fassung.js", "daten/karten.js", "daten/gruppen-clans.js", "daten/wappen.js", "app/basis.js", "app/korrekturen.js", "app/zeichnen.js",
    "app/clankarte.js", "app/karte.js", "app/filter.js", "app/karten.js", "app/teilen.js", "app/tierlist.js", "app/live.js",
    "app/regeln/kern.js", "app/partie.js", "app/tisch.js", "app/clans.js", "app/sets.js", "app/maker.js", "app/start.js", "app/suche.js"];
  /* async = false: alle Dateien laden gleichzeitig, laufen aber in der Reihenfolge der Liste (vorher eine nach der anderen –
     über das Internet je Datei eine Wartezeit) */
  const lade = src => new Promise((ok, fehler) => {
    const s = document.createElement("script"); s.src = src; s.async = false; s.onload = ok; s.onerror = () => fehler(new Error(src)); document.body.appendChild(s);
  });
  /* Fassung frisch holen (am Browser-Zwischenspeicher vorbei) und jede Skriptadresse damit kennzeichnen: nach einem Update
     lädt der Browser die neuen Dateien statt älterer Kopien aus seinem Zwischenspeicher */
  async function fassung() {
    try { const t = await (await fetch("app/fassung.js", { cache: "no-store" })).text(); return (t.match(/nr:\s*(\d+)/) || [])[1] || ""; }
    catch (e) { return ""; }                                     // opened from disk: no fetch, no version needed
  }
  async function starten() { const v = await fassung(); await Promise.all(SKRIPTE.map(s => lade(v ? s + "?v=" + v : s))); }

  function idb(art, wert) {                                     // same store as sw.js
    return new Promise((ok, fehler) => {
      const r = indexedDB.open("rs-tresor", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("schluessel");
      r.onerror = () => fehler(r.error);
      r.onsuccess = () => {
        const tx = r.result.transaction("schluessel", art === "lesen" ? "readonly" : "readwrite"), st = tx.objectStore("schluessel");
        const q = art === "lesen" ? st.get("key") : art === "loeschen" ? st.delete("key") : st.put(wert, "key");
        q.onsuccess = () => ok(q.result); q.onerror = () => fehler(q.error);
      };
    });
  }
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function ableiten(pw, meta) {
    const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(meta.salt), iterations: meta.runden, hash: "SHA-256" },
      basis, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);   // encrypt: Karten für alle speichern
  }
  async function passt(key, meta) {
    try { const b = b64(meta.probe); await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, key, b.slice(12)); return true; }
    catch (e) { return false; }
  }
  function meldung(text) {
    const m = document.createElement("div"); m.className = "tor-meldung"; m.textContent = text; document.body.appendChild(m);
  }
  function tor(meta) {
    const de = !/^en/i.test(navigator.language || "");
    const f = document.createElement("form"); f.className = "tor";
    f.innerHTML = '<h2>Rising Sun · Kartenwerk</h2><p>' + (de ? "Karten und Bilder sind verschlüsselt. Gib das Kennwort aus unserer Gruppe ein – dieser Browser merkt es sich."
      : "Cards and images are encrypted. Enter our group password – this browser will remember it.") +
      '</p><input type="password" autocomplete="current-password" aria-label="Kennwort" autofocus><button class="knopf" type="submit">' + (de ? "Öffnen" : "Open") +
      '</button><p class="tor-fehler" role="alert"></p>';
    document.body.appendChild(f);
    const feld = f.querySelector("input"), fehler = f.querySelector(".tor-fehler");
    f.addEventListener("submit", async ev => {
      ev.preventDefault(); fehler.textContent = de ? "Öffne …" : "Opening …";
      const key = await ableiten(feld.value, meta);
      if (!(await passt(key, meta))) { fehler.textContent = de ? "Kennwort stimmt nicht." : "Wrong password."; return; }
      await idb("schreiben", key);
      if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage("neu");
      location.reload();                                       // the address with #tierlist&t=… stays
    });
  }
  /* Korrekturen (für alle bearbeitete Karten): Die Seite startet sofort mit dem zuletzt bekannten Stand aus diesem Browser;
     app/korrekturen.js gleicht danach im Hintergrund mit GitHub ab (vorher wartete der Start 1,2 s auf drei Abfragen
     nacheinander, gemessen 29.12.2026). Hier nur das Holen: Liste in einer Abfrage, geänderte Dateien gleichzeitig. */
  const ABLAGE = "rs-korrekturen";
  const REPO = "https://api.github.com/repos/DanielFleger/rising-sun-kartenwerk", API = REPO + "/contents/korrekturen";
  let kopfDa = null;
  function kopf() {
    return kopfDa || (kopfDa = fetch("daten/schreibschluessel.txt", { cache: "no-store" }).then(async z => {
      const k = { Accept: "application/vnd.github+json" }; if (z.ok) k.Authorization = "Bearer " + (await z.text()).trim(); return k;
    }).catch(() => ({ Accept: "application/vnd.github+json" })));
  }
  /* bekannt: id -> { id, e, zeit, datei, sha }. Liefert den neuen Stand oder null, wenn GitHub nicht erreichbar war */
  async function korrekturenHolen(bekannt) {
    const key = await idb("lesen"); if (!key) return null;
    const k = await kopf();
    const r = await fetch(API + "?ref=main", { headers: k, cache: "no-store" });
    if (r.status === 404) return {};                           // noch keine Korrekturen
    if (!r.ok) return null;
    const alt = Object.values(bekannt || {}), aus = {};
    await Promise.all((await r.json()).map(async f => {
      const gleich = alt.find(x => x.datei === f.name && x.sha === f.sha);
      if (gleich) { aus[gleich.id] = gleich; return; }
      try {
        // als base64 über die Prüfsumme holen: im Rohformat hält GitHub manche verschlüsselte Datei für Text und wandelt die Bytes um
        // (gemessen 29.12.2026: 733 statt 494 Bytes, Entschlüsseln scheitert)
        const blob = await (await fetch(REPO + "/git/blobs/" + f.sha, { headers: k })).json();
        const roh = b64(blob.content.replace(/\s/g, ""));
        const d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: roh.slice(0, 12) }, key, roh.slice(12))));
        aus[d.id] = Object.assign(d, { datei: f.name, sha: f.sha });
      } catch (e) {}                                             // anderes Kennwort oder kaputt: überspringen
    }));
    return aus;
  }
  function ausAblage() { try { return JSON.parse(localStorage.getItem(ABLAGE) || "{}"); } catch (e) { return {}; } }
  RS_TOR = { online: false, ABLAGE, korrekturenHolen, schluessel: () => idb("lesen"),
    abmelden: async () => { await idb("loeschen"); localStorage.removeItem(ABLAGE); if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage("abmelden"); location.reload(); } };

  (async () => {
    if (location.protocol === "file:") return starten();
    const kontrolliert = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
    let klartext = false;
    if (!kontrolliert) { try { klartext = (await fetch("daten/karten.js", { method: "HEAD", cache: "no-store" })).ok; } catch (e) { klartext = false; } }
    if (klartext) return starten();                            // working copy with plain files
    if (!("serviceWorker" in navigator) || !(window.crypto && crypto.subtle)) return meldung("Dieser Browser kann das Kartenwerk nicht entschlüsseln – bitte Chrome, Firefox oder Edge nehmen.");
    await navigator.serviceWorker.register("sw.js");
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) { location.reload(); return; }   // first visit: let the worker take over
    const meta = await (await fetch("tresor/schluessel.json", { cache: "no-store" })).json();
    const key = await idb("lesen");
    if (key && key.usages.includes("encrypt") && (await passt(key, meta))) {
      RS_TOR.online = true; window.RS_KORREKTUREN = ausAblage();
      await starten();
      // Alle Bilder und Daten einmal in den Zwischenspeicher des Browsers holen (sw.js); bei „Datensparen“ nur das Nötigste
      const sparen = !!(navigator.connection && navigator.connection.saveData);
      if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ vorladen: sparen ? 0 : 1 });
      return;
    }
    if (key) await idb("loeschen");                            // password changed since: ask again
    tor(meta);
  })().catch(e => meldung("Fehler beim Laden: " + e.message));
})();
var RS_TOR;
