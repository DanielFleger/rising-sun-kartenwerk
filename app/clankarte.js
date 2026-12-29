/* Clan-Karten aus Ebenen (Daniel 18.10.2026, Plan recherche/2026-10-18_clan-maker-plan.md): Rahmen in Clanfarbe, Grund
   (creme mit riesigem, hauchdünnem Wappen wie im Druck), Wappen, Titel und Motto
   in DE oder EN, Rang-Ecke. Ebenen der Originale: werkzeuge/clan_ebenen.py. Wappen der Gruppen-Clans: daten/wappen.js. */
(function (RS) {
  "use strict";
  const ORIGINAL = ["koi", "sonne", "lotus", "schildkroete", "libelle", "fuchs", "bonsai", "mond"];
  const VON_ORIGINAL = { "gruppe-libelle-neu": "libelle", "gruppe-bonsai-neu": "bonsai" };   // Gruppen-Fassung = Original-Wappen
  const TON = "#ede6c6";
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
  /* Hintergrund nach der Regel der acht Originale (gemessen 29.12.2026 an bilder/clan-ebenen/*-grund.jpg: das nachgebaute Muster
     deckt sich dort zu 94–99 %): cremefarbener Grund, darauf dasselbe Wappen noch einmal riesig und hauchdünn in Clanfarbe.
     Je Original [Breite in % der Karte, Deckkraft]; für alle anderen der mittlere Wert: Breite 226 % (gezeichnete Wappen füllen
     188 von 200 Einheiten, daher 240), Deckkraft so, dass Muster und Grund gleich weit auseinanderliegen wie im Druck (Farbabstand 21). */
  const CREME = "#ede6c6";
  const MUSTER = { bonsai: [235, .17], fuchs: [220, .11], koi: [202, .08], libelle: [232, .08], lotus: [314, .09], mond: [201, .09], schildkroete: [235, .09], sonne: [207, .13] };
  function hintergrund(c, orig, wappen) {
    if (!wappen) return "";
    let m = !c.wappen && !(c.eigen && c.bild) && MUSTER[orig || VON_ORIGINAL[c.id]];
    if (!m) {
      const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), f = rgb(/^#[0-9a-f]{6}$/i.test(c.farbe || "") ? c.farbe : "#8a8076"), g = rgb(CREME);
      m = [/^data:image\/svg/.test(wappen) ? 240 : 226, Math.min(.2, 21 / Math.max(1, Math.hypot(f[0] - g[0], f[1] - g[1], f[2] - g[2])))];
    }
    return '<img class="rc-muster" alt="" src="' + RS.esc(wappen) + '" style="width:' + m[0] + "%;opacity:" + m[1].toFixed(3) + '">';
  }
  const titelName = c => (RS.clanName(c) || "").replace(/\s*\(.*\)\s*/, "").trim();
  RS.clanTitel = c => { const n = titelName(c).toUpperCase(); return RS.sprache === "de" ? n + "-CLAN" : n + " CLAN"; };

  /* Die Karte als Element. c: Clan; Hintergrund: hochgeladenes Bild oder Muster aus dem Wappen */
  RS.clanKarte = function (c, sprache) {
    if (sprache && sprache !== RS.sprache) { const vorher = RS.sprache; RS.sprache = sprache; try { return RS.clanKarte(c); } finally { RS.sprache = vorher; } }
    const d = document.createElement("div");
    d.className = "rs-clan"; d.setAttribute("role", "img"); d.setAttribute("aria-label", RS.clanTitel(c) + (RS.clanMotto(c) ? ". " + RS.clanMotto(c) : ""));
    d.style.setProperty("--clan", c.farbe || "#8a8076");
    const orig = ORIGINAL.includes(c.id) ? c.id : ORIGINAL.includes(c.vorlage) ? c.vorlage : null, wappen = RS.clanWappen(c);
    const grund = c.grund ? '<img class="rc-grund" alt="" src="' + RS.esc(c.grund) + '">'
      : hintergrund(c, orig, wappen);
    const rang = c.start && c.start.rang ? String(c.start.rang) : "";
    d.innerHTML = '<div class="rc-innen">' + grund +
      '<div class="rc-titel"><span style="font-size:' + Math.min(9.4, 78 / Math.max(1, RS.clanTitel(c).length)).toFixed(2) + 'cqw">' + RS.esc(RS.clanTitel(c)) + "</span></div>" +
      (wappen ? '<img class="rc-wappen" alt="" src="' + RS.esc(wappen) + '">' : '<div class="rc-wappen rc-buchstabe">' + RS.esc(titelName(c).charAt(0)) + "</div>") +
      (RS.clanMotto(c) ? '<div class="rc-motto">' + RS.esc(RS.clanMotto(c)) + "</div>" : "") + "</div>" +
      (rang ? '<div class="rc-rang">' + RS.esc(rang) + "</div>" : "");
    return d;
  };
})(window.RS);
