/* Tierlist in drei Modi:
   karten – alle Karten bewerten; clans – die Clans bewerten;
   clan   – Karten für EINEN Clan bewerten (Synergie bis Anti-Synergie, Daniel 11.10.2026).
   Ziehen per Zeiger (Maus und Finger), Antippen als Ersatz, Teilen per Code, Export als Bild. */
(function (RS) {
  "use strict";
  const STANDARD = [["S", "#e05a4f"], ["A", "#ef8f4a"], ["B", "#f2c14e"], ["C", "#9cc66b"], ["D", "#6aa5d9"]];
  const SYNERGIE = {
    de: ["Top-Synergie", "Gut", "Neutral", "Schwach", "Anti-Synergie"],
    en: ["Top synergy", "Good", "Neutral", "Weak", "Anti-synergy"],
    farben: ["#3f9e57", "#9cc66b", "#d6c58a", "#ef8f4a", "#d84a3f"]
  };
  let modus = RS.speicher.lesen("tier.modus", "karten");
  let clanId = RS.speicher.lesen("tier.clan", "koi");
  let z, filter, gewaehlt = null;

  const speicherName = (m, c) => "tier." + (m === "clan" ? "clan." + c : m);
  function neueStufen(m) {
    const stempel = Date.now().toString(36);
    if (m === "clan") return SYNERGIE.farben.map((f, i) => ({ id: "s" + i + stempel, name: SYNERGIE[RS.sprache][i], farbe: f, ids: [] }));
    return STANDARD.map(([n, f], i) => ({ id: "s" + i + stempel, name: n, farbe: f, ids: [] }));
  }
  function laden() { z = RS.speicher.lesen(speicherName(modus, clanId), null) || { titel: "", stufen: neueStufen(modus) }; }
  function sichern(ohneLive) {
    RS.speicher.schreiben(speicherName(modus, clanId), z); RS.melden("tierlist");
    if (!ohneLive && RS.live && RS.live.aktiv()) RS.live.geaendert();   // Live-Raum: Stand an alle
  }

  /* ---------- Live-Tierliste (app/live.js) ---------- */
  let ausstehend = null;                 // Stand aus dem Raum, der während Ziehen/Umbenennen ankam
  function liveZustand() {
    const benutzt = new Set(z.stufen.flatMap(s => s.ids));
    return { modus, clan: clanId, titel: z.titel || "", stufen: z.stufen.map(s => ({ id: s.id, n: s.name, f: s.farbe, i: s.ids })),
      eigene: RS.eigene.alle().filter(e => benutzt.has(e.id)).map(RS.eigeneFuerCode),
      eigeneClans: RS.eigeneClans.alle().filter(c => benutzt.has(c.id) || c.id === clanId) };
  }
  // beim Ziehen oder Tippen eines Stufennamens nicht neu zeichnen, sondern danach zusammenführen
  const beschaeftigt = () => !!zug || !!(document.activeElement && document.activeElement.classList.contains("stufe-name"));
  function liveUebernehmen(daten, ohneZeichnen) {
    if (!daten || !Array.isArray(daten.stufen)) return;
    if (!ohneZeichnen && beschaeftigt()) { ausstehend = daten; return; }
    ausstehend = null;
    RS.eigeneUebernehmen(daten.eigene, true);
    RS.eigeneClans.uebernehmen(daten.eigeneClans);
    const neuModus = ["karten", "clans", "clan"].includes(daten.modus) ? daten.modus : modus;
    if (neuModus !== modus || (neuModus === "clan" && RS.clan(daten.clan) && daten.clan !== clanId)) {
      modus = neuModus; if (modus === "clan" && RS.clan(daten.clan)) clanId = daten.clan;
      RS.speicher.schreiben("tier.modus", modus); RS.speicher.schreiben("tier.clan", clanId);
      if (filter) filter.neu();
    }
    const bekannt = new Set(elemente().map(e => e.id));
    z = { titel: String(daten.titel || ""), stufen: daten.stufen.map((s, i) => ({ id: String(s.id || "s" + i),
      name: String(s.n || "?").slice(0, 24), farbe: /^#[0-9a-f]{6}$/i.test(s.f) ? s.f : "#cccccc",
      ids: (s.i || []).filter(id => bekannt.has(id)) })) };
    sichern(true);
    if (!ohneZeichnen) zeichnen();
  }
  function ausstehendZuerst() { if (ausstehend) { const d = ausstehend; ausstehend = null; liveUebernehmen(d, true); return true; } return false; }
  function liveNachholen() { if (ausstehend && !beschaeftigt()) liveUebernehmen(ausstehend); }

  /* Darf dieser Clan die Karte kaufen? Dynastie-Clans: keine normalen Monster; alle anderen: keine Glücksgötter (BGG). */
  /* Gewählter Clan (Daniel 18.10.2026): rechts über dem Pool Karte, Fähigkeit und Startwerte zeigen */
  function detailZeigen() {
    const feld = document.getElementById("tier-detail"); if (!feld) return;
    const c = modus === "clans" && gewaehlt ? RS.clan(gewaehlt) : null;
    feld.hidden = modus !== "clans"; feld.textContent = "";
    if (!c) { if (modus === "clans") feld.innerHTML = '<p class="leise">' + RS.esc(RS.t("tier.clanWaehlen")) + "</p>"; return; }
    feld.appendChild(RS.clanKarte(c));
    const prov = c.start && c.start.heimat ? ((RS.D.brett || {}).provinzen || []).reduce((n, p) => p.id === c.start.heimat ? p.name : n, c.start.heimat) : null;
    const text = document.createElement("div");
    text.innerHTML = "<h3>" + RS.esc(RS.clanName(c)) + "</h3>" +
      (prov ? '<p class="leise klein">' + RS.esc(RS.t("tisch.startWerte", prov, c.start.einkommen, c.start.rang)) + "</p>" : "") +
      "<p><b>" + RS.esc(RS.t("clans.faehigkeit")) + "</b> " + RS.esc(RS.clanFaehigkeit(c)) + "</p>" +
      '<p class="leise klein">' + RS.esc(c.eigen ? RS.t("clans.eigenerClan") : RS.boxName(c.box)) + "</p>";
    feld.appendChild(text);
  }
  /* Karten-Suche in der Seitenspalte (Daniel 18.10.2026): über alle Karten, standardmäßig offen, einklappbar; Klick zeigt die Karte groß */
  function kartenSuche() {
    const feld = document.getElementById("karten-suche-feld"), liste = document.getElementById("karten-suche-liste"); if (!feld || !liste) return;
    const worte = feld.value.toLowerCase().split(/\s+/).filter(Boolean);
    const treffer = RS.alleKarten().filter(k => !worte.length || worte.every(w => [k.name.en, k.name.de, k.text && k.text.en, k.text && k.text.de, RS.L("art", k.art)].join(" ").toLowerCase().includes(w)));
    document.getElementById("karten-suche-zahl").textContent = RS.t("tier.kartenTreffer", treffer.length);
    liste.textContent = "";
    treffer.slice(0, 120).forEach(k => {
      const b = document.createElement("button"); b.type = "button"; b.className = "karten-suche-karte"; b.dataset.gross = k.id; b.title = RS.name(k);
      b.appendChild(RS.bildElement(k, true)); liste.appendChild(b);
    });
  }
  RS.kartePasstZuClan = function (karte, clan) {
    if (!clan) return true;
    if (clan.dynastie) return karte.art !== "monster";
    return karte.art !== "gluecksgott";
  };
  function kartenMenge() {
    const alle = RS.sortieren(RS.alleKarten(), "art");
    return modus === "clan" ? alle.filter(k => RS.kartePasstZuClan(k, RS.clan(clanId))) : alle;
  }
  function elemente() {
    if (modus === "clans") return RS.alleClans().map(c => ({ id: c.id, name: RS.clanName(c), clan: c }));
    return kartenMenge().map(k => ({ id: k.id, name: RS.name(k), karte: k }));
  }
  function marke(el) {
    const d = document.createElement("div");
    d.className = "marke-karte" + (el.clan ? " clan" : "");
    d.dataset.id = el.id; d.title = el.name; d.tabIndex = 0;
    if (el.clan && el.clan.bild && !el.clan.eigen) { const i = new Image(); i.src = el.clan.bild; i.alt = el.name; d.appendChild(i); }
    else if (el.clan) d.appendChild(RS.clanKarte(el.clan));                 // Gruppen- und eigene Clans: Karte aus Ebenen
    else d.appendChild(RS.bildElement(el.karte, true));
    if (gewaehlt === el.id) d.classList.add("gewaehlt");
    return d;
  }

  function kopfZeichnen() {
    document.querySelectorAll("#tier-modus button").forEach(b => b.classList.toggle("an", b.dataset.modus === modus));
    const wahl = document.getElementById("tier-clan");
    wahl.hidden = modus !== "clan";
    wahl.innerHTML = RS.alleClans().map(c => '<option value="' + c.id + '"' + (c.id === clanId ? " selected" : "") + ">" +
      RS.esc(RS.clanName(c)) + (c.dynastie ? " · " + RS.esc(RS.t("clans.dynastie")) : "") + "</option>").join("");
    document.getElementById("tier-hinweis").textContent = RS.t(modus === "clan" ? "tier.hinweisClan" : "tier.hinweis") +
      (modus === "clan" ? " " + RS.t("tier.hinweis") : "");
    document.getElementById("pool-filter-schalter").hidden = modus === "clans";
    document.getElementById("pool-clan-suche").hidden = modus !== "clans";
    if (modus === "clans") document.getElementById("filter-tier").hidden = true;
  }

  /* Stufenname passend machen (Daniel 11.10.2026: „TEST“ brach als „TES / T“ um) */
  function nameAnpassen(el) {
    el.style.fontSize = "";
    if (!el.clientWidth) return;                 // Reiter gerade unsichtbar: beim Sichtbarwerden (ResizeObserver) nachholen
    const st = getComputedStyle(el), innenB = el.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
    const mess = document.createElement("span");
    mess.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:inherit;letter-spacing:inherit";
    el.appendChild(mess);
    const woerter = el.textContent.trim().split(/\s+/);
    let gr = parseFloat(st.fontSize);
    const zuGross = () => {
      mess.style.fontSize = gr + "px";
      const breitestes = Math.max(...woerter.map(w => (mess.textContent = w, mess.offsetWidth)));
      mess.textContent = woerter.join(" ");
      const zeilen = Math.ceil(mess.offsetWidth / innenB);
      return breitestes > innenB || zeilen > 3;
    };
    while (gr > 11 && zuGross()) gr -= 1;
    el.classList.toggle("brechen", zuGross());   // ein Riesenwort: lieber im Wort trennen als überstehen
    mess.remove();
    el.style.fontSize = gr + "px";
  }
  function namenAnpassen() { document.querySelectorAll("#stufen .stufe-name").forEach(nameAnpassen); }

  function zeichnen() {
    kopfZeichnen();
    const alle = elemente();
    const nachId = Object.fromEntries(alle.map(e => [e.id, e]));
    const platziert = new Set();
    const behaelter = document.getElementById("stufen");
    behaelter.textContent = "";
    z.stufen.forEach(s => {
      const reihe = document.createElement("div");
      reihe.className = "stufe"; reihe.dataset.stufe = s.id;
      reihe.innerHTML =
        '<div class="stufe-name" contenteditable="true" spellcheck="false" style="background:' + s.farbe + '">' + RS.esc(s.name) + "</div>" +
        '<div class="stufe-karten" data-ziel="' + s.id + '"></div>' +
        '<div class="stufe-werkzeug">' +
        '<input type="color" value="' + s.farbe + '" title="' + RS.esc(RS.t("stufe.farbe")) + '" aria-label="' + RS.esc(RS.t("stufe.farbe")) + '">' +
        '<button type="button" data-tun="hoch" title="' + RS.esc(RS.t("stufe.hoch")) + '" aria-label="' + RS.esc(RS.t("stufe.hoch")) + '">▲</button>' +
        '<button type="button" data-tun="runter" title="' + RS.esc(RS.t("stufe.runter")) + '" aria-label="' + RS.esc(RS.t("stufe.runter")) + '">▼</button>' +
        '<button type="button" data-tun="weg" title="' + RS.esc(RS.t("stufe.weg")) + '" aria-label="' + RS.esc(RS.t("stufe.weg")) + '">✕</button></div>';
      const feld = reihe.querySelector(".stufe-karten");
      s.ids = s.ids.filter(id => nachId[id]);
      s.ids.forEach(id => { platziert.add(id); feld.appendChild(marke(nachId[id])); });
      behaelter.appendChild(reihe);
    });
    const neu = document.createElement("button");                // neue Stufe: als Plus-Feld unter der letzten Stufe
    neu.type = "button"; neu.className = "stufe-neu"; neu.innerHTML = '<span aria-hidden="true">+</span> ' + RS.esc(RS.t("tier.stufeNeu"));
    behaelter.appendChild(neu);
    const pool = document.getElementById("pool");
    pool.textContent = "";
    detailZeigen();
    kartenSuche();
    const clanWort = (document.getElementById("pool-clan-suche") || {}).value || "";
    const clanPasst = e => !clanWort.trim() || clanWort.toLowerCase().split(/\s+/).filter(Boolean).every(w =>
      [e.clan.name_de, e.clan.name_en, e.clan.faehigkeit_de, e.clan.faehigkeit_en, e.clan.motto, e.clan.motto_de].join(" ").toLowerCase().includes(w));
    const offen = alle.filter(e => !platziert.has(e.id) && (modus === "clans" ? clanPasst(e) : filter.passt(e.karte)));
    offen.forEach(e => pool.appendChild(marke(e)));
    const versteckt = alle.filter(e => !platziert.has(e.id)).length - offen.length;
    document.getElementById("pool-zahl").textContent = "· " + offen.length + (versteckt ? " " + RS.t("pool.ausgefiltert", versteckt) : "");
    const titelFeld = document.getElementById("tier-titel");
    if (document.activeElement !== titelFeld) titelFeld.value = z.titel || "";   // beim Tippen nicht überschreiben
    namenAnpassen();
  }

  function verschieben(id, ziel, index) {
    ausstehendZuerst();                  // Live: erst die Änderungen der anderen, dann der eigene Zug obendrauf
    z.stufen.forEach(s => (s.ids = s.ids.filter(x => x !== id)));
    if (ziel !== "pool") {
      const s = z.stufen.find(x => x.id === ziel);
      if (s) s.ids.splice(index == null ? s.ids.length : index, 0, id);
    }
    gewaehlt = null; sichern(); zeichnen();
  }

  /* Ziehen mit Zeiger-Ereignissen: Maus, Stift und Finger */
  let zug = null;
  function zielUnter(x, y) { const el = document.elementFromPoint(x, y); return el && el.closest("#ansicht-tierlist [data-ziel]"); }
  function einfuegeStelle(feld, x, y, ohne) {
    const kinder = [...feld.querySelectorAll(".marke-karte")].filter(k => k !== ohne);
    for (let i = 0; i < kinder.length; i++) {
      const r = kinder[i].getBoundingClientRect();
      if (y < r.top) return i;
      if (y <= r.bottom && x < r.left + r.width / 2) return i;
    }
    return kinder.length;
  }
  function zugStart(ev) {
    const m = ev.target.closest(".marke-karte");
    if (!m || ev.button > 0) return;
    zug = { id: m.dataset.id, quelle: m, x: ev.clientX, y: ev.clientY, aktiv: false, geist: null };
  }
  function zugBewegen(ev) {
    if (!zug) return;
    if (!zug.aktiv) {
      if (Math.hypot(ev.clientX - zug.x, ev.clientY - zug.y) < 6) return;
      zug.aktiv = true;
      zug.geist = document.createElement("div"); zug.geist.className = "zieh-geist";
      zug.geist.appendChild(zug.quelle.firstChild.cloneNode(true));
      document.body.appendChild(zug.geist);
      zug.quelle.classList.add("platzhalter");
      document.body.classList.add("zieht");
    }
    ev.preventDefault();
    const auswahl = window.getSelection && window.getSelection();
    if (auswahl && auswahl.rangeCount) auswahl.removeAllRanges();
    zug.geist.style.left = ev.clientX - 38 + "px"; zug.geist.style.top = ev.clientY - 60 + "px";
    if (ev.clientY < 70) window.scrollBy(0, -18); else if (ev.clientY > innerHeight - 70) window.scrollBy(0, 18);
    document.querySelectorAll(".ziel-aktiv").forEach(e => e.classList.remove("ziel-aktiv"));
    const ziel = zielUnter(ev.clientX, ev.clientY);
    if (ziel) (ziel.closest(".stufe") || ziel).classList.add("ziel-aktiv");
  }
  function zugEnde(ev) {
    if (!zug) return;
    const z2 = zug; zug = null;
    document.body.classList.remove("zieht");
    document.querySelectorAll(".ziel-aktiv").forEach(e => e.classList.remove("ziel-aktiv"));
    if (!z2.aktiv) {
      gewaehlt = gewaehlt === z2.id ? null : z2.id;
      document.querySelectorAll("#ansicht-tierlist .marke-karte").forEach(m => m.classList.toggle("gewaehlt", m.dataset.id === gewaehlt));
      detailZeigen();
      return liveNachholen();
    }
    z2.geist.remove(); z2.quelle.classList.remove("platzhalter");
    const ziel = zielUnter(ev.clientX, ev.clientY);
    if (!ziel) return liveNachholen();
    verschieben(z2.id, ziel.dataset.ziel, ziel.dataset.ziel === "pool" ? null : einfuegeStelle(ziel, ev.clientX, ev.clientY, z2.quelle));
  }

  async function teilen() {
    const alleEigenen = RS.eigene.alle();
    const benutzt = new Set(z.stufen.flatMap(s => s.ids));
    const eigene = alleEigenen.filter(e => benutzt.has(e.id)).map(e => RS.eigeneFuerCode(e));
    const code = await RS.teilen.verpacken({ typ: "tierlist", v: 1, modus, clan: modus === "clan" ? clanId : undefined, titel: z.titel,
      stufen: z.stufen.map(s => ({ n: s.name, f: s.farbe, i: s.ids })), eigene,
      eigeneClans: RS.eigeneClans.alle().filter(c => benutzt.has(c.id) || c.id === clanId) });
    RS.codeDialog(RS.t("code.teilenTitel"), RS.t("code.linkText", eigene.length ? RS.t("code.eigeneMit", eigene.length) : ""), RS.teilen.link(code), true);
  }

  /* Daten aus einem entpackten Code übernehmen (Aufruf über RS.codeLaden in start.js) */
  function datenLaden(daten) {
    if (!daten || !Array.isArray(daten.stufen)) throw new Error(RS.t("err.keineTierlist"));
    const neuEigene = RS.eigeneUebernehmen(daten.eigene);
    RS.eigeneClans.uebernehmen(daten.eigeneClans);
    const vorher = { modus, clanId, z: JSON.parse(JSON.stringify(z)) };
    modus = ["karten", "clans", "clan"].includes(daten.modus) ? daten.modus : "karten";
    if (modus === "clan" && RS.clan(daten.clan)) clanId = daten.clan;
    RS.speicher.schreiben("tier.modus", modus); RS.speicher.schreiben("tier.clan", clanId);
    const bekannt = new Set(elemente().map(e => e.id));
    let unbekannt = 0;
    z = { titel: daten.titel || "", stufen: daten.stufen.map((s, i) => ({
      id: "s" + i + Date.now().toString(36), name: String(s.n || "?").slice(0, 24), farbe: /^#[0-9a-f]{6}$/i.test(s.f) ? s.f : "#cccccc",
      ids: (s.i || []).filter(id => bekannt.has(id) || (unbekannt++, false)) })) };
    sichern(); zeichnen();
    location.hash = "tierlist";
    RS.toast(RS.t("toast.tierGeladen") + (neuEigene ? RS.t("toast.eigeneUebernommen", neuEigene) : "") + (unbekannt ? RS.t("toast.unbekannt", unbekannt) : "") + ".",
      { text: RS.t("rueckgaengig"), tun: () => { modus = vorher.modus; clanId = vorher.clanId; z = vorher.z;
        RS.speicher.schreiben("tier.modus", modus); RS.speicher.schreiben("tier.clan", clanId); sichern(); zeichnen(); } });
  }

  const bildAus = adresse => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = adresse; });
  async function alsBild() {
    RS.toast(RS.t("toast.bildBau"));
    await RS.exportVorbereiten();
    const adresse = async id => modus === "clans" ? (window.RS_BILDER["clan:" + id] || RS.clanBild(RS.clan(id))) : await RS.exportAdresse(RS.karte(id));
    const B = 1600, LABEL = 170, KW = modus === "clans" ? 104 : 92, KH = Math.round(KW * 1306 / 819), LUECKE = 8, RAND = 24;
    const proReihe = Math.max(1, Math.floor((B - LABEL - 2 * RAND - LUECKE) / (KW + LUECKE)));
    const hoehen = z.stufen.map(s => Math.max(1, Math.ceil(s.ids.length / proReihe)) * (KH + LUECKE) + LUECKE);
    const kopf = 96, H = kopf + hoehen.reduce((a, b) => a + b + 10, 0) + 40;
    const c = document.createElement("canvas"); c.width = B; c.height = H;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#f3ede2"; ctx.fillRect(0, 0, B, H);
    ctx.fillStyle = "#c8372d"; ctx.beginPath(); ctx.arc(RAND + 26, 48, 22, 0, Math.PI * 2); ctx.fill();
    const was = modus === "clans" ? RS.t("modus.clans") : modus === "clan" ? RS.t("modus.clanKarten") + ": " + RS.clanName(RS.clan(clanId)) : RS.t("modus.karten");
    ctx.fillStyle = "#1e1a16"; ctx.font = "44px Shojumaru, Jost, serif"; ctx.textBaseline = "middle";
    ctx.fillText(z.titel || RS.t("bild.titelTier", was), RAND + 64, 50);
    let y = kopf;
    for (let i = 0; i < z.stufen.length; i++) {
      const s = z.stufen[i], h = hoehen[i];
      ctx.fillStyle = s.farbe; ctx.fillRect(RAND, y, LABEL, h);
      ctx.fillStyle = "#fbf8f2"; ctx.fillRect(RAND + LABEL, y, B - 2 * RAND - LABEL, h);
      ctx.fillStyle = "#1b1612"; ctx.textAlign = "center"; ctx.font = (s.name.length > 3 ? 24 : 54) + "px Shojumaru, Jost, serif";
      ctx.fillText(s.name, RAND + LABEL / 2, y + h / 2, LABEL - 14);
      ctx.textAlign = "left";
      for (let j = 0; j < s.ids.length; j++) {
        const img = await bildAus((await adresse(s.ids[j])) || "");
        const x = RAND + LABEL + LUECKE + (j % proReihe) * (KW + LUECKE), yy = y + LUECKE + Math.floor(j / proReihe) * (KH + LUECKE);
        if (img) ctx.drawImage(img, x, yy, KW, KH);
      }
      y += h + 10;
    }
    ctx.fillStyle = "#5f574d"; ctx.font = "18px Jost, sans-serif";
    ctx.fillText(RS.t("bild.fuss", new Date().toLocaleDateString(RS.sprache === "de" ? "de-DE" : "en-GB")), RAND, H - 18);
    RS.zeichnen.alsDatei(c, (z.titel || "tierlist").replace(/[^\wäöüß-]+/gi, "_") + ".png");
  }

  function modusWechseln(neu, clan) {
    modus = neu; if (clan) clanId = clan;
    RS.speicher.schreiben("tier.modus", modus); RS.speicher.schreiben("tier.clan", clanId);
    gewaehlt = null; laden(); filter.neu(); zeichnen();
    if (RS.live && RS.live.aktiv()) RS.live.geaendert();
  }

  RS.ansichtTierlist = {
    liveZustand: () => liveZustand(),
    liveUebernehmen: (d, still) => liveUebernehmen(d, still),
    start() {
      laden();
      filter = RS.Filter(document.getElementById("filter-tier"), () => zeichnen(), { name: "tier", offen: ["kosten", "art", "set"], grundmenge: kartenMenge });
      const wurzel = document.getElementById("ansicht-tierlist");
      wurzel.addEventListener("pointerdown", zugStart);
      window.addEventListener("pointermove", zugBewegen, { passive: false });
      window.addEventListener("pointerup", zugEnde);
      window.addEventListener("pointercancel", () => { if (zug && zug.geist) zug.geist.remove(); if (zug) zug.quelle.classList.remove("platzhalter"); zug = null; document.body.classList.remove("zieht"); });
      document.addEventListener("selectstart", ev => { if (zug) ev.preventDefault(); });   // Karte festhalten markiert keinen Text
      wurzel.addEventListener("dragstart", ev => { if (ev.target.closest(".marke-karte")) ev.preventDefault(); });
      if (window.ResizeObserver) new ResizeObserver(() => namenAnpassen()).observe(document.getElementById("stufen"));
      wurzel.addEventListener("dblclick", ev => { const m = ev.target.closest(".stufe .marke-karte"); if (m) verschieben(m.dataset.id, "pool"); });
      wurzel.addEventListener("click", ev => {
        if (ev.target.closest(".marke-karte")) return;
        const feld = ev.target.closest("[data-ziel]");
        if (feld && gewaehlt) verschieben(gewaehlt, feld.dataset.ziel, null);
        const knopf = ev.target.closest("[data-tun]");
        if (knopf) {
          const id = knopf.closest(".stufe").dataset.stufe, i = z.stufen.findIndex(s => s.id === id);
          if (knopf.dataset.tun === "hoch" && i > 0) z.stufen.splice(i - 1, 0, z.stufen.splice(i, 1)[0]);
          if (knopf.dataset.tun === "runter" && i < z.stufen.length - 1) z.stufen.splice(i + 1, 0, z.stufen.splice(i, 1)[0]);
          if (knopf.dataset.tun === "weg") {
            const weg = z.stufen.splice(i, 1)[0];
            RS.toast(RS.t("toast.stufeWeg", weg.name), { text: RS.t("rueckgaengig"), tun: () => { z.stufen.splice(i, 0, weg); sichern(); zeichnen(); } });
          }
          sichern(); zeichnen();
        }
        const m = ev.target.closest("#tier-modus button");
        if (m) modusWechseln(m.dataset.modus);
      });
      document.getElementById("tier-clan").addEventListener("change", ev => modusWechseln("clan", ev.target.value));
      document.getElementById("pool-clan-suche").addEventListener("input", () => zeichnen());
      document.getElementById("karten-suche-feld").addEventListener("input", () => kartenSuche());
      document.getElementById("karten-suche-liste").addEventListener("click", ev => { const k = ev.target.closest("[data-gross]"); if (k) RS.grossAnsicht(k.dataset.gross); });
      const ks = document.getElementById("karten-suche");                       // eingeklappt/offen merken (Standard: offen)
      ks.open = RS.speicher.lesen("tier.kartenSucheOffen", true);
      ks.addEventListener("toggle", () => RS.speicher.schreiben("tier.kartenSucheOffen", ks.open));
      wurzel.addEventListener("keydown", ev => {
        if (ev.target.classList.contains("stufe-name") && ev.key === "Enter") { ev.preventDefault(); ev.target.blur(); }
        const m = ev.target.closest(".marke-karte");
        if (m && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); gewaehlt = gewaehlt === m.dataset.id ? null : m.dataset.id; zeichnen(); }
      });
      wurzel.addEventListener("focusout", ev => {
        if (!ev.target.classList.contains("stufe-name")) return;
        const stufeId = ev.target.closest(".stufe").dataset.stufe;
        const neu = ev.target.textContent.trim().slice(0, 24) || "?";
        const nachgeholt = ausstehendZuerst();
        const s = z.stufen.find(x => x.id === stufeId);
        if (s && s.name !== neu) { s.name = neu; sichern(); }
        if (nachgeholt) zeichnen();
      });
      wurzel.addEventListener("input", ev => {
        if (ev.target.classList.contains("stufe-name")) nameAnpassen(ev.target);
        if (ev.target.type === "color") {
          const s = z.stufen.find(x => x.id === ev.target.closest(".stufe").dataset.stufe);
          s.farbe = ev.target.value; ev.target.closest(".stufe").querySelector(".stufe-name").style.background = s.farbe; sichern();
        }
      });
      document.getElementById("tier-titel").addEventListener("input", ev => { z.titel = ev.target.value; sichern(); });
      document.getElementById("stufen").addEventListener("click", ev => {
        if (!ev.target.closest(".stufe-neu")) return;
        z.stufen.push({ id: "s" + Date.now().toString(36), name: RS.t("stufe.neu"), farbe: "#b9a68a", ids: [] }); sichern(); zeichnen();
      });
      document.getElementById("tier-leeren").addEventListener("click", () => {
        const vorher = JSON.parse(JSON.stringify(z));
        z.stufen.forEach(s => (s.ids = [])); sichern(); zeichnen();
        RS.toast(RS.t("toast.alleZurueck"), { text: RS.t("rueckgaengig"), tun: () => { z = vorher; sichern(); zeichnen(); } });
      });
      document.getElementById("tier-teilen").addEventListener("click", () => teilen().catch(e => RS.toast(e.message)));
      document.getElementById("tier-laden").addEventListener("click", () => RS.codeDialog(RS.t("code.ladenTitel"), RS.t("code.ladenText"), "", false));
      document.getElementById("tier-bild").addEventListener("click", () => alsBild().catch(e => RS.toast(e.message)));
      document.getElementById("pool-filter-schalter").addEventListener("click", () => {
        const f = document.getElementById("filter-tier"); f.hidden = !f.hidden;
      });
      RS.hoeren("eigene", zeichnen);
      RS.hoeren("sprache", zeichnen);
      RS.hoeren("clans", () => { kopfZeichnen(); zeichnen(); });
      zeichnen();
    },
    datenLaden,
    oeffneClan(id) { modusWechseln("clan", id); location.hash = "tierlist"; },
    /* Stufen eines Clans (für die Clan-Übersicht), ohne den aktuellen Zustand zu ändern */
    clanStufen(id) { const s = RS.speicher.lesen(speicherName("clan", id), null); return s ? s.stufen : []; }
  };
})(window.RS);
