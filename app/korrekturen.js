/* Karten für alle bearbeiten (öffentliche Fassung): Rechtsklick auf eine Karte öffnet den Card Maker als Fenster;
   „Für alle speichern“ legt die geänderte Karte verschlüsselt (Gruppen-Kennwort) unter korrekturen/ im Repo ab – über den
   Schreibschlüssel aus dem Tresor, also unter dem GitHub-Namen des Repo-Besitzers. Die Seite startet mit dem zuletzt bekannten
   Stand (window.RS_KORREKTUREN aus app/tor.js) und gleicht dann ab: gleich nach dem Start, wenn jemand anderes speichert (kurzes
   Signal über die Live-Vermittler, auch ohne Live-Raum) und beim Zurückkehren in
   den Reiter. Korrekturen ersetzen die Originalkarten und tragen den Vermerk „bearbeitet am“. */
(function (RS) {
  "use strict";
  const API = "https://api.github.com/repos/DanielFleger/rising-sun-kartenwerk/contents/korrekturen";
  const D = RS.D, original = {};                                  // id -> Originalkarte (vor der Korrektur)
  const liste = window.RS_KORREKTUREN || {};                       // id -> { id, e, zeit, datei, sha }
  const ablegen = () => { try { localStorage.setItem(RS_TOR.ABLAGE, JSON.stringify(liste)); } catch (e) { /* voll: nächstes Mal */ } };

  /* Clans tragen die Kennung „clan:<id>“ */
  const clanId = id => /^clan:/.test(id) ? id.slice(5) : null;
  function clanEinsetzen(id) {
    const k = liste[id], i = D.clans.findIndex(c => c.id === clanId(id));
    if (i < 0) return;
    const orig = original[id] || (original[id] = D.clans[i]);
    D.clans[i] = k ? Object.assign({}, orig, k.e, { id: orig.id, korrektur: { zeit: k.zeit } }) : orig;
  }
  const melden = () => { RS.melden("eigene"); RS.melden("clans"); };
  const nameVon = id => { const c = clanId(id); if (c) return RS.clan(c) ? RS.clanName(RS.clan(c)) : ""; const k = RS.karte(id); return k ? RS.name(k) : ""; };
  function einsetzen(id) {
    if (clanId(id)) return clanEinsetzen(id);
    const k = liste[id], i = D.karten.findIndex(x => x.id === id);
    if (i < 0) return;
    const orig = original[id] || (original[id] = D.karten[i]);
    if (!k) { D.karten[i] = orig; return; }
    D.karten[i] = Object.assign(RS.eigene.alsKarte(Object.assign({}, k.e, { id })), {
      vorkommen: orig.vorkommen, quelle: orig.quelle, bild: orig.bild, korrektur: { zeit: k.zeit } });
  }
  Object.keys(liste).forEach(einsetzen);
  RS.kartenOriginal = id => original[id] || D.karten.find(x => x.id === id);
  RS.korrekturZeit = k => k && k.korrektur ? new Date(k.korrektur.zeit).toLocaleString(RS.sprache === "de" ? "de-DE" : "en-GB",
    { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

  const b64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
  let metaDa = null;
  const metaHolen = () => metaDa || (metaDa = fetch("tresor/schluessel.json", { cache: "no-store" }).then(r => r.json()));
  async function dateiName(id) {
    const meta = await metaHolen();
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(meta.namensalz + ":korrektur:" + id)));
    return Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, "0")).join("") + ".bin";
  }
  async function zugang() {
    const r = await fetch("daten/schreibschluessel.txt", { cache: "no-store" });
    if (!r.ok) throw new Error(RS.t("korrektur.keinSchluessel"));
    return { Authorization: "Bearer " + (await r.text()).trim(), Accept: "application/vnd.github+json" };
  }
  async function schreiben(id, e) {
    const key = await RS_TOR.schluessel(), kopf = await zugang(), name = await dateiName(id);
    const iv = crypto.getRandomValues(new Uint8Array(12)), zeit = new Date().toISOString();
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify({ id, e, zeit }))));
    const alles = new Uint8Array(12 + ct.length); alles.set(iv); alles.set(ct, 12);
    const alt = await fetch(API + "/" + name + "?ref=main", { headers: kopf, cache: "no-store" });
    const sha = alt.ok ? (await alt.json()).sha : undefined;
    const r = await fetch(API + "/" + name, { method: "PUT", headers: kopf,
      body: JSON.stringify({ message: "Kartenwerk: " + (clanId(id) ? "Clan" : "Karte") + " bearbeitet", content: b64(alles), sha, branch: "main" }) });
    if (!r.ok) throw new Error(RS.t("korrektur.fehler", r.status));
    liste[id] = { id, e, zeit, datei: name, sha: (await r.json()).content.sha }; ablegen(); signal();
  }
  async function entfernen(id) {
    const kopf = await zugang(), name = await dateiName(id);
    const alt = await fetch(API + "/" + name + "?ref=main", { headers: kopf, cache: "no-store" });
    if (!alt.ok) { delete liste[id]; return; }
    const r = await fetch(API + "/" + name, { method: "DELETE", headers: kopf, body: JSON.stringify({ message: "Kartenwerk: Original wiederhergestellt", sha: (await alt.json()).sha, branch: "main" }) });
    if (!r.ok) throw new Error(RS.t("korrektur.fehler", r.status));
    delete liste[id]; ablegen(); signal();
  }

  /* Abgleich mit GitHub: nur was sich geändert hat, wird neu eingesetzt; die Ansichten zeichnen über „eigene“ neu */
  let laeuft = false, nochmal = false;
  async function abgleichen() {
    if (!window.RS_TOR || !RS_TOR.online) return;
    if (laeuft) { nochmal = true; return; }
    laeuft = true;
    try {
      const neu = await RS_TOR.korrekturenHolen(liste);
      if (!neu) return;
      const ids = Array.from(new Set(Object.keys(liste).concat(Object.keys(neu))))
        .filter(id => !liste[id] !== !neu[id] || (liste[id] && neu[id] && liste[id].sha !== neu[id].sha));
      if (!ids.length) return;
      Object.keys(liste).forEach(id => delete liste[id]); Object.assign(liste, neu); ablegen();
      ids.forEach(einsetzen); melden();
      const namen = ids.map(nameVon).filter(Boolean);
      if (namen.length) RS.toast(RS.t("korrektur.neu", namen.join(", ")));
    } catch (e) { /* GitHub nicht erreichbar: beim nächsten Anlass */ }
    finally { laeuft = false; if (nochmal) { nochmal = false; abgleichen(); } }
  }
  /* Signal an alle anderen offenen Seiten: „es gibt etwas Neues“ – der Inhalt kommt verschlüsselt von GitHub, nicht übers Signal */
  let funk = null;
  async function funkStarten() {
    if (funk || !window.RS_TOR || !RS_TOR.online || !RS.liveVermittler) return;
    try {
      if (!window.Trystero) await RS.skriptLaden("app/vendor/trystero-0.25.4.js");
      const meta = await metaHolen();
      const raum = Trystero.joinRoom({ appId: "rising-sun-kartenwerk-korrekturen-1", password: "k-" + meta.namensalz, relayConfig: { urls: RS.liveVermittler } }, "korrekturen");
      funk = raum.makeAction("neu");
      funk.onMessage = () => abgleichen();
    } catch (e) { funk = null; }
  }
  function signal() { if (funk) funk.send({ neu: 1 }).catch(() => {}); }
  abgleichen().then(funkStarten);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") abgleichen(); });

  /* Fenster: der Card Maker wird für die Zeit der Bearbeitung in den Dialog umgehängt und danach zurückgelegt */
  let dialog = null, platz = null;
  function fenster() {
    if (dialog) return dialog;
    dialog = document.createElement("dialog"); dialog.className = "korrektur-dialog";
    dialog.innerHTML = '<div class="korrektur-kopf"><h2></h2><p class="leise"></p><div class="korrektur-knoepfe">' +
      '<button type="button" class="knopf hell" data-korrektur="original"></button><button type="button" class="knopf hell" data-korrektur="zu"></button></div></div><div class="korrektur-inhalt"></div>';
    document.body.appendChild(dialog);
    dialog.addEventListener("close", zuruecklegen);                // sicherheitshalber; die Wege unten rufen schliessen() selbst
    dialog.addEventListener("cancel", ev => { ev.preventDefault(); schliessen(); });
    dialog.addEventListener("click", async ev => {
      const b = ev.target.closest("[data-korrektur]"); if (!b) return;
      if (b.dataset.korrektur === "zu") return schliessen();
      const id = dialog.dataset.id;
      try { b.disabled = true; await entfernen(id); einsetzen(id); melden(); RS.toast(RS.t("korrektur.original")); schliessen(); }
      catch (e) { RS.toast(e.message); } finally { b.disabled = false; }
    });
    return dialog;
  }
  function schliessen() { if (dialog.open) dialog.close(); zuruecklegen(); }
  function zuruecklegen() {
    const sek = document.getElementById("ansicht-maker");
    if (!platz) return;                                          // schon zurückgelegt
    platz.eltern.insertBefore(sek, platz.danach); platz = null;
    sek.hidden = !/^#maker\b/.test(location.hash);
    RS.ansichtMaker.korrekturEnde();
  }
  RS.korrekturBearbeiten = function (id) {
    const k = RS.karte(id);
    if (!k || (k.eigen && !k.korrektur)) return;                  // eigene Karten bearbeitet man im Card Maker selbst
    if (!window.RS_TOR || !RS_TOR.online) return RS.toast(RS.t("korrektur.nurOnline"));
    const d = fenster(), sek = document.getElementById("ansicht-maker");
    d.dataset.id = id;
    d.querySelector("h2").textContent = RS.t("korrektur.titel", RS.name(k));
    d.querySelector("p").textContent = k.korrektur ? RS.t("korrektur.bearbeitetAm", RS.korrekturZeit(k)) : RS.t("korrektur.hinweis");
    d.querySelector('[data-korrektur="original"]').textContent = RS.t("korrektur.zurueck"); d.querySelector('[data-korrektur="original"]').hidden = !k.korrektur;
    d.querySelector('[data-korrektur="zu"]').textContent = RS.t("schliessen");
    platz = { eltern: sek.parentNode, danach: sek.nextSibling };
    d.querySelector(".korrektur-inhalt").appendChild(sek); sek.hidden = false;
    RS.ansichtMaker.korrekturStart(liste[id] ? { e: liste[id].e } : { karte: RS.kartenOriginal(id) }, async e => {
      const knopf = document.getElementById("m-speichern");
      try { knopf.disabled = true; await schreiben(id, e); einsetzen(id); melden(); RS.toast(RS.t("korrektur.gespeichert", e.name_de || e.name_en)); schliessen(); }
      catch (err) { RS.toast(err.message); } finally { knopf.disabled = false; }
    });
    d.showModal();
  };
  /* Clan für alle bearbeiten: dasselbe Fenster wie „Eigener Clan“ (app/clans.js), gespeichert wird wie bei den Karten */
  RS.clanKorrekturBearbeiten = function (cid) {
    const c = RS.clan(cid), id = "clan:" + cid; if (!c) return;
    if (c.eigen) return RS.ansichtClans.bearbeiten(cid);           // eigener Clan: gehört nur diesem Browser
    if (!window.RS_TOR || !RS_TOR.online) return RS.toast(RS.t("korrektur.nurOnline"));
    RS.ansichtClans.korrektur({ clan: c, original: original[id] || c, titel: RS.t("korrektur.titel", RS.clanName(c)),
      hinweis: c.korrektur ? RS.t("korrektur.bearbeitetAm", RS.korrekturZeit(c)) : RS.t("korrektur.hinweis"),
      speichern: async e => { await schreiben(id, e); einsetzen(id); melden(); RS.toast(RS.t("korrektur.gespeichert", nameVon(id))); },
      zurueck: c.korrektur ? async () => { await entfernen(id); einsetzen(id); melden(); RS.toast(RS.t("korrektur.original")); } : null });
  };
  /* Rechtsklick auf eine Karte oder einen Clan (Karten- und Clans-Reiter, Tierlist, Set-Maker) */
  document.addEventListener("contextmenu", ev => {
    const el = ev.target.closest(".mini[data-karte], .kachel[data-id], .marke-karte[data-id], [data-gross], .clan-kachel[data-clan]");
    if (!el) return;
    const cid = el.dataset.clan || (el.classList.contains("clan") ? el.dataset.id : null);
    if (cid) { ev.preventDefault(); return RS.clanKorrekturBearbeiten(cid); }
    const id = el.dataset.id || el.dataset.gross || el.dataset.karte;
    if (!RS.karte(id)) return;
    ev.preventDefault(); RS.korrekturBearbeiten(id);
  });
})(window.RS);
