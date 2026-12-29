/* Suchleiste in der Kopfzeile: findet Karten und Clans nach Name, Effekt, Überschrift, Fähigkeit und Motto (DE und EN).
   Karte antippen = Detailansicht, Clan antippen = zum Clan im Clans-Reiter. Tastatur: „/“ oder Strg+K fokussiert,
   Pfeile wählen, Enter öffnet, Esc schließt. */
(function (RS) {
  "use strict";
  const MAX_KARTEN = 8, MAX_CLANS = 6;   // source: result list stays within one screen height in the header dropdown (layout choice, RSU 29.12.2026)
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[{}]/g, " ");
  const kartenFelder = k => ({ name: [k.name && k.name.de, k.name && k.name.en], text: [k.text && k.text.de, k.text && k.text.en, k.ueberschrift, k.ueberschrift_de, RS.artName(k)] });
  const clanFelder = c => ({ name: [c.name_de, c.name_en], text: [c.faehigkeit_de, c.faehigkeit_en, c.faehigkeit_name, c.faehigkeit_name_de, c.motto, c.motto_de] });

  function treffer(felder, woerter) {
    const name = norm(felder.name.join(" ")), text = norm(felder.text.join(" "));
    if (!woerter.every(w => name.includes(w) || text.includes(w))) return 0;
    if (woerter.every(w => name.includes(w))) return name.startsWith(woerter[0]) ? 100 : 60;
    return 20;
  }
  /* kurzer Ausschnitt um den ersten Treffer im Effekttext, Treffer markiert */
  function ausschnitt(text, woerter) {
    const ZEICHEN = { M: "\uE001", SP: "\uE002", R: "\uE003" }, ICON = { "\uE001": "M", "\uE002": "SP", "\uE003": "R" };   // game symbols as one character each
    const t = String(text || "").replace(/\{(M|SP|R)\}/g, (m, x) => ZEICHEN[x]);
    const sym = s => s.replace(/[\uE001-\uE003]/g, c => RS.ICON[ICON[c]] || "");
    const n = norm(t), w = woerter.find(x => n.includes(x));
    if (!w) return sym(RS.esc(t.length > 90 ? t.slice(0, 88) + "…" : t));
    const i = n.indexOf(w), von = Math.max(0, i - 30), bis = Math.min(t.length, i + w.length + 55);
    return sym((von > 0 ? "…" : "") + RS.esc(t.slice(von, i)) + "<mark>" + RS.esc(t.slice(i, i + w.length)) + "</mark>" + RS.esc(t.slice(i + w.length, bis)) + (bis < t.length ? "…" : ""));
  }

  function aufbauen() {
    const kopf = document.querySelector(".kopf"), nav = kopf.querySelector(".reiter");
    const box = document.createElement("div"); box.className = "suche";
    box.innerHTML = '<svg class="suche-lupe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4.2-4.2"/></svg>' +
      '<input type="search" id="suche-feld" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="suche-liste">' +
      '<kbd class="suche-taste">/</kbd><div class="suche-liste" id="suche-liste" role="listbox" hidden></div>';
    kopf.insertBefore(box, nav);
    const feld = box.querySelector("input"), liste = box.querySelector(".suche-liste");
    let eintraege = [], aktiv = -1;
    const platzhalter = () => { feld.placeholder = RS.t("suche.ph"); feld.setAttribute("aria-label", RS.t("suche.ph")); };
    platzhalter(); RS.hoeren("sprache", () => { platzhalter(); if (!liste.hidden) zeigen(); });

    function schliessen() { liste.hidden = true; feld.setAttribute("aria-expanded", "false"); aktiv = -1; }
    function zeigen() {
      const woerter = norm(feld.value).split(/\s+/).filter(w => w.length >= 2 || /\d/.test(w));
      if (!woerter.length) return schliessen();
      const karten = RS.alleKarten().map(k => ({ k, p: treffer(kartenFelder(k), woerter) })).filter(x => x.p).sort((a, b) => b.p - a.p || RS.name(a.k).localeCompare(RS.name(b.k)));
      const clans = RS.alleClans().map(c => ({ c, p: treffer(clanFelder(c), woerter) })).filter(x => x.p).sort((a, b) => b.p - a.p || RS.clanName(a.c).localeCompare(RS.clanName(b.c)));
      eintraege = []; let html = "";
      if (karten.length) {
        html += '<div class="suche-gruppe">' + RS.esc(RS.t("suche.karten")) + " <small>" + karten.length + "</small></div>";
        karten.slice(0, MAX_KARTEN).forEach(({ k }) => {
          eintraege.push({ art: "karte", id: k.id });
          const bild = k.bild && (k.bild.klein || k.bild.sauber_klein);
          html += '<button type="button" class="suche-treffer" role="option" data-i="' + (eintraege.length - 1) + '">' +
            (bild ? '<img alt="" loading="lazy" src="' + RS.esc(bild) + '">' : '<span class="suche-platz"></span>') +
            "<span><b>" + RS.esc(RS.name(k)) + "</b><small>" + RS.esc(RS.artName(k)) + (k.kosten != null ? " · " + RS.esc(RS.t("gross.kosten")) + " " + k.kosten : "") + "</small>" +
            '<span class="suche-text">' + ausschnitt(RS.text(k), woerter) + "</span></span></button>";
        });
      }
      if (clans.length) {
        html += '<div class="suche-gruppe">' + RS.esc(RS.t("suche.clans")) + " <small>" + clans.length + "</small></div>";
        clans.slice(0, MAX_CLANS).forEach(({ c }) => {
          eintraege.push({ art: "clan", id: c.id });
          html += '<button type="button" class="suche-treffer clan" role="option" style="--clan:' + RS.esc(c.farbe || "#888") + '" data-i="' + (eintraege.length - 1) + '">' +
            '<img alt="" src="' + RS.esc(RS.clanBild(c)) + '"><span><b>' + RS.esc(RS.clanName(c)) + "</b><small>" + RS.esc(RS.t("suche.clan")) + "</small>" +
            '<span class="suche-text">' + ausschnitt(RS.clanFaehigkeit(c), woerter) + "</span></span></button>";
        });
      }
      if (!eintraege.length) html = '<p class="suche-leer">' + RS.esc(RS.t("suche.leer")) + "</p>";
      liste.innerHTML = html; liste.hidden = false; feld.setAttribute("aria-expanded", "true"); aktiv = -1;
    }
    function markieren(i) {
      const knoepfe = liste.querySelectorAll(".suche-treffer"); if (!knoepfe.length) return;
      aktiv = (i + knoepfe.length) % knoepfe.length;
      knoepfe.forEach((b, j) => b.classList.toggle("aktiv", j === aktiv)); knoepfe[aktiv].scrollIntoView({ block: "nearest" });
    }
    function oeffnen(i) {
      const e = eintraege[i]; if (!e) return;
      schliessen(); feld.blur();
      if (e.art === "karte") return RS.grossAnsicht(e.id);
      RS.speicher.schreiben("clans.filter", "alle");
      const hin = () => requestAnimationFrame(() => {               // after the clans view has been shown
        const chip = document.querySelector('[data-clans-filter="alle"]'); if (chip && !chip.classList.contains("an")) chip.click();
        const ziel = document.querySelector('.clan-kachel[data-clan="' + CSS.escape(e.id) + '"]');
        if (ziel) { ziel.scrollIntoView({ behavior: "smooth", block: "center" }); ziel.classList.remove("blitz"); void ziel.offsetWidth; ziel.classList.add("blitz"); }
      });
      if (location.hash === "#clans") hin(); else { window.addEventListener("hashchange", hin, { once: true }); location.hash = "clans"; }
    }
    feld.addEventListener("input", zeigen);
    feld.addEventListener("focus", () => { if (feld.value.trim()) zeigen(); });
    feld.addEventListener("keydown", ev => {
      if (ev.key === "ArrowDown") { ev.preventDefault(); markieren(aktiv + 1); }
      else if (ev.key === "ArrowUp") { ev.preventDefault(); markieren(aktiv - 1); }
      else if (ev.key === "Enter") { ev.preventDefault(); oeffnen(aktiv < 0 ? 0 : aktiv); }
      else if (ev.key === "Escape") { schliessen(); feld.blur(); }
    });
    liste.addEventListener("mousedown", ev => ev.preventDefault());   // keep focus while clicking a result
    liste.addEventListener("click", ev => { const b = ev.target.closest(".suche-treffer"); if (b) oeffnen(Number(b.dataset.i)); });
    document.addEventListener("click", ev => { if (!box.contains(ev.target)) schliessen(); });
    document.addEventListener("keydown", ev => {
      const imFeld = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "") || (document.activeElement || {}).isContentEditable;
      if ((ev.key === "/" && !imFeld) || ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k")) { ev.preventDefault(); feld.focus(); feld.select(); }
    });
  }
  aufbauen();
})(window.RS);
