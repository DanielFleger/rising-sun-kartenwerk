/* Filter-Baustein für Kartenliste, Tierlist und Set-Maker.
   Regel: innerhalb einer Gruppe ODER (Münzen oder Siegpunkte), zwischen Gruppen UND.
   Ehrliche Zahlen (Daniel 11.10.2026): Die Zahl an einem Chip = Karten, die alle ANDEREN gesetzten
   Filter erfüllen und diesen Wert haben – also genau das, was ein Klick zeigen würde. 0 = ausgegraut. */
(function (RS) {
  "use strict";
  const GRUPPEN = ["kosten", "art", "bringt", "wann", "set", "box", "jahreszeit"];

  function leer() {
    const z = { suche: "" };
    GRUPPEN.forEach(g => (z[g] = []));
    return z;
  }

  function werte(karte, gruppe) {
    switch (gruppe) {
      case "kosten": return karte.kosten == null ? [] : [String(karte.kosten)];
      case "art": return [karte.art];
      case "bringt": return karte.tags.bringt;
      case "wann": return karte.tags.wann;
      case "set": return karte.vorkommen.map(v => v.set || "ohne");
      case "box": return karte.vorkommen.map(v => v.box);
      case "jahreszeit": return karte.vorkommen.map(v => v.jahreszeit).filter(Boolean);
    }
    return [];
  }
  function beschriftung(gruppe, wert) {
    if (gruppe === "kosten") return wert;
    if (gruppe === "set") return RS.setName(wert === "ohne" ? null : wert);
    if (gruppe === "box") return RS.boxName(wert);
    return RS.L(gruppe, wert);
  }
  function punktFarbe(gruppe, wert) {
    if (gruppe === "art") return RS.FARBE_ART[wert];
    if (gruppe === "jahreszeit") return RS.FARBE_JAHRESZEIT[wert];
    return null;
  }

  RS.Filter = function (behaelter, beiAenderung, optionen) {
    const name = "filter." + optionen.name;
    let z = Object.assign(leer(), RS.speicher.lesen(name, {}));
    GRUPPEN.forEach(g => { if (!Array.isArray(z[g])) z[g] = []; });
    delete z.clan;                                   // früherer Clan-Filter: entfällt (Clans haben eigenen Reiter)
    const grundmenge = optionen.grundmenge || (() => RS.alleKarten());

    function suchePasst(karte) {
      if (!z.suche) return true;
      const heu = [karte.name.en, karte.name.de, karte.text.en, karte.text.de, RS.L("art", karte.art),
        ...karte.tags.bringt.map(b => RS.L("bringt", b)), ...karte.tags.wann.map(w => RS.L("wann", w))].join(" ").toLowerCase();
      return z.suche.toLowerCase().split(/\s+/).filter(Boolean).every(w => heu.includes(w));
    }
    function passtOhne(karte, ausser) {
      if (!suchePasst(karte)) return false;
      for (const g of GRUPPEN) {
        if (g === ausser || !z[g].length) continue;
        if (!werte(karte, g).some(w => z[g].includes(w))) return false;
      }
      return true;
    }
    const passt = karte => passtOhne(karte, null);

    /* Zählt ein einzelnes Vorkommen mit? (für Stückzahlen: nur die gewählten Boxen/Sets/Jahreszeiten) */
    function vorkommenPasst(v) {
      if (z.box.length && !z.box.includes(v.box)) return false;
      if (z.set.length && !z.set.includes(v.set || "ohne")) return false;
      if (z.jahreszeit.length && !z.jahreszeit.includes(v.jahreszeit)) return false;
      return true;
    }

    function zeichnen() {
      const karten = grundmenge();
      const alleWerte = g => {
        const s = new Set(); karten.forEach(k => werte(k, g).forEach(w => s.add(w)));
        z[g].forEach(w => s.add(w));                 // gesetzte Werte bleiben sichtbar, auch wenn 0
        let liste = [...s];
        if (g === "kosten") liste.sort((a, b) => a - b);
        else if (g === "jahreszeit") liste = ["fruehling", "sommer", "herbst", "eigen"].filter(w => s.has(w));
        else if (g === "set") liste = RS.D.sets.map(x => x.id).concat("ohne").filter(w => s.has(w));
        else if (g === "box") liste = RS.D.boxen.map(x => x.id).concat("eigen").filter(w => s.has(w));
        else liste.sort((a, b) => beschriftung(g, a).localeCompare(beschriftung(g, b), RS.sprache));
        return liste;
      };
      const offen = optionen.offen || ["kosten", "art", "bringt", "set"];
      const treffer = karten.filter(passt).length;

      let html = '<input class="filter-suche" type="search" placeholder="' + RS.esc(RS.t("filter.suche")) + '" value="' + RS.esc(z.suche) + '" aria-label="' + RS.esc(RS.t("filter.suche")) + '">';
      html += '<div class="vorlagen">' +
        '<button type="button" class="chip" data-vorlage="grund">' + RS.esc(RS.t("vorlage.grund")) + "</button>" +
        '<button type="button" class="chip" data-vorlage="dynasty">' + RS.esc(RS.t("vorlage.dynasty")) + "</button>" +
        '<button type="button" class="chip" data-vorlage="alles">' + RS.esc(RS.t("vorlage.alles")) + "</button></div>";

      const aktiv = [];
      if (z.suche) aktiv.push({ g: "suche", w: z.suche, text: RS.zitat(z.suche) });
      GRUPPEN.forEach(g => z[g].forEach(w => aktiv.push({ g, w, text: RS.t("gruppe." + g) + ": " + beschriftung(g, w) })));
      if (aktiv.length) {
        html += '<div class="aktiv-leiste"><span>' + RS.esc(RS.t("filter.aktiv")) + "</span>" + aktiv.map(a =>
          '<button type="button" class="chip an klein" data-weg-gruppe="' + a.g + '" data-weg-wert="' + RS.esc(a.w) + '" title="' + RS.esc(RS.t("filter.entfernen")) + '">' +
          RS.esc(a.text) + " ✕</button>").join("") + "</div>";
      }

      html += '<div class="filter-flach">';
      GRUPPEN.forEach(g => {
        const auf = offen.includes(g) || z[g].length > 0;
        html += '<details class="filter-gruppe"' + (auf ? " open" : "") + "><summary>" + RS.esc(RS.t("gruppe." + g)) +
          (z[g].length ? ' <span class="zahl-marke">' + z[g].length + "</span>" : "") + '</summary><div class="chips">';
        alleWerte(g).forEach(w => {
          const n = karten.filter(k => passtOhne(k, g) && werte(k, g).includes(w)).length;
          const an = z[g].includes(w);
          const farbe = punktFarbe(g, w);
          html += '<button type="button" class="chip' + (an ? " an" : "") + (!n && !an ? " null" : "") + '" data-gruppe="' + g + '" data-wert="' + RS.esc(w) + '"' +
            (!n && !an ? ' aria-disabled="true"' : "") + ">" +
            (farbe ? '<span class="punkt" style="background:' + farbe + '"></span>' : "") + (g === "kosten" ? RS.ICON.M : "") +
            RS.esc(beschriftung(g, w)) + ' <span class="anzahl">' + n + "</span></button>";
        });
        html += "</div></details>";
      });
      html += "</div>";
      html += '<p class="filter-erklaerung">' + RS.esc(RS.t("filter.erklaerung")) + "</p>";
      html += '<div class="filter-fuss"><span class="' + (treffer ? "" : "warnung") + '">' + RS.esc(RS.t("filter.ergebnis", treffer, karten.length)) +
        '</span><button type="button" class="link" data-leeren>' + RS.esc(RS.t("filter.leeren")) + "</button></div>";
      behaelter.innerHTML = html;
    }

    function geaendert() {
      RS.speicher.schreiben(name, z);
      const suche = behaelter.querySelector(".filter-suche");
      const fokus = document.activeElement === suche, pos = suche ? suche.selectionStart : 0;
      zeichnen();
      if (fokus) { const s = behaelter.querySelector(".filter-suche"); s.focus(); s.setSelectionRange(pos, pos); }
      beiAenderung();
    }

    behaelter.addEventListener("click", ev => {
      const chip = ev.target.closest("[data-gruppe]");
      if (chip) {
        const g = chip.dataset.gruppe, w = chip.dataset.wert;
        if (chip.classList.contains("null")) return;   // ehrlich: führt zu 0 Treffern
        z[g] = z[g].includes(w) ? z[g].filter(x => x !== w) : z[g].concat(w);
        return geaendert();
      }
      const weg = ev.target.closest("[data-weg-gruppe]");
      if (weg) {
        const g = weg.dataset.wegGruppe;
        if (g === "suche") z.suche = ""; else z[g] = z[g].filter(x => x !== weg.dataset.wegWert);
        return geaendert();
      }
      const v = ev.target.closest("[data-vorlage]");
      if (v) {
        z.box = v.dataset.vorlage === "grund" ? ["grundspiel-1"] : v.dataset.vorlage === "dynasty" ? ["grundspiel-1", "dynasty-invasion"] : [];
        return geaendert();
      }
      if (ev.target.closest("[data-leeren]")) { z = leer(); geaendert(); }
    });
    let tippZeit;
    behaelter.addEventListener("input", ev => {
      if (ev.target.classList.contains("filter-suche")) {
        z.suche = ev.target.value;
        clearTimeout(tippZeit); tippZeit = setTimeout(geaendert, 160);
      }
    });
    RS.hoeren("eigene", zeichnen);
    RS.hoeren("sprache", zeichnen);
    zeichnen();
    return { passt, vorkommenPasst, neu: zeichnen, zustand: () => z };
  };
})(window.RS);
