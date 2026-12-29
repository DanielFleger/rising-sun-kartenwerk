/* Card Maker: Formular links, Vorschau rechts, eigene Karten darunter.
   Jede eigene Karte hat Name, Überschrift und Text auf Deutsch UND Englisch (leer = andere Sprache). */
(function (RS) {
  "use strict";
  const form = () => document.getElementById("maker-form");
  let e = beispiel();
  let mspr = RS.sprache;                 // Sprache, in der gerade bearbeitet wird

  function beispiel() {
    return { id: null, name_de: "Pfad der Gruppe", name_en: "Path of the Group", ueberschrift_de: "", ueberschrift_en: "",
      text_de: "Wenn du diese Karte kaufst, erhältst du {M} und {SP}.", text_en: "When you buy this card, gain {M} and {SP}.",
      art: "verbesserung", kosten: 1, kanji: "", einschraenkung: "", jahreszeit: "", basis: null,
      art_eigen_de: "", art_eigen_en: "", rahmen: "", jahreszeit_eigen_de: "", jahreszeit_eigen_en: "",
      ebenen: [], schrift: null,
      bringt: ["muenzen", "siegpunkte"], wann: ["beim-beschwoeren"] };
  }
  function leer() {
    return Object.assign(beispiel(), { name_de: "", name_en: "", text_de: "", text_en: "", bringt: [], wann: [] });
  }
  const feld = (n, s) => e[n + "_" + s] || e[n + "_" + (s === "de" ? "en" : "de")] || "";
  /* Karte als Vorlage: zwei Ebenen (Hintergrund + Figur) und alle Texte und Werte der echten Karte */
  function vorlageVon(k) {
    return Object.assign(leer(), { ebenen: RS.ebenenFuerVorlage(k), basis: k.id, name_de: k.name.de, name_en: k.name.en, art: k.art, kosten: k.kosten || 0,
      ueberschrift_de: k.ueberschrift_de || "", ueberschrift_en: k.ueberschrift || "", text_de: k.text.de, text_en: k.text.en,
      einschraenkung: k.nur_fuer ? RS.L("einschraenkung", "dynastie") : "",
      jahreszeit: (k.vorkommen[0] || {}).jahreszeit || "", bringt: k.tags.bringt.slice(), wann: k.tags.wann.slice() });
  }
  let umleiten = null, vorher = null;        // Korrektur für alle: Speichern geht dorthin statt zu den eigenen Karten

  /* Mit Vorlage: echte Karte als Hintergrund, HTML-Darstellung (wie in der Kartenliste) */
  function vorschauOriginal() {
    const box = document.getElementById("m-karte");
    box.textContent = "";
    const v = RS.kartenAnsicht(RS.eigene.alsKarte(Object.assign({ id: "vorschau" }, e)), mspr);
    if (v) box.appendChild(RS.karteHtml(v, false));
    box.querySelectorAll(".rs-ebene").forEach(i => i.classList.toggle("gewaehlt", i.dataset.ebene === gewaehlt));
  }
  function vorschau() {
    const mitBasis = !!e.basis;
    document.getElementById("m-karte").hidden = false;
    document.querySelectorAll(".nur-eigenes-bild").forEach(x => (x.hidden = mitBasis));
    document.getElementById("m-karte").classList.toggle("figur-ziehbar", !!(e.ebenen && e.ebenen.length));
    vorschauOriginal();
  }

  function auswahlenFuellen() {
    const f = form();
    const art = f.elements.art.value || e.art;
    const echteArten = Object.keys(RS.LABELS.de.art).filter(a => a !== "eigen");
    f.elements.art.innerHTML = echteArten.map(a => '<option value="' + a + '">' + RS.esc(RS.L("art", a)) + "</option>").join("") +
      '<option value="eigen">' + RS.esc(RS.t("maker.artEigen")) + "</option>";
    f.elements.art.value = art;
    f.elements.rahmen.innerHTML = '<option value="">' + RS.esc(RS.t("maker.rahmenVorlage")) + "</option>" +
      echteArten.map(a => '<option value="' + a + '">' + RS.esc(RS.L("art", a)) + "</option>").join("");
    f.elements.jahreszeit.innerHTML = '<option value="">' + RS.esc(RS.t("keine")) + "</option>" +
      ["fruehling", "sommer", "herbst"].map(j => '<option value="' + j + '">' + RS.esc(RS.L("jahreszeit", j)) + "</option>").join("") +
      '<option value="eigen">' + RS.esc(RS.t("maker.jzEigen")) + "</option>";
    const chips = (id, gruppe) => (document.getElementById(id).innerHTML = Object.keys(RS.LABELS.de[gruppe])
      .map(w => '<button type="button" class="chip" data-wert="' + w + '">' + RS.esc(RS.L(gruppe, w)) + "</button>").join(""));
    chips("m-bringt", "bringt"); chips("m-wann", "wann");
    const vorlage = document.getElementById("m-vorlage");
    vorlage.innerHTML = '<option value="">' + RS.esc(RS.t("maker.ohneVorlage")) + "</option>";
    Object.keys(RS.LABELS.de.art).filter(a => a !== "eigen").forEach(a => {
      const g = document.createElement("optgroup"); g.label = RS.L("art", a);
      RS.sortieren(RS.D.karten.filter(k => k.art === a), "name")
        .forEach(k => { const o = document.createElement("option"); o.value = k.id; o.textContent = RS.name(k); g.appendChild(o); });
      if (g.children.length) vorlage.appendChild(g);
    });
  }

  function formularFuellen() {
    const f = form();
    f.elements.name.value = e["name_" + mspr] || "";
    f.elements.ueberschrift.value = e["ueberschrift_" + mspr] || "";
    f.elements.text.value = e["text_" + mspr] || "";
    f.elements.name.placeholder = e["name_" + (mspr === "de" ? "en" : "de")] || "";
    f.elements.text.placeholder = e["text_" + (mspr === "de" ? "en" : "de")] || "";
    ["kanji", "einschraenkung", "jahreszeit", "rahmen"].forEach(n => (f.elements[n].value = e[n] || ""));
    f.elements.art.value = e.art;

    // eigene Art / Jahreszeit: Namensfeld je Sprache, nur sichtbar wenn gewählt
    f.elements.art_eigen.value = e["art_eigen_" + mspr] || "";
    f.elements.art_eigen.placeholder = e["art_eigen_" + (mspr === "de" ? "en" : "de")] || "";
    f.elements.jahreszeit_eigen.value = e["jahreszeit_eigen_" + mspr] || "";
    f.elements.jahreszeit_eigen.placeholder = e["jahreszeit_eigen_" + (mspr === "de" ? "en" : "de")] || "";
    document.querySelectorAll(".nur-art-eigen").forEach(x => (x.hidden = e.art !== "eigen"));
    document.querySelectorAll(".nur-jz-eigen").forEach(x => (x.hidden = e.jahreszeit !== "eigen"));
    ebenenZeichnen();
    const s = e.schrift || {};
    f.elements.schrift_farbe.value = s.farbe || "#1d1814";
    f.elements.schrift_schatten.value = s.schatten || "leuchten";
    f.elements.schrift_schattenfarbe.value = s.schattenFarbe || "#f1e8d4";
    document.querySelectorAll("#m-sprache button").forEach(b => b.classList.toggle("an", b.dataset.mspr === mspr));
    document.querySelectorAll("#m-kosten button").forEach(b => b.classList.toggle("an", Number(b.dataset.wert) === Number(e.kosten)));
    document.getElementById("m-kosten-zahl").value = e.kosten;
    document.getElementById("m-vorlage").value = e.basis || "";
    document.querySelectorAll("#m-bringt .chip").forEach(c => c.classList.toggle("an", e.bringt.includes(c.dataset.wert)));
    document.querySelectorAll("#m-wann .chip").forEach(c => c.classList.toggle("an", e.wann.includes(c.dataset.wert)));
    document.getElementById("m-speichern").textContent = RS.t(umleiten ? "korrektur.speichern" : e.id ? "maker.aendern" : "maker.speichern");
    vorschau();
  }

  function bildVerkleinern(datei, mitDurchsicht) {
    return new Promise((ok, fehler) => {
      const leser = new FileReader();
      leser.onerror = () => fehler(new Error(RS.t("err.bildLesen")));
      leser.onload = () => {
        const img = new Image();
        img.onerror = () => fehler(new Error(RS.t("err.keinBild")));
        img.onload = () => {
          const s = Math.min(1, (mitDurchsicht ? 800 : 900) / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          // Figur: durchsichtige Stellen bleiben erhalten (WebP mit Alpha; Browser ohne WebP liefern PNG)
          ok(mitDurchsicht ? c.toDataURL("image/webp", .9) : c.toDataURL("image/jpeg", .85));
        };
        img.src = leser.result;
      };
      leser.readAsDataURL(datei);
    });
  }

  /* ---------- Ebenen ---------- */
  let gewaehlt = null;                                        // Kennung der ausgewählten Ebene
  const VERH = 1306 / 819;
  const ebene = () => (e.ebenen || []).find(x => x.id === gewaehlt);
  const neueId = () => "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function ebeneName(x) {
    if (x.quelle === "karte") { const k = RS.karte(x.karte); return (k ? RS.name(k) : x.karte) + " – " + RS.t("maker.teil." + x.teil); }
    return x.name || RS.t("maker.ebeneBildName");
  }
  /* Alte eigene Karten (Hintergrundbild/Figur als Einzelfelder) in Ebenen umdeuten */
  function umdeuten() {
    if (Array.isArray(e.ebenen)) return;
    const vorlage = e.basis && !e.bildDaten ? (RS.kartenOriginal ? RS.kartenOriginal(e.basis) : RS.karte(e.basis)) : null;
    e.ebenen = (vorlage ? RS.ebenenFuerVorlage(vorlage) : []).concat(RS.ebenenVon(e).map(x => Object.assign({}, x, { id: neueId() })));
    delete e.bildDaten; delete e.figur; delete e.figur_x; delete e.figur_y; delete e.figur_g;
  }
  /* Füllende Ebene in feste Lage umwandeln, damit sie verschoben/skaliert werden kann */
  function loesen(x) {
    if (!x.fuellend) return;
    x.fuellend = false; x.x = .5; x.y = .5; x.g = Math.max(1, VERH * (x.ar || 1 / VERH));
  }
  function grundlage(x) {
    if (x.quelle === "karte" && x.teil === "figur") { const k = RS.karte(x.karte); if (k && k.ebenen) return Object.assign({}, RS.figurEbene(k), { id: x.id }); }
    if (x.quelle === "karte") return { fuellend: true, r: 0 };
    return { fuellend: false, x: .5, y: .45, g: .6, r: 0 };
  }
  function ebenenZeichnen() {
    e.ebenen = e.ebenen || [];
    if (gewaehlt && !ebene()) gewaehlt = null;
    const liste = document.getElementById("m-ebenen");
    liste.innerHTML = e.ebenen.length ? e.ebenen.slice().reverse().map(x =>
      '<li class="ebene-zeile' + (x.id === gewaehlt ? " an" : "") + (x.sichtbar === false ? " aus" : "") + '" data-ebene="' + RS.esc(x.id) + '">' +
      '<img alt="" src="' + RS.esc(RS.ebeneQuelle(x) || "") + '"><span>' + RS.esc(ebeneName(x)) + "</span>" +
      '<button type="button" data-tun="sicht" title="' + RS.esc(RS.t("maker.ebeneSicht")) + '" aria-label="' + RS.esc(RS.t("maker.ebeneSicht")) + '">' + (x.sichtbar === false ? "○" : "◉") + "</button>" +
      '<button type="button" data-tun="hoch" title="' + RS.esc(RS.t("maker.ebeneHoch")) + '" aria-label="' + RS.esc(RS.t("maker.ebeneHoch")) + '">▲</button>' +
      '<button type="button" data-tun="runter" title="' + RS.esc(RS.t("maker.ebeneRunter")) + '" aria-label="' + RS.esc(RS.t("maker.ebeneRunter")) + '">▼</button>' +
      '<button type="button" data-tun="weg" title="' + RS.esc(RS.t("maker.ebeneEntfernen")) + '" aria-label="' + RS.esc(RS.t("maker.ebeneEntfernen")) + '">✕</button></li>').join("")
      : '<li class="leer">' + RS.esc(RS.t("maker.ebenenLeer")) + "</li>";
    const x = ebene();
    document.getElementById("m-ebene-regler").hidden = !x;
    if (x) {
      const f = form(), g = x.fuellend ? { x: .5, y: .5, g: Math.max(1, VERH * (x.ar || 1 / VERH)) } : x;
      document.getElementById("m-ebene-name").textContent = ebeneName(x);
      f.elements.ebene_g.value = g.g; f.elements.ebene_r.value = x.r || 0; f.elements.ebene_x.value = g.x; f.elements.ebene_y.value = g.y;
    }
  }
  function ebeneHinzu(x) { e.ebenen = (e.ebenen || []).concat(x); gewaehlt = x.id; ebenenZeichnen(); vorschau(); }
  function karteAuswahlFuellen() {
    const s = document.getElementById("m-ebene-karte");
    s.innerHTML = '<option value="">' + RS.esc(RS.t("maker.ebeneKarte")) + "</option>";
    Object.keys(RS.LABELS.de.art).filter(a => a !== "eigen").forEach(a => {
      const g = document.createElement("optgroup"); g.label = RS.L("art", a);
      RS.sortieren(RS.D.karten.filter(k => k.art === a && k.ebenen), "name").forEach(k => ["figur", "hintergrund"].forEach(teil => {
        const o = document.createElement("option"); o.value = k.id + "|" + teil; o.textContent = RS.name(k) + " – " + RS.t("maker.teil." + teil); g.appendChild(o);
      }));
      if (g.children.length) s.appendChild(g);
    });
  }
  function ebenenStart() {
    karteAuswahlFuellen();
    RS.hoeren("sprache", karteAuswahlFuellen);
    document.getElementById("m-ebene-datei").addEventListener("change", async ev => {
      const datei = ev.target.files[0]; ev.target.value = ""; if (!datei) return;
      try {
        const daten = await bildVerkleinern(datei, true);
        const img = await RS.bildAusAdresse(daten);
        ebeneHinzu({ id: neueId(), quelle: "bild", daten, name: datei.name.replace(/\.[^.]+$/, ""), x: .5, y: .45, g: .6, r: 0,
          ar: img ? img.width / img.height : 1 });
      } catch (err) { RS.toast(err.message); }
    });
    document.getElementById("m-ebene-karte").addEventListener("change", ev => {
      const [id, teil] = ev.target.value.split("|"); ev.target.value = "";
      const k = RS.karte(id); if (!k || !k.ebenen) return;
      ebeneHinzu(teil === "figur" ? RS.figurEbene(k)
        : { id: neueId(), quelle: "karte", karte: k.id, teil: "hintergrund", fuellend: true, r: 0, ar: 1 / VERH });
    });
    document.getElementById("m-ebenen").addEventListener("click", ev => {
      const zeile = ev.target.closest(".ebene-zeile"); if (!zeile) return;
      const i = e.ebenen.findIndex(x => x.id === zeile.dataset.ebene); if (i < 0) return;
      const tun = (ev.target.closest("[data-tun]") || {}).dataset;
      if (tun && tun.tun === "sicht") e.ebenen[i].sichtbar = e.ebenen[i].sichtbar === false;
      else if (tun && tun.tun === "hoch" && i < e.ebenen.length - 1) e.ebenen.splice(i + 1, 0, e.ebenen.splice(i, 1)[0]);
      else if (tun && tun.tun === "runter" && i > 0) e.ebenen.splice(i - 1, 0, e.ebenen.splice(i, 1)[0]);
      else if (tun && tun.tun === "weg") return ebeneWeg(e.ebenen[i].id);
      else gewaehlt = e.ebenen[i].id;
      ebenenZeichnen(); vorschau();
    });
    document.getElementById("m-ebene-fuellend").addEventListener("click", () => { const x = ebene(); if (x) { x.fuellend = true; x.r = 0; ebenenZeichnen(); vorschau(); } });
    document.getElementById("m-ebene-original").addEventListener("click", () => {
      const x = ebene(); if (!x) return;
      Object.assign(x, grundlage(x)); ebenenZeichnen(); vorschau();
    });
    document.getElementById("m-ebene-weg").addEventListener("click", () => { if (gewaehlt) ebeneWeg(gewaehlt); });
    // In der Vorschau: anklicken = auswählen, ziehen = verschieben, Mausrad = Größe, Umschalt + Mausrad = drehen
    const box = document.getElementById("m-karte");
    let zug = null;
    box.addEventListener("pointerdown", ev => {
      if (ev.button > 0) return;
      const ziel = ev.target.closest(".rs-ebene");
      if (ziel) gewaehlt = ziel.dataset.ebene;
      const x = ebene(); if (!x) return;
      const karte = box.querySelector(".rs-karte"); if (!karte) return;
      loesen(x);
      const r = karte.getBoundingClientRect();
      zug = { px: ev.clientX, py: ev.clientY, x: x.x, y: x.y, b: r.width, h: r.height };
      try { box.setPointerCapture(ev.pointerId); } catch (err) { /* ohne Festhalten geht es auch */ }
      box.classList.add("zieht"); ev.preventDefault();
      ebenenZeichnen(); vorschau();
    });
    box.addEventListener("pointermove", ev => {
      if (!zug) return;
      const x = ebene(); if (!x) return;
      x.x = zug.x + (ev.clientX - zug.px) / zug.b; x.y = zug.y + (ev.clientY - zug.py) / zug.h;
      const img = box.querySelector('.rs-ebene[data-ebene="' + CSS.escape(x.id) + '"]');   // flüssig: nur diese Ebene bewegen
      if (img) { img.style.left = x.x * 100 + "%"; img.style.top = x.y * 100 + "%"; }
    });
    const ende = () => { if (!zug) return; zug = null; box.classList.remove("zieht"); ebenenZeichnen(); };
    box.addEventListener("pointerup", ende);
    box.addEventListener("pointercancel", ende);
    box.addEventListener("wheel", ev => {
      const x = ebene(); if (!x) return;
      ev.preventDefault(); loesen(x);
      const richtung = Math.sign(ev.deltaY);
      if (ev.shiftKey) x.r = Math.max(-180, Math.min(180, (x.r || 0) + richtung * 3));
      else x.g = Math.max(.05, Math.min(2.5, x.g * (1 - richtung * .05)));
      ebenenZeichnen(); vorschau();
    }, { passive: false });
  }
  function ebeneWeg(id) {
    const i = e.ebenen.findIndex(x => x.id === id); if (i < 0) return;
    const weg = e.ebenen.splice(i, 1)[0];
    if (gewaehlt === id) gewaehlt = null;
    ebenenZeichnen(); vorschau();
    RS.toast(RS.t("maker.ebeneWeg", ebeneName(weg)), { text: RS.t("rueckgaengig"), tun: () => { e.ebenen.splice(i, 0, weg); gewaehlt = weg.id; ebenenZeichnen(); vorschau(); } });
  }

  function eigeneZeichnen() {
    const liste = RS.eigene.alle();
    const raster = document.getElementById("eigene-raster");
    raster.textContent = "";
    document.getElementById("eigene-zahl").textContent = "· " + liste.length;
    if (!liste.length) { raster.innerHTML = '<p class="leer">' + RS.esc(RS.t("eigene.leer")) + "</p>"; return; }
    liste.map(RS.eigene.alsKarte).forEach(k => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "kachel"; b.dataset.id = k.id; b.title = RS.t("eigene.bearbeiten", RS.name(k));
      b.appendChild(RS.bildElement(k, true));
      const u = document.createElement("div"); u.className = "unter";
      u.innerHTML = "<b>" + RS.esc(RS.name(k)) + "</b>";
      b.appendChild(u);
      raster.appendChild(b);
    });
  }

  function speichern(ev) {
    ev.preventDefault();
    if (!(e.name_de || e.name_en || "").trim()) return RS.toast(RS.t("toast.nameFehlt"));
    if (umleiten) return umleiten(Object.assign({}, e));
    const liste = RS.eigene.alle();
    const kopie = Object.assign({}, e);
    if (e.id) {
      const i = liste.findIndex(x => x.id === e.id);
      if (i >= 0) liste[i] = kopie; else liste.push(kopie);
    } else {
      const basis = (e.name_en || e.name_de).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "karte";
      e.id = kopie.id = "eigen-" + basis + "-" + Date.now().toString(36);
      liste.push(kopie);
    }
    RS.eigene.speichern(liste);
    RS.toast(RS.t("toast.gespeichert", e["name_" + RS.sprache] || e.name_de || e.name_en));
    formularFuellen();
  }

  function loeschen() {
    if (!e.id) return;
    const liste = RS.eigene.alle(), i = liste.findIndex(x => x.id === e.id);
    if (i < 0) return;
    const weg = liste.splice(i, 1)[0];
    RS.eigene.speichern(liste);
    e = leer(); formularFuellen();
    RS.toast(RS.t("toast.geloescht", weg.name_de || weg.name_en), { text: RS.t("rueckgaengig"), tun: () => { const l = RS.eigene.alle(); l.splice(i, 0, weg); RS.eigene.speichern(l); } });
  }

  function dateiSpeichern() {
    const blob = new Blob([JSON.stringify({ art: "rising-sun-eigene-karten", stand: new Date().toISOString(), karten: RS.eigene.alle() }, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "eigene-karten.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function dateiLaden(datei) {
    const leser = new FileReader();
    leser.onload = () => {
      try {
        const daten = JSON.parse(leser.result);
        const neu = Array.isArray(daten) ? daten : daten.karten;
        if (!Array.isArray(neu)) throw new Error();
        const n = RS.eigeneUebernehmen(neu, true);
        RS.toast(RS.t("toast.eigeneGeladen", n));
      } catch (err) { RS.toast(RS.t("toast.keineEigenen")); }
    };
    leser.readAsText(datei);
  }

  RS.ansichtMaker = {
    /* Korrektur einer Karte für alle (Rechtsklick): Formular mit der Karte füllen, Speichern umleiten; danach alter Stand zurück */
    korrekturStart(daten, beimSpeichern) {
      vorher = e; umleiten = beimSpeichern;
      e = daten.e ? Object.assign(leer(), daten.e) : vorlageVon(daten.karte);
      if (daten.e) umdeuten();
      formularFuellen();
    },
    korrekturEnde() { if (!umleiten) return; umleiten = null; e = vorher || beispiel(); vorher = null; formularFuellen(); },
    start() {
      const f = form();
      document.getElementById("m-kosten").innerHTML = [0, 1, 2, 3, 4, 5].map(k => '<button type="button" data-wert="' + k + '">' + k + "</button>").join("");
      document.querySelectorAll(".symbol-knoepfe [data-symbol]").forEach(b => {
        const s = b.dataset.symbol;
        if (s === "{SP}") b.innerHTML = RS.ICON.SP; if (s === "{M}") b.innerHTML = RS.ICON.M; if (s === "{R}") b.innerHTML = RS.ICON.R;
      });
      auswahlenFuellen();

      f.addEventListener("input", ev => {
        const n = ev.target.name;
        if (["name", "ueberschrift", "text", "art_eigen", "jahreszeit_eigen"].includes(n)) { e[n + "_" + mspr] = ev.target.value; vorschau(); }
        else if (["art", "jahreszeit"].includes(n)) { e[n] = ev.target.value; formularFuellen(); }
        else if (["kanji", "einschraenkung", "rahmen"].includes(n)) { e[n] = ev.target.value; vorschau(); }
        else if (n && n.startsWith("schrift_")) {
          e.schrift = { farbe: f.elements.schrift_farbe.value, schatten: f.elements.schrift_schatten.value,
            schattenFarbe: f.elements.schrift_schattenfarbe.value };
          vorschau();
        }
        else if (n && n.startsWith("ebene_")) { const x = ebene(); if (!x) return; loesen(x); x[n.slice(6)] = Number(ev.target.value); vorschau(); }
      });
      ebenenStart();
      document.getElementById("m-schrift-standard").addEventListener("click", () => { e.schrift = null; formularFuellen(); });
      f.addEventListener("click", ev => {
        const sp = ev.target.closest("#m-sprache button");
        if (sp) { mspr = sp.dataset.mspr; formularFuellen(); return; }
        const k = ev.target.closest("#m-kosten button");
        if (k) { e.kosten = Number(k.dataset.wert); formularFuellen(); return; }
        const c = ev.target.closest("#m-bringt .chip, #m-wann .chip");
        if (c) {
          const gruppe = c.closest("#m-bringt") ? "bringt" : "wann", w = c.dataset.wert;
          e[gruppe] = e[gruppe].includes(w) ? e[gruppe].filter(x => x !== w) : e[gruppe].concat(w);
          c.classList.toggle("an"); return;
        }
        const s = ev.target.closest("[data-symbol]");
        if (s) {
          const t = f.elements.text, a = t.selectionStart, b = t.selectionEnd;
          t.value = t.value.slice(0, a) + s.dataset.symbol + t.value.slice(b);
          t.focus(); t.selectionStart = t.selectionEnd = a + s.dataset.symbol.length;
          e["text_" + mspr] = t.value; vorschau();
        }
      });
      document.getElementById("m-kosten-zahl").addEventListener("input", ev => {
        e.kosten = Math.max(0, Math.min(20, Number(ev.target.value) || 0));
        document.querySelectorAll("#m-kosten button").forEach(b => b.classList.toggle("an", Number(b.dataset.wert) === e.kosten));
        vorschau();
      });
      document.getElementById("m-vorlage").addEventListener("change", ev => {
        const k = (RS.kartenOriginal && RS.kartenOriginal(ev.target.value)) || RS.D.karten.find(x => x.id === ev.target.value);
        if (!k) { e.basis = null; formularFuellen(); return; }
        // Vorlage = zwei Ebenen (Hintergrund + Figur); eigene hochgeladene Bilder bleiben obenauf
        const eigeneBilder = (e.ebenen || []).filter(x => x.quelle === "bild");
        e = vorlageVon(k); e.ebenen = e.ebenen.concat(eigeneBilder);
        formularFuellen();
        RS.toast(RS.t("maker.vorlageHinweis"));
      });
      f.addEventListener("submit", speichern);
      document.getElementById("m-neu").addEventListener("click", () => { e = leer(); formularFuellen(); });
      document.getElementById("m-png").addEventListener("click", async () => {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        try {
          const v = RS.kartenAnsicht(RS.eigene.alsKarte(Object.assign({ id: "vorschau" }, e)), mspr);
          const c = RS.zeichnen.original(document.createElement("canvas"), v, await RS.ansichtBilder(v, true), 1);
          RS.zeichnen.alsDatei(c, (feld("name", mspr) || "karte").replace(/[^\wäöüß-]+/gi, "_") + ".png");
        } catch (err) { RS.toast(err.message); }
      });
      document.getElementById("eigene-raster").addEventListener("click", ev => {
        const k = ev.target.closest(".kachel"); if (!k) return;
        const x = RS.eigene.alle().find(y => y.id === k.dataset.id);
        if (x) { e = Object.assign(leer(), x); umdeuten(); formularFuellen(); window.scrollTo({ top: 0, behavior: "smooth" });
          RS.toast(RS.t("eigene.bearbeiten", x["name_" + RS.sprache] || x.name_de || x.name_en), { text: RS.t("eigene.loeschen"), tun: loeschen }); }
      });
      document.getElementById("eigene-export").addEventListener("click", dateiSpeichern);
      document.getElementById("eigene-import").addEventListener("change", ev => { if (ev.target.files[0]) dateiLaden(ev.target.files[0]); ev.target.value = ""; });
      RS.hoeren("eigene", eigeneZeichnen);
      RS.hoeren("sprache", () => { mspr = RS.sprache; auswahlenFuellen(); formularFuellen(); eigeneZeichnen(); });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(vorschau);
      formularFuellen(); eigeneZeichnen();
    }
  };
})(window.RS);
