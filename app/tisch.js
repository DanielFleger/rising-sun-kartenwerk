/* Spieltisch (Daniel 11.10.2026): 2–8 Plätze, Mensch oder KI, Clans wählen oder auswürfeln, animierter Würfel,
   Schreine und Kartenset – auch gemeinsam über einen Live-Raum (app/live.js).
   Seit 12.10.2026 hängt der Tisch am Regel-Motor (app/regeln/kern.js, Plan recherche/2026-10-12_tisch-anschluss-plan.md):
   Vor dem Start ist das hier der Spielaufbau. „Partie starten“ legt z.spiel an – ab dann kommen Münzen, SP, Ronin, Ehre,
   Jahreszeit und Phase nur noch aus dem Motor; ± und ▲▼ werden Korrektur-Züge. Brett und Zug-Feld zeichnet app/partie.js.
   Spielweise „Nur mitzählen“ = Motor-Profil, in dem nur Korrekturen und „Weiter“ gehen (wie der Tisch vorher). */
(function (RS) {
  "use strict";
  const R = window.RS_REGELN;
  const FORMAT = 3;                                          // 3 = Plätze mit Besitzer (16.10.2026); ältere Seiten ersetzen keine laufende Partie und umgekehrt
  const KI_STUFEN = ["leicht", "mittel", "schwer", "experte", "grossmeister"];
  const ZAEHLER = [["muenzen", "M"], ["sp", "SP"], ["ronin", "R"]];
  let z, verlauf = [], raum = null, letzterWurf = null, letzterClanWurf = null;

  const neueId = () => "p" + Math.random().toString(36).slice(2, 8);
  const ich = () => (RS.speicher.lesen("live.name", "") || "").trim() || RS.t("tisch.ich");
  function neuerSpieler(i) {
    return { id: neueId(), name: RS.t("tisch.spielerN", i + 1), art: "mensch", stufe: "mittel", clan: null, muenzen: 0, sp: 0, ronin: 0 };
  }
  function neuesSpiel(n) {
    const spieler = Array.from({ length: n || 4 }, (_, i) => neuerSpieler(i));
    return { format: FORMAT, spieler, ehre: spieler.map(s => s.id), wurf: null, clanWurf: null, protokoll: [],
      boxen: { "dynasty-invasion": false, "daimyo-box": false }, kami: [null, null, null, null], set: null, profil: "regeln", spiel: null };
  }
  function auffrischen(x) {                                   // ältere Stände (vor dem Motor) bekommen die neuen Felder
    if (!Array.isArray(x.kami)) x.kami = [null, null, null, null];
    if (x.set === undefined) x.set = null;
    if (!x.profil) x.profil = "regeln";
    if (x.spiel === undefined) x.spiel = null;
    if (x.spiel) x.spiel = R.aufwerten(x.spiel);                // Spielstand eines älteren Motors (z. B. vor Monstern/Krieg)
    x.format = FORMAT;
    return x;
  }
  const laden = () => { z = auffrischen(RS.speicher.lesen("tisch.stand", null) || neuesSpiel(4)); };
  /* Schreine: zum Aufbau werden 4 der 7 gezogen und von links nach rechts ausgewertet (Plan 3.6, Quellen EoG/U/D) */
  const KAMI = ["amaterasu", "fujin", "hachiman", "raijin", "ryujin", "susanoo", "tsukuyomi"];
  const zufallsReihe = liste => { const r = crypto.getRandomValues(new Uint32Array(liste.length)); return liste.map((x, i) => [r[i], x]).sort((a, b) => a[0] - b[0]).map(x => x[1]); };
  /* Kartenset laut Regelheft (S. 9): Grundkarten (7 je Jahreszeit) sind immer dabei, dazu EIN Set mit 5 je Jahreszeit
     = 12; „zufällig“ = je 1 Karte jedes Sets mischen und eine ziehen, also ein zufälliges Set. Eigene Sets aus dem
     Set-Maker gelten so, wie sie dort gebaut sind. */
  const SET_GRUND = "grund";
  function mitGrund(id) {
    const g = RS.offiziellesSet(SET_GRUND), s = RS.offiziellesSet(id);
    return { fruehling: g.fruehling.concat(s.fruehling), sommer: g.sommer.concat(s.sommer), herbst: g.herbst.concat(s.herbst) };
  }
  function setAuswahl() {
    const offiziell = RS.D.sets.filter(s => s.id !== SET_GRUND).map(s => ({ wert: "offiziell:" + s.id, name: RS.t("tisch.setMitGrund", s.name) }));
    const eigene = RS.gespeicherteSets().map((s, i) => ({ wert: "eigen:" + (s.id || i), name: s.name || RS.t("tisch.setOhneName", i + 1) }));
    return { offiziell, eigene };
  }
  function setBilden(wert) {
    if (!wert) return null;
    if (wert === "zufall") {
      const s = zufallsReihe(RS.D.sets.filter(x => x.id !== SET_GRUND))[0];
      return { quelle: "offiziell:" + s.id, name: RS.t("tisch.setMitGrund", s.name), jz: mitGrund(s.id) };
    }
    const [art, id] = wert.split(":");
    if (art === "offiziell") { const s = RS.D.sets.find(x => x.id === id); return s ? { quelle: wert, name: RS.t("tisch.setMitGrund", s.name), jz: mitGrund(id) } : null; }
    const liste = RS.gespeicherteSets(), s = liste.find((x, i) => String(x.id || i) === id);
    return s ? { quelle: wert, name: s.name || RS.t("tisch.setEigen"), jz: JSON.parse(JSON.stringify(s.jz)) } : null;
  }
  function sichern(ohneLive) {
    RS.speicher.schreiben("tisch.stand", z);
    if (!ohneLive && raum && raum.aktiv()) raum.geaendert();
  }
  /* Jede Änderung: alten Stand merken (Rückgängig), ändern, ins Protokoll, speichern, zeichnen */
  function liveSperre() {
    const link = (location.hash.match(/[#&]raum=([A-Za-z0-9]+)/) || [])[1];
    if (raum && raum.aktiv() && !raum.bereit()) { RS.toast(RS.t("live.sperreWarte")); return true; }
    if (link && !(raum && raum.aktiv())) { RS.toast(RS.t("live.sperreAussen"), { text: RS.t("live.beitreten"), tun: () => raum.beitreten(link) }); return true; }
    return false;
  }
  function aendern(text, fn) {
    if (liveSperre()) { zeichnen(); return false; }
    verlauf.push(JSON.stringify(z)); if (verlauf.length > 60) verlauf.shift();
    fn();
    if (text) protokoll({ t: Date.now(), text: ich() + ": " + text });
    sichern(); zeichnen();
  }
  function protokoll(eintrag) { z.protokoll.unshift(eintrag); z.protokoll = z.protokoll.slice(0, 150); }
  /* Ereignisse des Motors kommen als Daten ins Protokoll und werden erst beim Zeichnen zu Text (DE/EN) */
  function ereignisseEintragen(liste) {
    const t = Date.now();
    liste.forEach(e => { if (!RS.partie.STILL.includes(e.art)) protokoll({ t, e }); });   // das letzte Ereignis steht oben
  }
  /* Ein Zug an den Motor: lehnt er ab, bleibt alles, wie es war, und der Grund erscheint als Hinweis */
  function zug(zugDaten) {
    if (!z.spiel) return false;
    let r;
    if (liveSperre()) return false;
    const handelnd = zugDaten.art === "geben" ? zugDaten.von : HANDELND.includes(zugDaten.art) ? zugDaten.spieler : null;
    if (handelnd && !darfLive(handelnd)) { RS.toast(RS.t("partie.nichtDeinPlatz")); return false; }
    try { r = R.anwenden(z.spiel, zugDaten); } catch (e) { RS.toast(e.message); return false; }
    const konto = kontoBuchung(z.spiel, r.stand, zugDaten, r.ereignisse);
    aendern("", () => { z.spiel = r.stand; ereignisseEintragen(r.ereignisse); if (konto) z.konto = [konto].concat(z.konto || []).slice(0, 400);
      if (z.entwurf && z.entwurf.zug !== r.stand.zug) delete z.entwurf; });   // Entwurf gilt nur für seinen Zug – im selben Schritt weg (eine Nachricht)
    return true;
  }
  /* Verlauf (Flo 17.12.2026): was sich je Spieler an Münzen, SP und Ronin geändert hat, mit den Ereignissen als Grund */
  const KONTO = [["muenzen", "m"], ["sp", "sp"], ["ronin", "r"]];
  function kontoBuchung(vor, nach, zugDaten, ereignisse) {
    const d = {};
    Object.keys(nach.spieler).forEach(id => {
      const a = vor.spieler[id] || {}, b = nach.spieler[id], x = {};
      KONTO.forEach(([feld, k]) => { const n = (b[feld] || 0) - (a[feld] || 0); if (n) x[k] = n; });
      if (Object.keys(x).length) d[id] = x;
    });
    if (!Object.keys(d).length) return null;
    return { t: Date.now(), zug: zugDaten.art, mandat: zugDaten.mandat || (nach.politik && nach.politik.offen && nach.politik.offen.mandat) || null,
      e: ereignisse.filter(e => !RS.partie.STILL.includes(e.art)), d };
  }
  function kontoHtml(id) {
    const liste = (z.konto || []).filter(b => b.d[id]);
    if (!liste.length) return "";
    const zahl = (n, ikon) => (n > 0 ? "+" : "−") + Math.abs(n) + " " + ikon;
    const grund = b => { if (b.zug === "start") return RS.t("partie.kontoStart"); const eig = b.e.filter(e => e.spieler === id || (e.gegner || []).includes(id) || e.an === id || e.von === id || (Array.isArray(e.von) && e.von.includes(id)));
      return (eig.length ? eig : b.e).slice(0, 3).map(e => RS.partie.ereignisText(e)).join(" · ") || RS.t("partie.kontoSonst", b.zug); };
    return '<details class="platz-konto"><summary>' + RS.esc(RS.t("partie.konto")) + " (" + liste.length + ")</summary><ol>" + liste.slice(0, 60).map(b => {
      const x = b.d[id];
      return "<li><b>" + [x.m && zahl(x.m, RS.ICON.M), x.sp && zahl(x.sp, RS.ICON.SP), x.r && zahl(x.r, RS.ICON.R)].filter(Boolean).join(" ") + "</b> <span>" + RS.esc(grund(b)) + "</span></li>";
    }).join("") + "</ol></details>";
  }
  /* Züge, die ein Platz selbst macht (Live: nur der Besitzer); Korrekturen, „Weiter“ und Schreine sind für alle */
  const HANDELND = ["mandat_waehlen", "mandat_ausfuehren", "kami_ausfuehren", "gebot", "kriegsvorteil", "entschaedigung", "buendnis_wunsch"];
  /* Platz übernehmen (Live): Besitzer = dieser Browser, Platzname = Name aus dem Live-Fenster; id null = freigeben */
  function darfLive(id) {                                     // ohne Raum: alles; im Raum: eigener Platz oder KI-Platz ohne Besitzer
    if (!(raum && raum.aktiv())) return true;
    const p = spieler(id) || {};
    return p.besitzer === RS.liveIch() || (p.art === "ki" && !p.besitzer);
  }
  function platzUebernehmen(id) {
    const ich = RS.liveIch(), p = id ? spieler(id) : null;
    if (p && p.besitzer && p.besitzer !== ich) return RS.toast(RS.t("partie.platzBesetzt"));
    const name = RS.liveName().slice(0, 24);
    aendern(p ? RS.t("partie.e.platz", z.spieler.indexOf(p) + 1) : RS.t("partie.e.platzFrei"), () => {
      z.spieler.forEach(x => { if (x.besitzer === ich) delete x.besitzer; });
      if (p) { p.besitzer = ich; if (name) p.name = name; }
    });
  }
  /* Partie starten: Plätze in Sitzreihenfolge, Clan-Startwerte, Schreine von links nach rechts, Karten des Sets je Jahreszeit */
  function starten() {
    const p = RS.partie.startPruefung(z);
    if (!p.ok) return RS.toast(p.punkte.filter(x => !x.ok).map(x => x.text).join(" · "));
    const clans = {};
    z.spieler.forEach(s => { const c = RS.clan(s.clan); clans[s.clan] = { heimat: c.start.heimat, rang: Number(c.start.rang) || 99, einkommen: Number(c.start.einkommen) || 0, dynastie: !!c.dynastie }; });
    const karten = {};
    if (z.set) R.JAHRESZEITEN.forEach(j => (karten[j] = (z.set.jz[j] || []).map(id => { const k = RS.karte(id); return { id, kosten: k ? k.kosten | 0 : 0, art: k ? k.art : null }; })));
    const spiel = R.neuesSpiel({ spieler: z.spieler.map(s => ({ id: s.id, clan: s.clan })), startwert: crypto.getRandomValues(new Uint32Array(1))[0],
      brett: RS.D.brett, kami: z.kami, clans, karten, profil: z.profil });
    const eineQuelle = z.spieler.map(s => RS.clan(s.clan)).filter(c => c.start.status === "eine_quelle").map(c => c.id);
    aendern("", () => {
      z.spiel = spiel; z.konto = [kontoBuchung({ spieler: {} }, spiel, { art: "start" }, []) || []].filter(b => b.d);
      ereignisseEintragen([{ art: "start", profil: spiel.profil }].concat(eineQuelle.length ? [{ art: "quelle", clans: eineQuelle }] : []));
    });
  }
  const spieler = id => z.spieler.find(s => s.id === id);
  const clanName = id => { const c = RS.clan(id); return c ? RS.clanName(c) : "—"; };
  const clanPool = () => RS.alleClans().filter(c => c.box === "grundspiel-1" || z.boxen[c.box]);   // eigene: box "eigen"
  const provName = id => ((RS.D.brett || {}).provinzen || []).reduce((n, p) => p.id === id ? p.name : n, id);
  /* Ehrenleiste: in der Partie aus dem Motor; davor die Startreihenfolge nach Ehrenrang (Regelheft S. 8), wie der Motor sie anlegt */
  function ehreListe() {
    if (z.spiel) return z.spiel.ehre;
    const rang = s => { const c = RS.clan(s.clan); return c && c.start ? Number(c.start.rang) || 99 : 1e6; };
    return z.spieler.map((s, i) => [rang(s), i, s.id]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(a => a[2]);
  }

  /* ---------- Zeichnen ---------- */
  function zeichnen() {
    const sp = z.spiel, inPartie = !!sp;
    document.querySelector("#ansicht-tisch .tisch-haupt").classList.toggle("in-partie", inPartie);   // Reihenfolge: Aufbau zuerst, in der Partie Zug + Brett
    document.getElementById("tisch-zahl").value = z.spieler.length;
    document.getElementById("tisch-zahl").disabled = inPartie;
    document.getElementById("tisch-zahl-hinweis").textContent = RS.t(z.spieler.length >= 3 && z.spieler.length <= 5 ? "tisch.offiziell"
      : z.spieler.length === 6 ? "tisch.mitDI" : "tisch.fan");
    document.querySelectorAll("#tisch-boxen input").forEach(i => { i.checked = !!z.boxen[i.value]; i.disabled = inPartie; });
    document.getElementById("tisch-clans-wuerfeln").disabled = inPartie;
    const vergeben = new Set(z.spieler.map(s => s.clan).filter(Boolean));
    const ehre = ehreListe();
    const amZug = sp ? R.amZug(sp) : null, stapel = sp ? RS.partie.startSpieler(sp) : null;
    const plaetze = document.getElementById("tisch-plaetze");
    const frei = !sp || sp.profil === "mitzaehlen";            // ± am Platz nur beim Mitzählen; nach Regeln nur im Korrektur-Block (Daniel 12.10.2026)
    plaetze.innerHTML = z.spieler.map((s, platzNr) => {
      const c = RS.clan(s.clan), werte = sp ? sp.spieler[s.id] : s;
      const optionen = '<option value="">' + RS.esc(RS.t("tisch.clanWaehlen")) + "</option>" + RS.alleClans().map(k =>
        '<option value="' + k.id + '"' + (k.id === s.clan ? " selected" : "") + (vergeben.has(k.id) && k.id !== s.clan ? " disabled" : "") + ">" +
        RS.esc(RS.clanName(k)) + "</option>").join("");
      const dran = amZug && (amZug.art === "gebot" ? amZug.offen.includes(s.id) : amZug.spieler === s.id);
      return '<article class="platz' + (dran ? " dran" : "") + '" data-spieler="' + s.id + '" style="--clan:' + (c ? c.farbe : "#8a8076") + '">' +
        '<span class="platz-nr" title="' + RS.esc(RS.t("partie.platzNr", platzNr + 1)) + '">' + (platzNr + 1) + "</span>" +
        '<div class="platz-clan">' + (c ? '<img alt="" src="' + RS.esc(RS.clanBild(c)) + '">' : '<span class="platz-leer">?</span>') + "</div>" +
        '<div class="platz-kopf">' +
          '<input class="platz-name" data-feld="name" value="' + RS.esc(s.name) + '" aria-label="' + RS.esc(RS.t("tisch.name")) + '">' +
          '<select data-feld="clan" aria-label="' + RS.esc(RS.t("tisch.clan")) + '"' + (inPartie ? " disabled" : "") + ">" + optionen + "</select>" +
          '<div class="platz-art"><select data-feld="art" aria-label="' + RS.esc(RS.t("tisch.art")) + '">' +
            ["mensch", "ki"].map(a => '<option value="' + a + '"' + (a === s.art ? " selected" : "") + ">" + RS.esc(RS.t("tisch.art." + a)) + "</option>").join("") +
          "</select>" + (s.art === "ki" ? '<select data-feld="stufe" aria-label="' + RS.esc(RS.t("tisch.stufe")) + '">' +
            KI_STUFEN.map(k => '<option value="' + k + '"' + (k === s.stufe ? " selected" : "") + ">" + RS.esc(RS.t("tisch.ki." + k)) + "</option>").join("") +
            '</select><small class="leise">' + RS.esc(RS.t("tisch.kiSpaeter")) + "</small>" : "") + "</div>" +
        "</div>" +
        (inPartie ? '<div class="platz-zaehler">' + ZAEHLER.map(([feld, sym]) =>
          '<div class="zaehler"><span class="zaehler-sym">' + RS.ICON[sym] + "</span>" +
          (frei ? '<button type="button" data-tun="minus" data-feld="' + feld + '" aria-label="−1">−</button>' : "") +
          '<b class="zaehler-wert">' + werte[feld] + "</b>" +
          (frei ? '<button type="button" data-tun="plus" data-feld="' + feld + '" aria-label="+1">+</button>' : "") + "</div>").join("") + "</div>" + partieInfo(s.id) : "") +
        '<div class="platz-ehre">' + RS.esc(RS.t("tisch.ehrePlatz", ehre.indexOf(s.id) + 1)) +
          (c && c.start ? " · " + RS.esc(RS.t("tisch.startWerte", provName(c.start.heimat), c.start.einkommen, c.start.rang)) +
            (c.start.status === "eine_quelle" ? ' <span class="platz-quelle">' + RS.esc(RS.t("partie.eineQuelle")) + "</span>" : "") : "") + "</div>" +
        (dran ? '<span class="platz-dran">' + RS.esc(RS.t("partie.amZugMarke")) + "</span>" : "") +
        (stapel && stapel.id === s.id ? '<span class="platz-stapel">' + RS.esc(RS.t("partie.stapelMarke")) + "</span>" : "") +
        "</article>";
    }).join("");
    RS.partie.kartenBilder(plaetze);                            // gekaufte Karten als kleine Bilder
    // Ehrenleiste: oben die höchste Ehre (gewinnt Gleichstände); ▲▼ nur in der Partie (Korrektur-Zug)
    document.getElementById("tisch-ehre-liste").innerHTML = ehre.map((id, i) => {
      const s = spieler(id); if (!s) return "";
      const c = RS.clan(s.clan);
      return '<li data-spieler="' + id + '" style="--clan:' + (c ? c.farbe : "#8a8076") + '"><b>' + (i + 1) + "</b> " +
        '<span class="ehre-punkt"></span>' + RS.esc(s.name) + (c ? " <small>(" + RS.esc(RS.clanName(c)) + ")</small>" : "") +
        (sp && sp.buendnisse.some(b => b.includes(id)) ? (() => { const pt = sp.buendnisse.find(b => b.includes(id)).find(x => x !== id), pc = RS.clan((spieler(pt) || {}).clan);
          return ' <span class="ehre-bund" title="' + RS.esc(RS.t("partie.team", (spieler(pt) || {}).name || pt)) + '" style="--partner:' + (pc ? pc.farbe : "#888") + '"></span>'; })() : "") +
        (inPartie && frei ? '<span class="ehre-knoepfe"><button type="button" data-ehre="hoch" aria-label="' + RS.esc(RS.t("tisch.ehreHoch")) + '">▲</button>' +
        '<button type="button" data-ehre="runter" aria-label="' + RS.esc(RS.t("tisch.ehreRunter")) + '">▼</button></span>' : "") + "</li>";
    }).join("");
    // Jahreszeit und Phase (aus dem Motor)
    const jzFeld = document.getElementById("tisch-jahreszeit"), phasen = document.getElementById("tisch-phasen");
    if (!sp) { jzFeld.textContent = RS.t("tisch.nochKeinePartie"); jzFeld.style.setProperty("--jz", "#6b6259"); phasen.innerHTML = ""; }
    else {
      const jz = R.JAHRESZEITEN[sp.jahreszeit];
      jzFeld.textContent = jz ? RS.L("jahreszeit", jz) : RS.t("tisch.endwertung");
      jzFeld.style.setProperty("--jz", RS.FARBE_JAHRESZEIT[jz] || "#6b6259");
      phasen.innerHTML = jz ? R.PHASEN.map((p, i) => '<li class="' + (i === sp.phase ? "an" : i < sp.phase ? "durch" : "") + '">' + RS.esc(RS.t("tisch.phase." + p)) + "</li>").join("") : "";
    }
    // Brett: Ernte-Belohnung je Provinz (vom Foto abgelesen)
    const brett = RS.D.brett;
    if (brett) document.getElementById("tisch-provinzen").innerHTML = brett.provinzen.map(p =>
      '<li style="--prov:' + p.farbe + '"><b>' + RS.esc(p.name) + "</b> " +
      [["sp", "SP"], ["muenzen", "M"], ["ronin", "R"]].filter(([k]) => p.ernte[k]).map(([k, sym]) => '<span class="ernte">' + p.ernte[k] + "×" + RS.ICON[sym] + "</span>").join(" ") + "</li>").join("");
    // Aufbau: Schreine (in der Partie gesperrt – der Motor hat seine eigenen)
    const kamiKarte = id => RS.D.karten.find(k => k.id === id);
    document.getElementById("tisch-schreine").innerHTML = z.kami.map((id, i) => {
      const k = id && kamiKarte(id);
      const pfeil = (r, zeichen) => '<button type="button" class="knopf-rund schrein-pfeil" data-schrein-schieben="' + i + ":" + r + '" aria-label="' + RS.esc(RS.t(r < 0 ? "tisch.schreinLinks" : "tisch.schreinRechts")) + '"' +
        (inPartie || i + r < 0 || i + r >= z.kami.length ? " disabled" : "") + ">" + zeichen + "</button>";
      return '<div class="schrein' + (k ? "" : " leer") + '"' + (inPartie ? "" : ' draggable="true"') + ' data-schrein-platz="' + i + '" title="' + RS.esc(inPartie ? "" : RS.t("tisch.schreinZiehen")) + '">' +
        '<div class="schrein-bild">' + (k ? '<img alt="" draggable="false" src="' + k.bild.sauber_klein + '">' : "<span>" + (i + 1) + "</span>") + "</div>" +
        '<span class="schrein-pfeile">' + pfeil(-1, "‹") + pfeil(1, "›") + "</span>" +
        '<select data-schrein="' + i + '" aria-label="' + RS.esc(RS.t("tisch.schreinN", i + 1)) + '"' + (inPartie ? " disabled" : "") + '><option value="">' + RS.esc(RS.t("tisch.schreinWaehlen")) + "</option>" +
        KAMI.map(kid => '<option value="' + kid + '"' + (kid === id ? " selected" : "") + (z.kami.includes(kid) && kid !== id ? " disabled" : "") + ">" + RS.esc(RS.name(kamiKarte(kid))) + "</option>").join("") +
        "</select>" + (k ? '<small class="schrein-wirkung">' + RS.esc(RS.t("tisch.kami." + id)) + "</small>" : "") + "</div>";
    }).join("");
    document.getElementById("tisch-schreine-losen").disabled = inPartie;
    document.getElementById("tisch-aufbau-gesperrt").hidden = !inPartie;
    // Aufbau: Kartenset
    const auswahl = setAuswahl(), feld = document.getElementById("tisch-set");
    feld.innerHTML = '<option value="">' + RS.esc(RS.t("tisch.setWaehlen")) + "</option>" +
      '<optgroup label="' + RS.esc(RS.t("tisch.setOffiziell")) + '">' + auswahl.offiziell.map(o => '<option value="' + o.wert + '">' + RS.esc(o.name) + "</option>").join("") + "</optgroup>" +
      (auswahl.eigene.length ? '<optgroup label="' + RS.esc(RS.t("tisch.setEigene")) + '">' + auswahl.eigene.map(o => '<option value="' + RS.esc(o.wert) + '">' + RS.esc(o.name) + "</option>").join("") + "</optgroup>" : "") +
      '<option value="zufall">' + RS.esc(RS.t("tisch.setZufall")) + "</option>";
    feld.value = z.set ? z.set.quelle : "";
    if (z.set && feld.value !== z.set.quelle) {   // Set eines Mitspielers, das hier nicht gespeichert ist
      feld.insertAdjacentHTML("afterbegin", '<option value="' + RS.esc(z.set.quelle) + '">' + RS.esc(z.set.name) + "</option>"); feld.value = z.set.quelle;
    }
    feld.disabled = inPartie;
    document.getElementById("tisch-set-inhalt").innerHTML = z.set ? R.JAHRESZEITEN.map(j =>
      '<div class="set-jz" style="--jz:' + RS.FARBE_JAHRESZEIT[j] + '"><b>' + RS.esc(RS.L("jahreszeit", j)) + " · " + (z.set.jz[j] || []).length + "</b> " +
      (z.set.jz[j] || []).map(id => { const k = RS.karte(id); return '<span class="set-karte">' + RS.esc(k ? RS.name(k) : id) + "</span>"; }).join("") + "</div>").join("")
      : '<p class="leise">' + RS.esc(RS.t("tisch.setLeer")) + "</p>";
    // Protokoll
    document.getElementById("tisch-protokoll-liste").innerHTML = z.protokoll.slice(0, 40).map(p =>
      "<li><time>" + new Date(p.t).toLocaleTimeString(RS.sprache === "de" ? "de-DE" : "en-GB", { hour: "2-digit", minute: "2-digit" }) + "</time> " +
      RS.esc(p.e ? RS.partie.ereignisText(p.e) : p.text) + "</li>").join("") ||
      '<li class="leise">' + RS.esc(RS.t("tisch.protokollLeer")) + "</li>";
    document.getElementById("tisch-rueckgaengig").disabled = !verlauf.length;
    // Brett mit Figuren und Zug-Feld
    RS.partie.zeichnen();
    // Würfel und Clan-Wurf: neue Würfe (auch von anderen im Raum) werden animiert
    if (z.wurf && (!letzterWurf || letzterWurf !== z.wurf.id)) { letzterWurf = z.wurf.id; wuerfelZeigen(z.wurf); }
    if (z.clanWurf && letzterClanWurf !== z.clanWurf.id) { letzterClanWurf = z.clanWurf.id; clanWurfZeigen(); }
  }
  function kartenFach(k, monsterOrte) {
    const karte = RS.karte(k), name = karte ? RS.name(karte) : k, i = monsterOrte.findIndex(o => R.karteVon(o.m) === k), o = i >= 0 ? monsterOrte.splice(i, 1)[0] : null;
    const knopf = '<button type="button" class="platz-karte" data-gross="' + RS.esc(k) + '" title="' + RS.esc(name) + '"><span data-karte-bild="' + RS.esc(k) + '"></span></button>';
    if (!o) return knopf;
    const schrein = o.schrein ? RS.t("partie.schrein", RS.name(RS.D.karten.find(x => x.id === o.schrein)) || o.schrein) : null;   // Komainu auf einem Schrein
    const titel = o.ort ? RS.t("partie.monsterBrett", name, provName(o.ort)) : schrein ? RS.t("partie.monsterBrett", name, schrein) : RS.t("partie.monsterVorrat", name);
    return '<span class="platz-kartenfach">' + knopf + '<small class="platz-ort ' + (o.ort || schrein ? "brett" : "vorrat") + '" title="' + RS.esc(titel) + '">' + RS.esc(o.ort ? provName(o.ort) : schrein || RS.t("partie.vorrat")) + "</small></span>";
  }
  /* Zusatzzeile am Platz während der Partie: Vorrat, Festungen, Geiseln, Karten, Bündnis */
  function partieInfo(id) {
    const sp = z.spiel, p = sp.spieler[id];
    const partner = (sp.buendnisse.find(b => b.includes(id)) || []).find(x => x !== id);
    const geiseln = sp.geiseln[id] || [], marker = sp.kriegsmarker[id] || [];
    /* Monster (Daniel 16.10.2026): an der Karte sehen, ob die Figur auf dem Brett steht (Provinz) oder im Vorrat liegt */
    const monsterOrte = Object.keys(sp.provinzen).flatMap(pr => ((sp.provinzen[pr].figuren[id] || {}).monster || []).map(m => ({ m, ort: pr })))
      .concat(Object.entries(sp.schreinMonster || {}).flatMap(([kami, k]) => (k[id] || []).map(m => ({ m, ort: null, schrein: kami }))))
      .concat(p.vorrat.monster.map(m => ({ m, ort: null })));
    return '<div class="platz-partie"><span class="platz-vorrat" title="' + RS.esc(RS.t("partie.vorrat")) + '">' + RS.esc(RS.t("partie.vorrat")) + ": " +
      ["daimyo", "shinto", "bushi"].map(t => '<span class="pb-f">' + RS.partie.figurBild(t) + "<i>" + p.vorrat[t] + "</i></span>").join("") +
      p.vorrat.monster.map(m => RS.partie.figurBild("monster:" + m)).join("") + "</span>" +
      "<span>" + RS.esc(RS.t("partie.festungen")) + ": " + p.festungen + "</span>" +
      (geiseln.length ? '<span class="platz-vorrat">' + RS.esc(RS.t("partie.geiseln")) + ": " + geiseln.map(g => '<span class="pb-fig" style="--clan:' + ((RS.clan((spieler(g.besitzer) || {}).clan) || {}).farbe || "#888") + '">' + RS.partie.figurBild(g.typ) + "</span>").join("") + "</span>" : "") +
      (marker.length ? "<span>" + RS.esc(RS.t("partie.kriegsmarker")) + ": " + marker.map(m => RS.esc(provName(m.provinz)) + " (" + RS.esc(RS.L("jahreszeit", m.jahreszeit)).slice(0, 2) + ")").join(", ") + "</span>" : "") +
      (partner ? '<span class="platz-team" style="--partner:' + ((RS.clan((spieler(partner) || {}).clan) || {}).farbe || "#888") + '">' +
        (RS.clan((spieler(partner) || {}).clan) ? '<img alt="" src="' + RS.esc(RS.clanBild(RS.clan(spieler(partner).clan))) + '">' : "") + RS.esc(RS.t("partie.team", (spieler(partner) || {}).name || partner)) + "</span>" : "") +
      (p.karten.length ? '<span class="platz-karten">' + p.karten.map(k => kartenFach(k, monsterOrte)).join("") + "</span>" : "") +
      kontoHtml(id) + "</div>";
  }

  /* ---------- Würfel (3D) ---------- */
  const SEITE = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };   // [rotateX, rotateY]
  const AUGEN = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const flaechen = () => [["eins", 1], ["sechs", 6], ["zwei", 2], ["fuenf", 5], ["drei", 3], ["vier", 4]].map(([k, n]) =>
    '<div class="w-seite w-' + k + '">' + Array.from({ length: 9 }, (_, i) => '<i class="' + (AUGEN[n].includes(i + 1) ? "auge" : "") + '"></i>').join("") + "</div>").join("");
  let drehungen = [];
  function wuerfelZeigen(wurf) {
    const feld = document.getElementById("tisch-wuerfel-feld");
    if (feld.children.length !== wurf.werte.length) {
      feld.innerHTML = wurf.werte.map(() => '<div class="w-szene"><div class="w-wuerfel">' + flaechen() + "</div></div>").join("");
      drehungen = wurf.werte.map(() => [0, 0]);
    }
    const ruhig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    [...feld.querySelectorAll(".w-wuerfel")].forEach((w, i) => {
      const [x, y] = SEITE[wurf.werte[i]];
      // ein paar ganze Umdrehungen dazu, damit er sichtbar rollt
      const d = drehungen[i]; const runden = ruhig ? 0 : 2 + i;
      d[0] = Math.ceil(d[0] / 360) * 360 + runden * 360 + x; d[1] = Math.ceil(d[1] / 360) * 360 + runden * 360 + y;
      w.style.transform = "rotateX(" + d[0] + "deg) rotateY(" + d[1] + "deg)";
    });
    document.getElementById("tisch-wuerfel-text").textContent = RS.t("tisch.gewuerfelt", wurf.von, wurf.werte.join(" + ") + (wurf.werte.length > 1 ? " = " + wurf.werte.reduce((a, b) => a + b, 0) : ""));
  }
  function wuerfeln() {
    const n = Number(document.getElementById("tisch-wuerfel-zahl").value) || 1;
    const werte = Array.from(crypto.getRandomValues(new Uint32Array(n)), x => 1 + (x % 6));
    aendern(RS.t("tisch.logWurf", werte.join(", ")), () => { z.wurf = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), werte, von: ich() }; });
  }

  /* ---------- Clans auswürfeln (animiert) ---------- */
  function clansWuerfeln() {
    if (z.spiel) return;
    const pool = clanPool().map(c => c.id);
    if (pool.length < z.spieler.length) return RS.toast(RS.t("tisch.zuWenigClans", pool.length, z.spieler.length));
    const zufall = crypto.getRandomValues(new Uint32Array(pool.length));
    const gemischt = pool.map((id, i) => [zufall[i], id]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    aendern(RS.t("tisch.logClans"), () => {
      z.spieler.forEach((s, i) => (s.clan = gemischt[i]));
      z.clanWurf = { id: Date.now().toString(36) };
    });                                  // die Animation startet beim Zeichnen (auch bei den anderen im Raum)
  }
  function clanWurfZeigen() {
    letzterClanWurf = z.clanWurf && z.clanWurf.id;
    const pool = RS.alleClans();
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.querySelectorAll("#tisch-plaetze .platz").forEach((el, i) => {
      const bild = el.querySelector(".platz-clan"), ende = bild.innerHTML;
      bild.classList.add("rollt");
      let k = 0;
      const t = setInterval(() => { const c = pool[(k++ + i) % pool.length]; bild.innerHTML = '<img alt="" src="' + RS.esc(RS.clanBild(c)) + '">'; }, 80);
      setTimeout(() => { clearInterval(t); bild.innerHTML = ende; bild.classList.remove("rollt"); bild.classList.add("gelandet");
        setTimeout(() => bild.classList.remove("gelandet"), 500); }, 900 + i * 260);
    });
  }

  /* ---------- Live-Raum ---------- */
  function liveUebernehmen(daten) {
    if (!daten || !Array.isArray(daten.spieler)) return;
    // Stand einer älteren Seite (ohne Motor) ersetzt keine laufende Partie
    if (daten.format !== FORMAT && z.spiel) return RS.toast(RS.t("partie.alteFassung"));
    if (document.activeElement && document.activeElement.classList.contains("platz-name")) { setTimeout(() => liveUebernehmen(daten), 400); return; }
    verlauf.push(JSON.stringify(z));
    RS.eigeneClans.uebernehmen(daten.eigeneClans);
    z = auffrischen(Object.assign({}, daten)); delete z.eigeneClans; sichern(true); zeichnen();
  }

  RS.ansichtTisch = {
    start() {
      laden();
      raum = RS.Raum("tisch", { ansicht: "tisch", knopfId: "tisch-live", titelText: "live.titelTisch",
        zustand: () => Object.assign(JSON.parse(JSON.stringify(z)), { eigeneClans: RS.eigeneClans.alle().filter(c => z.spieler.some(s => s.clan === c.id)) }),
        uebernehmen: liveUebernehmen, ueberholt: () => RS.toast(RS.t("partie.ueberholt")), zustandGeaendert: () => zeichnen() });
      RS.liveTisch = raum;
      // entwurf: Marsch-Plan für alle sichtbar (Live), ohne Rückgängig-Schritt und ohne Protokoll – erst „Bestätigen" ist ein Zug
      RS.partie.start({ stand: () => z, zug, starten, platz: platzUebernehmen, setzen: (feld, wert) => aendern("", () => { z[feld] = wert; }),
        entwurf: e => { if (liveSperre()) return zeichnen(); const am = z.spiel && R.amZug(z.spiel);
          if (am && !darfLive(am.spieler)) { RS.toast(RS.t("partie.nichtDeinPlatz")); return zeichnen(); }   // Marsch-Entwurf nur vom Besitzer
          z.entwurf = e; sichern(); zeichnen(); } });
      document.getElementById("tisch-live").addEventListener("click", () => raum.oeffnen());
      const zahl = document.getElementById("tisch-zahl");
      zahl.innerHTML = [2, 3, 4, 5, 6, 7, 8].map(n => '<option value="' + n + '">' + n + "</option>").join("");
      zahl.addEventListener("change", ev => {
        if (z.spiel) return;
        const n = Number(ev.target.value);
        aendern(RS.t("tisch.logZahl", n), () => {
          while (z.spieler.length < n) { const s = neuerSpieler(z.spieler.length); z.spieler.push(s); z.ehre.push(s.id); }
          while (z.spieler.length > n) { const s = z.spieler.pop(); z.ehre = z.ehre.filter(id => id !== s.id); }
        });
      });
      document.getElementById("tisch-boxen").addEventListener("change", ev => {
        if (ev.target.type === "checkbox" && !z.spiel) aendern("", () => { z.boxen[ev.target.value] = ev.target.checked; });
      });
      const plaetze = document.getElementById("tisch-plaetze");
      plaetze.addEventListener("click", ev => {
        const g = ev.target.closest("[data-gross]"); if (g) return RS.grossAnsicht(g.dataset.gross);
        const k = ev.target.closest("[data-tun]"); if (!k || !z.spiel || z.spiel.profil !== "mitzaehlen") return;
        const s = spieler(ev.target.closest(".platz").dataset.spieler), d = k.dataset.tun === "plus" ? 1 : -1;
        zug({ art: "korrektur", spieler: s.id, feld: k.dataset.feld, um: d * (ev.shiftKey ? 5 : 1) });
      });
      plaetze.addEventListener("change", ev => {
        const f = ev.target.dataset.feld; if (!f) return;
        const s = spieler(ev.target.closest(".platz").dataset.spieler), wert = ev.target.value;
        if (f === "name") return aendern("", () => { s.name = wert.trim().slice(0, 24) || s.name; });
        if (f === "clan" && !z.spiel) return aendern(RS.t("tisch.logClan", s.name, clanName(wert)), () => { s.clan = wert || null; });
        if (f === "art") return aendern(RS.t("tisch.logArt", s.name, RS.t("tisch.art." + wert)), () => { s.art = wert; });
        if (f === "stufe") return aendern("", () => { s.stufe = wert; });
      });
      document.getElementById("tisch-ehre-liste").addEventListener("click", ev => {
        const k = ev.target.closest("[data-ehre]"); if (!k || !z.spiel || z.spiel.profil !== "mitzaehlen") return;
        zug({ art: "korrektur", spieler: ev.target.closest("li").dataset.spieler, feld: "ehre", um: k.dataset.ehre === "hoch" ? 1 : -1 });
      });
      document.getElementById("tisch-wuerfeln").addEventListener("click", wuerfeln);
      const bd = document.getElementById("brett-dialog");
      document.getElementById("tisch-brett-gross").addEventListener("click", () => bd.showModal());
      bd.addEventListener("click", ev => { if (ev.target === bd || ev.target.closest("[data-schliessen]")) bd.close(); });
      document.getElementById("tisch-schreine").addEventListener("change", ev => {
        const i = Number(ev.target.dataset.schrein); if (Number.isNaN(i) || z.spiel) return;
        const id = ev.target.value || null;
        aendern(RS.t("tisch.logSchrein", i + 1, id ? RS.name(RS.D.karten.find(k => k.id === id)) : "—"), () => { z.kami[i] = id; });
      });
      /* Schreine umsortieren: Ziehen und Ablegen oder die Pfeile; die Reihenfolge ist die Auswertung im Kami-Zug */
      const schreinSchieben = (von, nach) => {
        if (z.spiel || von === nach || nach < 0 || nach >= z.kami.length) return;
        aendern(RS.t("tisch.logSchreinSchieben", von + 1, nach + 1), () => { const [k] = z.kami.splice(von, 1); z.kami.splice(nach, 0, k); });
      };
      const sl = document.getElementById("tisch-schreine");
      sl.addEventListener("click", ev => { const b = ev.target.closest("[data-schrein-schieben]"); if (!b) return; const [i, r] = b.dataset.schreinSchieben.split(":").map(Number); schreinSchieben(i, i + r); });
      sl.addEventListener("dragstart", ev => { const d = ev.target.closest("[data-schrein-platz]"); if (!d || z.spiel) return; ev.dataTransfer.setData("text/plain", d.dataset.schreinPlatz); ev.dataTransfer.effectAllowed = "move"; d.classList.add("zieht"); });
      sl.addEventListener("dragend", () => sl.querySelectorAll(".zieht, .ziel").forEach(e => e.classList.remove("zieht", "ziel")));
      sl.addEventListener("dragover", ev => { const d = ev.target.closest("[data-schrein-platz]"); if (!d || z.spiel) return; ev.preventDefault(); sl.querySelectorAll(".ziel").forEach(e => e !== d && e.classList.remove("ziel")); d.classList.add("ziel"); });
      sl.addEventListener("drop", ev => { const d = ev.target.closest("[data-schrein-platz]"); if (!d || z.spiel) return; ev.preventDefault(); schreinSchieben(Number(ev.dataTransfer.getData("text/plain")), Number(d.dataset.schreinPlatz)); });
      document.getElementById("tisch-schreine-losen").addEventListener("click", () => {
        if (z.spiel) return;
        const gezogen = zufallsReihe(KAMI).slice(0, 4);
        aendern(RS.t("tisch.logSchreine", gezogen.map(id => RS.name(RS.D.karten.find(k => k.id === id))).join(", ")), () => { z.kami = gezogen; });
      });
      document.getElementById("tisch-set").addEventListener("change", ev => {
        if (z.spiel) return;
        const set = setBilden(ev.target.value);
        aendern(RS.t("tisch.logSet", set ? set.name : "—"), () => { z.set = set; });
      });
      document.getElementById("tisch-set-oeffnen").addEventListener("click", () => { location.hash = "sets"; });
      document.getElementById("tisch-clans-wuerfeln").addEventListener("click", clansWuerfeln);
      document.getElementById("tisch-rueckgaengig").addEventListener("click", () => {
        if (!verlauf.length) return;
        // Aufgedeckte Gebote lassen sich nicht zurücknehmen (Plan Krieg/Figuren/Punkte, Frage-Agent 2): wer sie gesehen hat, könnte neu bieten
        const alt = JSON.parse(verlauf[verlauf.length - 1]), ak = alt.spiel && alt.spiel.krieg, jk = z.spiel && z.spiel.krieg;
        if (ak && ak.schlacht && ak.schlacht.schritt === "bieten" && Object.keys(ak.schlacht.gebote).length &&
          (!jk || jk.i > ak.i || (jk.schlacht && jk.schlacht.schritt !== "bieten") || z.spiel.jahreszeit > alt.spiel.jahreszeit)) return RS.toast(RS.t("partie.keinZurueck"));
        const besitz = Object.fromEntries(z.spieler.map(p => [p.id, { b: p.besitzer, n: p.name }]));   // Platz-Besitz ist kein Spielzug
        z = auffrischen(JSON.parse(verlauf.pop()));
        z.spieler.forEach(p => { const v = besitz[p.id]; if (!v) return; if (v.b) { p.besitzer = v.b; p.name = v.n; } else delete p.besitzer; });
        protokoll({ t: Date.now(), e: { art: "rueckgaengig", wer: ich() } });   // für alle im Raum sichtbar
        sichern(); zeichnen();
      });
      document.getElementById("tisch-neu").addEventListener("click", () => {
        const n = z.spieler.length, boxen = z.boxen, profil = z.profil;
        aendern(RS.t("tisch.logNeu"), () => { const neu = neuesSpiel(n); neu.boxen = boxen; neu.profil = profil; z = neu; });
        RS.toast(RS.t("tisch.neuToast"), { text: RS.t("rueckgaengig"), tun: () => document.getElementById("tisch-rueckgaengig").click() });
      });
      RS.hoeren("sprache", () => { zeichnen(); RS.partie.neuZeichnen(); });
      RS.hoeren("clans", zeichnen);
      letzterWurf = z.wurf && z.wurf.id; letzterClanWurf = z.clanWurf ? z.clanWurf.id : "";
      zeichnen();
      if (z.wurf) wuerfelZeigen(z.wurf);
      raum.zeichnen();
    }
  };
})(window.RS);
