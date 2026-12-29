/* Clans-Reiter: alle Clans mit Fähigkeit und – aus der Tierlist „Karten je Clan“ – ihre besten
   Karten und Anti-Synergien. Karten sind nicht clan-gebunden (Daniel 11.10.2026). */
(function (RS) {
  "use strict";

  function kleineKarten(ids) {
    const box = document.createElement("div"); box.className = "clan-karten";
    ids.slice(0, 8).forEach(id => {
      const k = RS.karte(id); if (!k) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "mini"; b.dataset.karte = id; b.title = RS.name(k);
      b.appendChild(RS.bildElement(k, true)); box.appendChild(b);
    });
    if (!box.children.length) { const p = document.createElement("p"); p.className = "leise"; p.textContent = RS.t("clans.nochNichts"); box.appendChild(p); }
    return box;
  }

  /* Filter oben (Daniel 18.10.2026): Original-Clans / Clans der Gruppe / eigene; Wahl bleibt im Browser */
  const FILTER = { alle: () => true, basis: c => !c.gruppe && !c.eigen, gruppe: c => !!c.gruppe, eigen: c => !!c.eigen };
  const filterWahl = () => { const f = RS.speicher.lesen("clans.filter", "alle"); return FILTER[f] ? f : "alle"; };
  function zeichnen() {
    const raster = document.getElementById("clans-raster");
    raster.textContent = "";
    document.getElementById("clans-hinweis").textContent = RS.t("clans.hinweis");
    const f = filterWahl(), zahl = k => RS.alleClans().filter(FILTER[k]).length;
    document.getElementById("clans-filter").innerHTML = Object.keys(FILTER).map(k =>
      '<button type="button" class="chip' + (k === f ? " an" : "") + '" data-clans-filter="' + k + '" aria-pressed="' + (k === f) + '">' +
      RS.esc(RS.t("clans.filter." + k)) + " (" + zahl(k) + ")</button>").join("");
    RS.alleClans().filter(FILTER[f]).forEach(c => {
      const karte = document.createElement("article");
      karte.className = "clan-kachel"; karte.style.setProperty("--clan", c.farbe); karte.dataset.clan = c.id;
      const stufen = RS.ansichtTierlist.clanStufen(c.id);
      const oben = stufen.length ? stufen[0].ids : [], unten = stufen.length > 1 ? stufen[stufen.length - 1].ids : [];
      karte.innerHTML =
        '<div class="clan-kopf"><span data-clan-karte></span><div><h3>' + RS.esc(RS.clanName(c)) + "</h3>" +
        '<p class="leise">' + RS.esc(c.eigen ? RS.t("clans.eigenerClan") : RS.boxName(c.box)) + (c.dynastie ? " · " + RS.esc(RS.t("clans.dynastie")) : "") + "</p>" +
        (c.korrektur ? '<p class="leise klein">✎ ' + RS.esc(RS.t("korrektur.bearbeitetAm", RS.korrekturZeit(c))) + "</p>" : "") +
        (RS.clanMotto(c) ? '<p class="motto">' + RS.esc(RS.zitat(RS.clanMotto(c))) + "</p>" : "") + "</div></div>" +
        (c.start && c.start.heimat ? '<p class="leise klein">' + RS.esc(RS.t("tisch.startWerte", ((RS.D.brett || {}).provinzen || []).reduce((n, p) => p.id === c.start.heimat ? p.name : n, c.start.heimat),
          c.start.einkommen === "" ? "?" : c.start.einkommen, c.start.rang === "" ? "?" : c.start.rang)) + "</p>" : "") +
        "<h4>" + RS.esc(RS.t("clans.faehigkeit")) + (c.faehigkeit_name ? " · " + RS.esc(RS.sprache === "de" ? (c.faehigkeit_name_de || c.faehigkeit_name) : c.faehigkeit_name) : "") + "</h4>" +
        '<p class="faehigkeit">' + RS.esc(RS.clanFaehigkeit(c)) + "</p>" +
        '<p class="leise klein">' + RS.esc(c.dynastie ? RS.t("clans.regelDynastie") : RS.t("clans.regelNormal")) +
        (c.eigen ? "" : " · " + RS.esc(RS.t("clans.quelle")) + ": " + RS.esc(RS.quelle(c))) + "</p>" +
        "<h4>" + RS.esc(RS.t("clans.top")) + "</h4><div data-platz=\"oben\"></div>" +
        "<h4>" + RS.esc(RS.t("clans.anti")) + "</h4><div data-platz=\"unten\"></div>" +
        '<div class="clan-knoepfe"><button class="knopf" type="button" data-clan-tier="' + c.id + '">' + RS.esc(RS.t("clans.synergie")) + "</button>" +
        (c.eigen ? "" : '<button class="knopf hell" type="button" data-clan-vorlage="' + c.id + '">' + RS.esc(RS.t("clans.alsVorlage")) + "</button>") +
        (c.eigen ? '<button class="knopf hell" type="button" data-clan-bearbeiten="' + c.id + '">' + RS.esc(RS.t("clans.bearbeiten")) + "</button>" +
          '<button class="knopf hell" type="button" data-clan-loeschen="' + c.id + '">' + RS.esc(RS.t("clans.loeschen")) + "</button>" : "") + "</div>";
      karte.querySelector('[data-platz="oben"]').appendChild(kleineKarten(oben));
      karte.querySelector('[data-platz="unten"]').appendChild(kleineKarten(unten));
      karte.querySelector("[data-clan-karte]").replaceWith(RS.clanKarte(c));
      raster.appendChild(karte);
    });
  }

  /* ---------- Eigenen Clan anlegen / bearbeiten ---------- */
  let entwurf = null, espr = "de", korrektur = null;              // korrektur: Clan für alle bearbeiten (app/korrekturen.js)
  const leerClan = () => ({ id: null, eigen: true, box: "eigen", name_de: "", name_en: "", motto_de: "", motto: "", faehigkeit_name_de: "",
    faehigkeit_name: "", faehigkeit_de: "", faehigkeit_en: "", farbe: "#8f5a3c", bild: "", dynastie: false,
    start: { heimat: "", rang: "", einkommen: "", status: "eigen" } });
  // je Sprache: Feldname im Formular -> Feld im Clan
  const FELDER = { name: ["name_de", "name_en"], motto: ["motto_de", "motto"], faehigkeit_name: ["faehigkeit_name_de", "faehigkeit_name"], faehigkeit: ["faehigkeit_de", "faehigkeit_en"] };
  function formularFuellen() {
    const f = document.getElementById("clan-form");
    Object.entries(FELDER).forEach(([n, [de, en]]) => {
      f.elements[n].value = entwurf[espr === "de" ? de : en] || "";
      f.elements[n].placeholder = entwurf[espr === "de" ? en : de] || "";
    });
    f.elements.farbe.value = entwurf.farbe; f.elements.dynastie.checked = !!entwurf.dynastie; f.elements.bild.value = "";
    // Startwerte für Partien (Heimat, Ehrenrang, Einkommen) – ohne Heimat kann der Clan nicht in eine Partie
    const st = entwurf.start || (entwurf.start = { heimat: "", rang: "", einkommen: "", status: "eigen" });
    f.elements.heimat.innerHTML = '<option value="">–</option>' + ((RS.D.brett || {}).provinzen || []).map(p => '<option value="' + p.id + '">' + RS.esc(p.name) + "</option>").join("");
    f.elements.heimat.value = st.heimat || ""; f.elements.rang.value = st.rang === "" || st.rang == null ? "" : st.rang; f.elements.einkommen.value = st.einkommen === "" || st.einkommen == null ? "" : st.einkommen;
    document.querySelectorAll("#clan-sprache button").forEach(b => b.classList.toggle("an", b.dataset.espr === espr));
    vorschau();
    document.getElementById("clan-bild-weg").hidden = korrektur ? !/^data:/.test(entwurf.wappen || "") : !entwurf.bild;
    document.getElementById("clan-grund-weg").hidden = !entwurf.grund;
    f.elements.grund.value = "";
    f.elements.vorlage.innerHTML = '<option value="">' + RS.esc(RS.t("clans.vorlageLeer")) + "</option>" +
      RS.alleClans().filter(c => c.id !== entwurf.id).map(c => '<option value="' + RS.esc(c.id) + '">' + RS.esc(RS.clanName(c)) + "</option>").join("");
  }
  function vorschau() { const v = document.getElementById("clan-vorschau"); v.textContent = ""; v.appendChild(RS.clanKarte(entwurf, espr)); }
  /* Vorlage (Daniel 18.10.2026: „für alle bestehenden … Bilder einfügbar, Schrift ersetzen“): Texte, Farbe, Startwerte und
     Wappen eines bestehenden Clans in den Entwurf kopieren – das Original bleibt unverändert */
  function vorlageUebernehmen(id) {
    const c = RS.clan(id); if (!c) return;
    const kopie = JSON.parse(JSON.stringify(c));
    ["name_de", "name_en", "motto_de", "motto", "faehigkeit_name_de", "faehigkeit_name", "faehigkeit_de", "faehigkeit_en", "farbe", "dynastie"].forEach(k => (entwurf[k] = kopie[k] == null ? entwurf[k] : kopie[k]));
    if (!entwurf.name_de && kopie.name) entwurf.name_de = kopie.name;
    entwurf.start = Object.assign({ heimat: "", rang: "", einkommen: "" }, kopie.start || {}, { status: "eigen" });
    const w = RS.clanWappen(c);
    entwurf.vorlage = c.vorlage || c.id; entwurf.bild = c.eigen ? c.bild || "" : ""; entwurf.wappen = c.eigen ? c.wappen || "" : (w && /^data:/.test(w) ? w : "");
    entwurf.grund = c.grund || "";
    formularFuellen();
  }
  /* Beschriftung des Fensters: eigener Clan oder Korrektur für alle */
  function dialogKopf() {
    const d = document.getElementById("clan-dialog"), k = korrektur;
    d.querySelector("h3").textContent = k ? k.titel : RS.t("clans.eigenTitel");
    const h = document.getElementById("clan-korrektur-hinweis"); h.hidden = !k; h.textContent = k ? k.hinweis : "";
    d.querySelector('[name="vorlage"]').closest("label").hidden = !!k;
    d.querySelector('[type="submit"]').textContent = RS.t(k ? "korrektur.speichern" : "maker.speichern");
    const z = document.getElementById("clan-original"); z.hidden = !(k && k.zurueck); z.textContent = RS.t("korrektur.zurueck");
  }
  const KORREKTUR_FELDER = ["name_de", "name_en", "motto_de", "motto", "faehigkeit_name_de", "faehigkeit_name", "faehigkeit_de", "faehigkeit_en",
    "farbe", "dynastie", "start", "wappen", "bild", "grund"];
  function korrekturOeffnen(k) {
    korrektur = k; entwurf = JSON.parse(JSON.stringify(k.clan)); espr = RS.sprache;
    formularFuellen(); dialogKopf();
    document.getElementById("clan-dialog").showModal();
  }
  function oeffnen(id, vorlage) {
    korrektur = null; dialogKopf();
    const vorhanden = id && RS.eigeneClans.alle().find(c => c.id === id);
    entwurf = vorhanden ? JSON.parse(JSON.stringify(vorhanden)) : leerClan();
    if (vorlage) { espr = RS.sprache; vorlageUebernehmen(vorlage); }
    espr = RS.sprache;
    formularFuellen();
    document.getElementById("clan-dialog").showModal();
  }
  function bildLesen(datei, groesse) {
    return new Promise((ok, fehler) => {
      const leser = new FileReader();
      leser.onerror = () => fehler(new Error(RS.t("err.bildLesen")));
      leser.onload = () => {
        const img = new Image();
        img.onerror = () => fehler(new Error(RS.t("err.keinBild")));
        img.onload = () => {
          const s = Math.min(1, (groesse || 320) / Math.max(img.width, img.height)), cv = document.createElement("canvas");
          cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
          cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
          ok(cv.toDataURL("image/webp", .88));
        };
        img.src = leser.result;
      };
      leser.readAsDataURL(datei);
    });
  }
  function dialogStart() {
    const d = document.getElementById("clan-dialog"), f = document.getElementById("clan-form");
    d.addEventListener("click", ev => { if (ev.target === d || ev.target.closest("[data-schliessen]")) d.close(); });
    f.addEventListener("input", ev => {
      const n = ev.target.name;
      if (FELDER[n]) entwurf[FELDER[n][espr === "de" ? 0 : 1]] = ev.target.value;
      if (n === "farbe") entwurf.farbe = ev.target.value;
      if (n === "dynastie") entwurf.dynastie = ev.target.checked;
      if (n === "heimat") entwurf.start.heimat = ev.target.value;
      if (n === "rang" || n === "einkommen") entwurf.start[n] = ev.target.value === "" ? "" : Math.max(0, Math.round(Number(ev.target.value) || 0));
      if (n === "vorlage") { if (ev.target.value) vorlageUebernehmen(ev.target.value); return; }
      vorschau();
    });
    f.elements.grund.addEventListener("change", async ev => {
      const datei = ev.target.files[0]; if (!datei) return;
      try { entwurf.grund = await bildLesen(datei, 480); formularFuellen(); } catch (e) { RS.toast(e.message); }
    });
    document.getElementById("clan-grund-weg").addEventListener("click", () => { entwurf.grund = ""; formularFuellen(); });
    f.elements.bild.addEventListener("change", async ev => {
      const datei = ev.target.files[0]; if (!datei) return;
      try { entwurf.bild = await bildLesen(datei); if (korrektur) entwurf.wappen = entwurf.bild; formularFuellen(); } catch (e) { RS.toast(e.message); }
    });
    document.getElementById("clan-bild-weg").addEventListener("click", () => {
      if (korrektur) { entwurf.wappen = korrektur.original.wappen || ""; entwurf.bild = korrektur.original.bild || ""; } else entwurf.bild = "";
      formularFuellen();
    });
    /* Speichern oder Zurücksetzen für alle; der Knopf bleibt gesperrt, bis GitHub geantwortet hat */
    async function fuerAlle(knopf, tun) {
      knopf.disabled = true;
      try { await tun(); d.close(); } catch (e) { RS.toast(e.message); } finally { knopf.disabled = false; }
    }
    document.getElementById("clan-original").addEventListener("click", ev => { if (korrektur && korrektur.zurueck) fuerAlle(ev.currentTarget, korrektur.zurueck); });
    document.getElementById("clan-sprache").addEventListener("click", ev => { const b = ev.target.closest("[data-espr]"); if (b) { espr = b.dataset.espr; formularFuellen(); } });
    f.addEventListener("submit", ev => {
      ev.preventDefault();
      if (!(entwurf.name_de || entwurf.name_en || "").trim()) return RS.toast(RS.t("clans.nameFehlt"));
      if (korrektur) {
        const e = {}; KORREKTUR_FELDER.forEach(k => { if (entwurf[k] !== undefined) e[k] = entwurf[k]; });
        return fuerAlle(f.querySelector('[type="submit"]'), () => korrektur.speichern(e));
      }
      const liste = RS.eigeneClans.alle();
      if (!entwurf.id) {
        const kurz = (entwurf.name_en || entwurf.name_de).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "clan";
        entwurf.id = "eigen-" + kurz + "-" + Date.now().toString(36);
        liste.push(entwurf);
      } else { const i = liste.findIndex(c => c.id === entwurf.id); if (i >= 0) liste[i] = entwurf; else liste.push(entwurf); }
      RS.eigeneClans.speichern(liste);
      d.close();
      RS.toast(RS.t("clans.gespeichert", RS.clanName(entwurf)));
    });
  }

  RS.ansichtClans = {
    korrektur: korrekturOeffnen, bearbeiten: id => oeffnen(id),
    start() {
      dialogStart();
      document.getElementById("clans-neu").addEventListener("click", () => oeffnen(null));
      document.getElementById("clans-raster").addEventListener("click", ev => {
        const b = ev.target.closest("[data-clan-bearbeiten]"); if (b) return oeffnen(b.dataset.clanBearbeiten);
        const l = ev.target.closest("[data-clan-loeschen]");
        if (l) {
          const liste = RS.eigeneClans.alle(), i = liste.findIndex(c => c.id === l.dataset.clanLoeschen); if (i < 0) return;
          const weg = liste.splice(i, 1)[0]; RS.eigeneClans.speichern(liste);
          return RS.toast(RS.t("clans.geloescht", RS.clanName(weg)), { text: RS.t("rueckgaengig"), tun: () => { const n = RS.eigeneClans.alle(); n.splice(i, 0, weg); RS.eigeneClans.speichern(n); } });
        }
        const t = ev.target.closest("[data-clan-tier]"); if (t) return RS.ansichtTierlist.oeffneClan(t.dataset.clanTier);
        const v = ev.target.closest("[data-clan-vorlage]"); if (v) return oeffnen(null, v.dataset.clanVorlage);
        const m = ev.target.closest("[data-karte]"); if (m) RS.grossAnsicht(m.dataset.karte);
      });
      document.getElementById("clans-filter").addEventListener("click", ev => {
        const b = ev.target.closest("[data-clans-filter]"); if (b) { RS.speicher.schreiben("clans.filter", b.dataset.clansFilter); zeichnen(); }
      });
      RS.hoeren("sprache", zeichnen);
      RS.hoeren("tierlist", zeichnen);
      RS.hoeren("eigene", zeichnen);
      RS.hoeren("clans", zeichnen);
      zeichnen();
    }
  };
})(window.RS);
