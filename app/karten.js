/* Kartenübersicht: Raster mit Filtern, Sortierung und Großansicht – in der gewählten Sprache. */
(function (RS) {
  "use strict";
  const ART_FOLGE = ["monster", "gluecksgott", "kami", "tugend", "verbesserung", "kriegs-upgrade", "winter-upgrade", "eigen"];
  const SET_FOLGE = ["grund", "torbogen", "reiter", "teekanne", "dynasty", "mountain", null];
  let filter;

  RS.sortieren = function (liste, art) {
    // Gleichstand immer sprachunabhängig (englischer Name), damit die Reihenfolge beim Sprachwechsel bleibt;
    // nur „nach Name“ sortiert nach dem Namen in der gewählten Sprache (Daniel 11.10.2026)
    const name = k => (art === "name" ? RS.name(k) : k.name.en).toLowerCase();
    const artNr = k => ART_FOLGE.indexOf(k.eigen ? "eigen" : k.art);
    const setNr = k => Math.min(...k.vorkommen.map(v => SET_FOLGE.indexOf(v.set)));
    const reg = {
      art: (a, b) => artNr(a) - artNr(b) || (a.kosten ?? 9) - (b.kosten ?? 9) || name(a).localeCompare(name(b), RS.sprache),
      kosten: (a, b) => (a.kosten ?? 9) - (b.kosten ?? 9) || name(a).localeCompare(name(b), RS.sprache),
      name: (a, b) => name(a).localeCompare(name(b), RS.sprache),
      set: (a, b) => setNr(a) - setNr(b) || artNr(a) - artNr(b) || name(a).localeCompare(name(b), RS.sprache)
    };
    return liste.slice().sort(reg[art] || reg.art);
  };

  function kachel(k) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "kachel"; b.dataset.id = k.id;
    b.title = RS.name(k) + " – " + RS.artName(k);
    b.appendChild(RS.bildElement(k, true));
    const sets = new Set(k.vorkommen.map(v => v.set).filter(Boolean)).size;
    const boxen = new Set(k.vorkommen.map(v => v.box)).size;
    if (sets > 1 || boxen > 1) {
      const m = document.createElement("span"); m.className = "mehrfach";
      m.textContent = sets > 1 ? RS.t("badge.sets", sets) : RS.t("badge.boxen", boxen); b.appendChild(m);
    }
    if (k.korrektur) { const m = document.createElement("span"); m.className = "bearbeitet-zeichen"; m.textContent = "✎ " + RS.t("badge.bearbeitet"); m.title = RS.t("korrektur.bearbeitetAm", RS.korrekturZeit(k)); b.appendChild(m); }
    const u = document.createElement("div"); u.className = "unter";
    u.innerHTML = "<b>" + RS.esc(RS.name(k)) + "</b><span>" + (k.kosten == null ? "" : k.kosten + " " + RS.ICON.M) + "</span>";
    b.appendChild(u);
    const n = k.vorkommen.reduce((s, v) => s + (v.anzahl || 0), 0);
    b.setAttribute("aria-label", RS.name(k) + ", " + RS.artName(k) + (k.kosten != null ? ", " + RS.t("gross.kosten") + " " + k.kosten : "") + ", " + RS.t("aria.stueck", n));
    return b;
  }

  function zeichnen() {
    const raster = document.getElementById("karten-raster");
    const alle = RS.alleKarten();
    const liste = RS.sortieren(alle.filter(filter.passt), document.getElementById("karten-sortierung").value);
    raster.textContent = "";
    if (!liste.length) {
      raster.innerHTML = '<p class="leer">' + RS.esc(RS.t("karten.leer")) + "</p>";
    } else {
      const f = document.createDocumentFragment();
      liste.forEach(k => f.appendChild(kachel(k)));
      raster.appendChild(f);
    }
    const stueck = liste.reduce((s, k) => s + k.vorkommen.filter(filter.vorkommenPasst).reduce((t, v) => t + (v.anzahl || 0), 0), 0);
    document.getElementById("karten-zahl").innerHTML = RS.esc(RS.t("karten.zahl", liste.length)) + " <small>" + RS.esc(RS.t("karten.stueck", stueck, alle.length)) + "</small>";
  }

  /* Detailansicht einer Karte (Bild + Text + Angaben): ein Baustein für den Karten-Reiter, das Spiel und das große Fenster */
  RS.kartenDetail = function (k, inhalt) {
    inhalt.textContent = "";
    const links = document.createElement("div");
    links.appendChild(RS.bildElement(k, false));
    const rechts = document.createElement("div");
    const vorkommen = k.vorkommen.map(v =>
      RS.esc(RS.boxName(v.box)) + (v.set ? " · " + RS.esc(RS.setName(v.set)) : "") +
      (v.jahreszeit ? " · " + RS.esc(RS.jahreszeitName(v)) : "") + (v.anzahl > 1 ? " · ×" + v.anzahl : "")).join("<br>");
    const chips = (liste, art) => liste.length ? liste.map(t => '<span class="chip">' + RS.esc(RS.L(art, t)) + "</span>").join(" ") : "–";
    const ue = RS.ueberschrift(k);
    rechts.innerHTML =
      "<h3>" + RS.esc(RS.name(k)) + "</h3>" +
      '<div class="art-zeile">' + RS.esc(RS.artName(k)) + (k.kosten != null ? " · " + RS.esc(RS.t("gross.kosten")) + " " + k.kosten + " " + RS.ICON.M : "") +
      (k.nur_fuer === "dynastie-clans" ? " · " + RS.esc(RS.L("einschraenkung", "dynastie")) : "") + "</div>" +
      '<p class="kartentext">' + (ue ? '<span class="ue">' + RS.esc(ue) + "</span>" : "") + RS.textHtml(RS.text(k)) + "</p>" +
      "<dl><dt>" + RS.esc(RS.t("gross.bringt")) + "</dt><dd>" + chips(k.tags.bringt, "bringt") + "</dd>" +
      "<dt>" + RS.esc(RS.t("gross.wann")) + "</dt><dd>" + chips(k.tags.wann, "wann") + "</dd>" +
      "<dt>" + RS.esc(RS.t("gross.vorkommen")) + "</dt><dd>" + vorkommen + "</dd>" +
      (k.korrektur ? "<dt>" + RS.esc(RS.t("badge.bearbeitet")) + "</dt><dd>✎ " + RS.esc(RS.korrekturZeit(k)) + " · <small>" + RS.esc(RS.t("korrektur.rechtsklick")) + "</small></dd>" : "") +
      (k.quelle ? "<dt>" + RS.esc(RS.t("gross.quelle")) + "</dt><dd><small>" + RS.esc(RS.quelle(k)) +
        (RS.sprache === "de" && k.uebersetzung ? "<br>" + RS.esc(RS.t("gross.uebersetzung")) : "") + "</small></dd>" : "") + "</dl>";
    inhalt.append(links, rechts);
  };
  /* Steht in der sichtbaren Ansicht eine Detail-Spalte neben dem Inhalt, kommt die Karte dorthin; sonst ins große Fenster */
  RS.grossAnsicht = function (id) {
    const k = RS.karte(id);
    if (!k) return;
    const spalte = [...document.querySelectorAll(".ansicht:not([hidden]) [data-karten-detail]")].find(e => e.closest("[data-detail-breit]") ? window.innerWidth >= Number(e.closest("[data-detail-breit]").dataset.detailBreit) : true);
    if (spalte) {
      spalte.hidden = false; spalte.dataset.karte = id;
      RS.kartenDetail(k, spalte.querySelector(".detail-inhalt"));
      const r = spalte.getBoundingClientRect(); if (r.top < 0 || r.top > window.innerHeight - 80) spalte.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    const d = document.getElementById("karte-gross");
    RS.kartenDetail(k, document.getElementById("gross-inhalt"));
    if (!d.open) d.showModal();
  };
  document.addEventListener("click", ev => { const x = ev.target.closest("[data-detail-zu]"); if (x) { const s = x.closest("[data-karten-detail]"); s.hidden = true; delete s.dataset.karte; } });
  const detailNeu = () => document.querySelectorAll("[data-karten-detail]:not([hidden])").forEach(s => { const k = RS.karte(s.dataset.karte); if (k) RS.kartenDetail(k, s.querySelector(".detail-inhalt")); });
  if (RS.hoeren) { RS.hoeren("sprache", detailNeu); RS.hoeren("eigene", detailNeu); }   // „eigene“: auch wenn jemand anderes die Karte gerade ändert

  RS.ansichtKarten = {
    start() {
      filter = RS.Filter(document.getElementById("filter-karten"), zeichnen, { name: "karten" });
      document.getElementById("karten-sortierung").value = RS.speicher.lesen("sortierung", "art");
      document.getElementById("karten-sortierung").addEventListener("change", ev => {
        RS.speicher.schreiben("sortierung", ev.target.value); zeichnen();
      });
      document.getElementById("karten-raster").addEventListener("click", ev => {
        const k = ev.target.closest(".kachel"); if (k) RS.grossAnsicht(k.dataset.id);
      });
      document.getElementById("filter-oeffnen").addEventListener("click", () => document.getElementById("filter-karten").classList.toggle("offen"));
      RS.hoeren("eigene", zeichnen);
      RS.hoeren("sprache", zeichnen);
      zeichnen();
    }
  };
})(window.RS);
