/* Clan-Karten aus Ebenen (Daniel 18.10.2026, Plan recherche/2026-10-18_clan-maker-plan.md): Rahmen in Clanfarbe, Grund
   (Original: bilder/clan-ebenen/<id>-grund.jpg, sonst Grundton + blasses Wasserzeichen aus dem Wappen), Wappen, Titel und Motto
   in DE oder EN, Rang-Ecke. Ebenen der Originale: werkzeuge/clan_ebenen.py. Wappen der Gruppen-Clans: daten/wappen.js. */
(function (RS) {
  "use strict";
  const ORIGINAL = ["koi", "sonne", "lotus", "schildkroete", "libelle", "fuchs", "bonsai", "mond"];
  const VON_ORIGINAL = { "gruppe-libelle-neu": "libelle", "gruppe-bonsai-neu": "bonsai" };   // Gruppen-Fassung = Original-Wappen
  const TON = "#ece2c6";
  const svgAdresse = s => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);

  /* Wappen-Bild eines Clans: hochgeladenes (eigene), Original-Ebene, gezeichnetes Gruppen-Wappen – oder null */
  RS.clanWappen = function (c) {
    if (!c) return null;
    if (c.wappen) return c.wappen;
    if (c.eigen && c.bild) return c.bild;                     // eigener Clan: hochgeladenes Bild ist das Wappen
    const orig = ORIGINAL.includes(c.id) ? c.id : VON_ORIGINAL[c.id] || (c.vorlage && ORIGINAL.includes(c.vorlage) ? c.vorlage : null);
    if (orig) return "bilder/clan-ebenen/" + orig + "-wappen.png";
    const w = window.RS_WAPPEN && window.RS_WAPPEN[c.id];
    return w ? svgAdresse(w(c.farbe || "#8a8076", TON)) : null;
  };
  /* Wasserzeichen wie bei den Originalen: großes Wappen in hellem Creme auf dem getönten Grund */
  function wasserzeichen(c, wappen) {
    const w = window.RS_WAPPEN && window.RS_WAPPEN[c.id];
    return w ? svgAdresse(w("#fbf4df", "#fbf4df")) : wappen;
  }
  const titelName = c => (RS.clanName(c) || "").replace(/\s*\(.*\)\s*/, "").trim();
  RS.clanTitel = c => { const n = titelName(c).toUpperCase(); return RS.sprache === "de" ? n + "-CLAN" : n + " CLAN"; };

  /* Die Karte als Element. c: Clan; Grund der Originale nur bei Originalen (eigene/Gruppe: Grundton + Wasserzeichen) */
  RS.clanKarte = function (c, sprache) {
    if (sprache && sprache !== RS.sprache) { const vorher = RS.sprache; RS.sprache = sprache; try { return RS.clanKarte(c); } finally { RS.sprache = vorher; } }
    const d = document.createElement("div");
    d.className = "rs-clan"; d.setAttribute("role", "img"); d.setAttribute("aria-label", RS.clanTitel(c) + (RS.clanMotto(c) ? ". " + RS.clanMotto(c) : ""));
    d.style.setProperty("--clan", c.farbe || "#8a8076");
    const orig = ORIGINAL.includes(c.id) ? c.id : ORIGINAL.includes(c.vorlage) ? c.vorlage : null, wappen = RS.clanWappen(c);
    const grund = c.grund ? '<img class="rc-grund" alt="" src="' + RS.esc(c.grund) + '">'
      : orig ? '<img class="rc-grund" alt="" src="bilder/clan-ebenen/' + orig + '-grund.jpg">'
      : '<div class="rc-ton"></div>' + (wasserzeichen(c, wappen) ? '<img class="rc-wasser" alt="" src="' + RS.esc(wasserzeichen(c, wappen)) + '">' : "");
    const rang = c.start && c.start.rang ? String(c.start.rang) : "";
    d.innerHTML = '<div class="rc-innen">' + grund +
      '<div class="rc-titel"><span style="font-size:' + Math.min(9.4, 78 / Math.max(1, RS.clanTitel(c).length)).toFixed(2) + 'cqw">' + RS.esc(RS.clanTitel(c)) + "</span></div>" +
      (wappen ? '<img class="rc-wappen" alt="" src="' + RS.esc(wappen) + '">' : '<div class="rc-wappen rc-buchstabe">' + RS.esc(titelName(c).charAt(0)) + "</div>") +
      (RS.clanMotto(c) ? '<div class="rc-motto">' + RS.esc(RS.clanMotto(c)) + "</div>" : "") + "</div>" +
      (rang ? '<div class="rc-rang">' + RS.esc(rang) + "</div>" : "");
    return d;
  };
})(window.RS);
