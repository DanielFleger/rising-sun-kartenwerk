/* Regel-Motor, Kern (Stufe 2 – Plan recherche/2026-10-11_spiel-plan.md, recherche/2026-10-12_krieg-figuren-punkte-plan.md).
   Ohne Bildschirm: anwenden(stand, zug) -> { stand, ereignisse }. Der alte Stand wird nie verändert.
   Zufall nur aus dem Startwert im Stand (kein Math.random, kein Datum) – gleiche Züge ergeben immer denselben Stand.
   Läuft in der Seite (window.RS_REGELN) und in Node (module.exports) für die Prüfprogramme.
   Seitenzahlen = offizielles Regelheft (quellen/regeln/rulebook.txt). Gebaut: Aufbau, Jahreszeit, Teezeremonie, Politik,
   Kami, Krieg, Winterwertung, Monster als Figuren, feste Stärke-Wirkungen der Karten, Clan-Fähigkeiten (Regelheft S. 26,
   Dynasty-Regeln; Plan recherche/2026-10-12_clan-faehigkeiten-plan.md). Noch nicht: übrige Kartenwirkungen, Fuchs, FAQ-Zeitregeln. */
(function (ziel, fabrik) {
  if (typeof module === "object" && module.exports) module.exports = fabrik();
  else ziel.RS_REGELN = fabrik();
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  // Ablauf je Jahreszeit (S. 10): Vorbereitung, Teezeremonie, Politische Phase, Kriegsphase; Aufräumen beim Weitergehen
  const PHASEN = ["aufbau", "tee", "politik", "krieg"];
  const JAHRESZEITEN = ["fruehling", "sommer", "herbst"];
  // S. 4/8: je Clan 1 Daimyo, 3 Shinto, 6 Bushi und 4 Festungen; Monster kommen über Karten dazu (S. 7)
  const FIGUREN = { daimyo: 1, shinto: 3, bushi: 6 }, FESTUNGEN = 4;
  const GRUND = ["daimyo", "shinto", "bushi"];
  const MONSTER_ARTEN = ["monster", "gluecksgott"];
  // S. 3: 10 Mandat-Plättchen, 5 Arten. Belegt sind 2× Verrat (Rezension); "2 je Art" ist gerechnet – am echten Spiel nachzählen
  const MANDATE = ["rekrutieren", "marschieren", "ausbilden", "ernten", "verraten"];
  const MANDAT_STAPEL = MANDATE.reduce((a, m) => a.concat([m, m]), []);
  // Politische Leiste (S. 12): 3 Mandate, Kami, 2 Mandate, Kami, 2 Mandate, Kami, dann Krieg
  const LEISTE = ["m", "m", "m", "k", "m", "m", "k", "m", "m", "k"];
  // Kami mit eigener Entscheidung des Gewinners (S. 19); die übrigen wirken sofort
  const KAMI_WAHL = ["fujin", "raijin", "ryujin"];
  // Kriegsvorteile von links nach rechts (S. 22–23)
  const VORTEILE = ["seppuku", "geisel", "ronin", "dichter"];
  // Winterwertung (S. 25): Kriegsmarker je Jahreszeit; Bonus für verschiedene Provinzen
  const MARKER_SP = { fruehling: 1, sommer: 2, herbst: 3 };
  // Regelprofil "mitzaehlen" (echtes Brett): nur Korrekturen und "weiter" – der Motor lehnt nichts ab, was am Brett geschah
  const NUR_MITZAEHLEN = ["phase_weiter", "korrektur", "figur_korrektur", "festung_korrektur", "geisel_korrektur", "schreine_losen", "buendnis_wunsch"];
  // Monster, die „als Daimyo zählen" (Kartentext): immun gegen Geisel und Verrat wie ein Daimyo (S. 6)
  const WIE_DAIMYO = ["yurei", "fukurokuju"];
  // Feste Monster-Stärken laut Kartentext; bedingte Stärken stehen in figurStaerke
  const MONSTER_STAERKE = { "river-dragon": 5, daikaiju: 5, "earth-dragon": 3, "fire-dragon": 3, "nure-onna": 2, yurei: 2 };

  /* ---------- Zufall aus Startwert (mulberry32, Zustand ist eine Zahl im Stand) ---------- */
  function zufall(stand) {
    let t = (stand.zufall = (stand.zufall + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function mischen(s, liste) {
    for (let i = liste.length - 1; i > 0; i--) { const j = Math.floor(zufall(s) * (i + 1)); [liste[i], liste[j]] = [liste[j], liste[i]]; }
    return liste;
  }
  const kopie = x => JSON.parse(JSON.stringify(x));
  const fehler = text => { throw new Error(text); };

  /* ---------- Prüfsumme über den ganzen Stand (FNV-1a über JSON mit sortierten Schlüsseln) ---------- */
  function sortiert(x) {
    if (Array.isArray(x)) return x.map(sortiert);
    if (x && typeof x === "object") return Object.keys(x).sort().reduce((o, k) => (o[k] = sortiert(x[k]), o), {});
    return x;
  }
  function pruefsumme(stand) {
    const s = JSON.stringify(sortiert(stand));
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, "0");
  }

  /* ---------- Brett als Netz: Land und See, jede Verbindung gilt in beide Richtungen ---------- */
  function netz(brett) {
    const n = {};
    brett.provinzen.forEach(p => (n[p.id] = { land: new Set(), see: new Set() }));
    const dazu = (art, a, b) => { if (n[a]) n[a][art].add(b); if (n[b]) n[b][art].add(a); };
    (brett.land || []).forEach(([a, b]) => dazu("land", a, b));
    (brett.see || []).forEach(([a, b]) => dazu("see", a, b));
    return n;
  }
  /* Prüfung: unbekannte Provinzen, eine Richtung fehlt, nicht erreichbar – liefert Fehlertexte mit Provinzname */
  function brettPruefen(brett, netzVorgabe) {
    const fehlerListe = [], ids = new Set(brett.provinzen.map(p => p.id));
    [...(brett.land || []), ...(brett.see || [])].forEach(([a, b]) => {
      if (!ids.has(a)) fehlerListe.push("unbekannte Provinz: " + a);
      if (!ids.has(b)) fehlerListe.push("unbekannte Provinz: " + b);
    });
    const n = netzVorgabe || netz(brett);
    Object.entries(n).forEach(([a, v]) => ["land", "see"].forEach(art => v[art].forEach(b => {
      if (!n[b] || !n[b][art].has(a)) fehlerListe.push("Verbindung nur in eine Richtung: " + a + " -> " + b + " (" + art + ")");
    })));
    const start = brett.provinzen[0].id, gesehen = new Set([start]), offen = [start];
    while (offen.length) { const a = offen.pop(); [...n[a].land, ...n[a].see].forEach(b => { if (!gesehen.has(b)) { gesehen.add(b); offen.push(b); } }); }
    ids.forEach(id => { if (!gesehen.has(id)) fehlerListe.push("nicht erreichbar: " + id); });
    return fehlerListe;
  }

  /* ---------- Neues Spiel mit Aufbau (S. 8–9) ----------
     spieler: [{id, clan}] in Sitzreihenfolge im Uhrzeigersinn ("links" = nächster in der Liste).
     clans:   { clanId: { heimat, rang, einkommen } } aus daten/entwurf/clanwerte.json (Quellen dort).
     karten:  optional { fruehling: [{id, kosten, art}], sommer: [...], herbst: [...] } = die Jahreszeit-Stapel (S. 9). */
  function neuesSpiel({ spieler, startwert, brett, kami, clans, karten, profil }) {
    if (!Array.isArray(spieler) || spieler.length < 2) fehler("mindestens 2 Spieler");
    clans = clans || {};
    const n = netz(brett), kartenArt = {};
    Object.values(karten || {}).forEach(liste => (liste || []).forEach(k => { if (k && k.id) kartenArt[k.id] = k.art || null; }));
    const s = {
      version: 2, profil: profil === "mitzaehlen" ? "mitzaehlen" : "regeln", zufall: (startwert >>> 0) || 1, jahreszeit: 0, phase: 0, zug: 0,
      sitz: spieler.map(x => x.id), spieler: {}, ehre: [],
      kami: (kami || []).slice(0, 4), schreine: {},
      kriegsprovinzen: [], kriegsmarker: {}, krieg: null, buendnisse: [], wuensche: {}, geiseln: {}, wertung: null,
      nachbarn: Object.fromEntries(Object.entries(n).map(([id, v]) => [id, { land: [...v.land].sort(), see: [...v.see].sort() }])),
      ernte: Object.fromEntries(brett.provinzen.map(p => [p.id, Object.assign({}, p.ernte || {})])),
      provinzen: Object.fromEntries(brett.provinzen.map(p => [p.id, { figuren: {}, festungen: {} }])),
      jahreszeitKarten: kopie(karten || {}), kartenArt, auslage: [],
      politik: { stapel: [], ausgelegt: [], angesagt: [], am_zug: null, naechster: null, schritt: 0, offen: null }
    };
    spieler.forEach(x => {
      const w = clans[x.clan] || {};
      s.spieler[x.id] = { clan: x.clan || null, dynastie: !!w.dynastie, muenzen: 0, sp: 0, ronin: 0, einkommen: w.einkommen || 0,
        vorrat: Object.assign({ monster: [] }, FIGUREN), festungen: FESTUNGEN, karten: [] };
      if (w.heimat && s.provinzen[w.heimat]) {                  // S. 8 Schritt 7: Daimyo, 1 Bushi und 1 Festung in die Heimat
        beschwoeren(s, x.id, w.heimat, "daimyo");
        beschwoeren(s, x.id, w.heimat, "bushi");
        festungSetzen(s, x.id, w.heimat);
      }
    });
    // Ehrenleiste nach Start-Ehrenrang, niedrigster oben (S. 8); ohne Wert in Sitzreihenfolge ans Ende
    const rang = x => (clans[x.clan] && clans[x.clan].rang) || 1e6;
    s.ehre = spieler.map((x, i) => [rang(x), i, x.id]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(a => a[2]);
    s.politik.stapel = mischen(s, MANDAT_STAPEL.slice());       // S. 9 Schritt 12
    return s;
  }

  /* Ältere Spielstände (Fassung 1, vor Monstern und Krieg) auf Fassung 2 heben – beim Laden und beim Empfang im Live-Raum.
     Ein Krieg, der in Fassung 1 am echten Brett lief, gilt als erledigt. */
  function aufwerten(alt) {
    const s = kopie(alt);
    if ((s.version || 1) >= 2) return s;
    s.sitz.forEach(id => { const v = s.spieler[id].vorrat; if (!Array.isArray(v.monster)) v.monster = []; });
    Object.values(s.provinzen).forEach(p => Object.values(p.figuren).forEach(f => { if (!Array.isArray(f.monster)) f.monster = []; }));
    s.kriegsmarker = s.kriegsmarker || {}; s.wertung = s.wertung || null; s.wuensche = s.wuensche || {}; s.kartenArt = s.kartenArt || {};
    Object.values(s.jahreszeitKarten || {}).forEach(l => (l || []).forEach(k => { if (k && k.art) s.kartenArt[k.id] = k.art; }));
    if (s.krieg === undefined) s.krieg = PHASEN[s.phase] === "krieg" ? { i: s.kriegsprovinzen.length, schlacht: null, fertig: true } : null;
    if (!Array.isArray(s.politik.angesagt)) s.politik.angesagt = s.politik.ausgelegt.slice();
    s.version = 2;
    return s;
  }

  /* ---------- Figuren: Grundfiguren als Anzahl, Monster als Liste ihrer Kennungen (Typ "monster:<id>") ---------- */
  const leer = () => ({ daimyo: 0, shinto: 0, bushi: 0, monster: [] });
  const istMonster = typ => typeof typ === "string" && typ.startsWith("monster:");
  const mId = typ => typ.slice(8);
  const karteVon = mid => String(mid).split("#")[0];               // zweites Stück derselben Karte heißt "<id>#2"
  const typGueltig = typ => GRUND.includes(typ) || istMonster(typ);
  const wieDaimyo = typ => typ === "daimyo" || (istMonster(typ) && WIE_DAIMYO.includes(karteVon(mId(typ))));
  function hat(f, typ) { return !!f && (istMonster(typ) ? (f.monster || []).includes(mId(typ)) : f[typ] > 0); }
  function rein(f, typ) { if (istMonster(typ)) (f.monster || (f.monster = [])).push(mId(typ)); else f[typ]++; }
  function raus(f, typ) { if (istMonster(typ)) f.monster.splice(f.monster.indexOf(mId(typ)), 1); else f[typ]--; }
  const anzahl = f => f ? f.daimyo + f.shinto + f.bushi + (f.monster || []).length : 0;
  function typenIn(f) {                                          // jede einzelne Figur als Typ
    if (!f) return [];
    const l = [];
    GRUND.forEach(t => { for (let i = 0; i < f[t]; i++) l.push(t); });
    (f.monster || []).forEach(m => l.push("monster:" + m));
    return l;
  }
  /* ---------- Clans (Regelheft S. 26, Dynasty-Regeln S. 2) ---------- */
  const istClan = (s, id, c) => !!s.spieler[id] && s.spieler[id].clan === c;
  /* Mond: nie mehr als 2 Mond-Figuren in einer Provinz, höchstens 2 auf allen Schreinen (auch nicht kurz, FAQ 2.0) – beim
     Mitzählen am echten Brett wird nichts abgelehnt */
  function mondGrenze(s, id, provinz) {
    if (!istClan(s, id, "mond") || s.profil === "mitzaehlen") return;
    if (anzahl(s.provinzen[provinz].figuren[id]) > 2) fehler("Mond: höchstens 2 Figuren in einer Provinz (" + provinz + ")");
  }
  const mondPlatz = (s, id, provinz) => !istClan(s, id, "mond") || anzahl(s.provinzen[provinz].figuren[id]) < 2;
  /* Monster auf Schreinen (nur Komainu): s.schreinMonster[kami][spieler] = [Monster-Ids]; zählt dort wie ein Shinto */
  const schreinMonster = (s, kami, id) => ((s.schreinMonster || {})[kami] || {})[id] || [];
  const istKomainu = typ => istMonster(typ) && mId(typ).split("#")[0] === "komainu";
  const schreinFiguren = (s, id) => Object.values(s.schreine).reduce((n, sch) => n + (sch[id] || 0), 0) +
    Object.keys(s.schreinMonster || {}).reduce((n, kami) => n + schreinMonster(s, kami, id).length, 0);
  /* Bonsai: alles Gekaufte (Karte, Festung) kostet höchstens 1, ein Rabatt gilt danach (S. 26) – einzige Preis-Stelle */
  function preisFuer(s, id, kosten, rabatt) {
    let preis = kosten | 0;
    if (istClan(s, id, "bonsai")) preis = Math.min(preis, 1);
    return Math.max(0, preis - (rabatt || 0));
  }
  const festungsPreis = (s, id) => preisFuer(s, id, 3, 0);
  function beschwoeren(s, id, provinz, typ) {
    const v = s.spieler[id].vorrat;
    if (!typGueltig(typ)) fehler("unbekannte Figur: " + typ);
    if (!hat(v, typ)) fehler("kein " + typ + " im Vorrat");
    if (!s.provinzen[provinz]) fehler("unbekannte Provinz: " + provinz);
    const f = s.provinzen[provinz].figuren[id] || (s.provinzen[provinz].figuren[id] = leer());
    raus(v, typ); rein(f, typ);
    mondGrenze(s, id, provinz);
  }
  function zumSchrein(s, id, kami, provinz) {                  // Shinto direkt aus dem Vorrat auf einen Schrein (S. 14)
    if (!s.kami.includes(kami)) fehler("Schrein liegt nicht aus: " + kami);
    if (!(s.spieler[id].vorrat.shinto > 0)) fehler("kein shinto im Vorrat");
    if (istClan(s, id, "mond") && s.profil !== "mitzaehlen") {  // Mond: höchstens 2 auf allen Schreinen; kein Umweg über eine volle Provinz
      if (schreinFiguren(s, id) >= 2) fehler("Mond: höchstens 2 Figuren auf allen Schreinen");
      if (provinz && !mondPlatz(s, id, provinz)) fehler("Mond: in " + provinz + " stehen schon 2 Mond-Figuren");
    }
    s.spieler[id].vorrat.shinto--;
    const sch = s.schreine[kami] || (s.schreine[kami] = {});
    sch[id] = (sch[id] || 0) + 1;
  }
  function monsterZumSchrein(s, id, kami, typ) {               // Komainu aus dem Vorrat auf einen Schrein
    if (!istKomainu(typ)) fehler("nur Komainu (zählt als Shinto) darf als Monster auf einen Schrein");
    if (!s.kami.includes(kami)) fehler("Schrein liegt nicht aus: " + kami);
    if (!hat(s.spieler[id].vorrat, typ)) fehler("kein " + typ + " im Vorrat");
    if (istClan(s, id, "mond") && s.profil !== "mitzaehlen" && schreinFiguren(s, id) >= 2) fehler("Mond: höchstens 2 Figuren auf allen Schreinen");
    raus(s.spieler[id].vorrat, typ);
    const m = (s.schreinMonster = s.schreinMonster || {}), k = (m[kami] = m[kami] || {});
    (k[id] = k[id] || []).push(mId(typ));
  }
  function ausProvinz(s, id, provinz, typ) {                    // Figur vom Brett nehmen (ohne Ziel)
    const f = s.provinzen[provinz] && s.provinzen[provinz].figuren[id];
    if (!hat(f, typ)) fehler("kein " + typ + " von " + id + " in " + provinz);
    raus(f, typ);
    if (!anzahl(f)) delete s.provinzen[provinz].figuren[id];
  }
  function wegnehmen(s, id, provinz, typ) { ausProvinz(s, id, provinz, typ); rein(s.spieler[id].vorrat, typ); }   // zurück in den Vorrat
  /* Bewegen: Nachbarprovinz über Grenze oder Seeweg; Libelle in jede Provinz (S. 26); Schildkröte zieht Festungen wie Figuren */
  function bewegen(s, id, von, nach, typ) {
    const nb = s.nachbarn[von];
    if (!s.provinzen[nach]) fehler("unbekannte Provinz: " + nach);
    if (!istClan(s, id, "libelle") && (!nb || (!nb.land.includes(nach) && !nb.see.includes(nach)))) fehler(von + " und " + nach + " sind nicht benachbart");
    if (typ === "festung") {
      if (!istClan(s, id, "schildkroete")) fehler("nur Schildkröten-Festungen ziehen");
      if (!(s.provinzen[von].festungen[id] > 0)) fehler("keine Festung von " + id + " in " + von);
      if (!--s.provinzen[von].festungen[id]) delete s.provinzen[von].festungen[id];
      s.provinzen[nach].festungen[id] = (s.provinzen[nach].festungen[id] || 0) + 1;
      return;
    }
    ausProvinz(s, id, von, typ);
    rein(s.provinzen[nach].figuren[id] || (s.provinzen[nach].figuren[id] = leer()), typ);
    mondGrenze(s, id, nach);
  }
  function festungSetzen(s, id, provinz) {
    if (!(s.spieler[id].festungen > 0)) fehler("keine Festung mehr im Vorrat");
    if (!s.provinzen[provinz]) fehler("unbekannte Provinz: " + provinz);
    s.spieler[id].festungen--;
    s.provinzen[provinz].festungen[id] = (s.provinzen[provinz].festungen[id] || 0) + 1;
  }
  const festungenAufKarte = (s, id) => Object.values(s.provinzen).reduce((n, p) => n + (p.festungen[id] || 0), 0);
  const links = (s, id) => s.sitz[(s.sitz.indexOf(id) + 1) % s.sitz.length];
  const verbuendet = (s, a, b) => a !== b && s.buendnisse.some(x => x.includes(a) && x.includes(b));
  /* Ehre (S. 8): immer relativ, kein Platz doppelt */
  function ehreAendern(s, id, um) {
    const i = s.ehre.indexOf(id), j = Math.max(0, Math.min(s.ehre.length - 1, i - um));
    s.ehre.splice(i, 1); s.ehre.splice(j, 0, id);
  }
  const hoeher = (s, a, b) => s.ehre.indexOf(a) < s.ehre.indexOf(b);

  /* ---------- Stärke – die einzige Stelle, die sie ausrechnet (Plan: staerke.js) ----------
     Jede Figur 1 (S. 6); feste Kartenwirkungen laut Kartentext. „Niedrigste/höchste Ehre in der Provinz" = unter den Spielern
     mit Figuren dort (Beispiel S. 24). kontext "ernte" für Daikokuten. ort = {provinz} oder {schrein} */
  const kopien = (s, id, karte) => s.spieler[id].karten.filter(k => k === karte).length;
  function niedrigsteEhre(s, id, provinz) { return Object.keys(s.provinzen[provinz].figuren).every(x => !hoeher(s, id, x) || x === id); }
  function hoechsteEhre(s, id, provinz) { return Object.keys(s.provinzen[provinz].figuren).every(x => x === id || hoeher(s, id, x)); }
  /* Mond (Dynasty S. 2): Grundwert 2; „+x“-Karten kommen obendrauf, Karten mit festem Wert und stärkere Glücksgötter gelten nur,
     wenn sie höher sind */
  function figurStaerke(s, id, provinz, typ, kontext) {
    const mond = istClan(s, id, "mond"), basis = mond ? 2 : 1;
    if (typ === "daimyo") return basis + 3 * kopien(s, id, "path-of-the-dragon") + kopien(s, id, "path-of-the-lion");
    if (typ === "bushi") return Math.max(basis, kopien(s, id, "way-of-the-katana") ? 2 : 1);
    if (typ === "shinto") return Math.max(basis, kopien(s, id, "path-of-the-favored") && hoechsteEhre(s, id, provinz) ? 3 : 1);
    return mond ? Math.max(2, monsterStaerke(s, id, provinz, typ, kontext)) : monsterStaerke(s, id, provinz, typ, kontext);
  }
  function monsterStaerke(s, id, provinz, typ, kontext) {
    const k = karteVon(mId(typ));
    if (MONSTER_STAERKE[k]) return MONSTER_STAERKE[k];
    if (k === "oni-of-blood") return niedrigsteEhre(s, id, provinz) ? 4 : 2;
    if (k === "oni-of-skulls") return niedrigsteEhre(s, id, provinz) ? 3 : 1;
    if (k === "bishamon") return Object.entries(s.provinzen[provinz].figuren).some(([x, f]) => x !== id && (f.monster || []).length) ? 4 : 1;
    if (k === "sacred-warrior") return 1 + s.spieler[id].karten.filter(c => s.kartenArt[c] === "tugend").length;
    if (k === "daikokuten") return kontext === "ernte" ? 8 : 1;
    return 1;
  }
  function staerke(s, ort, kontext) {
    const k = {};
    if (ort.provinz) {
      const p = s.provinzen[ort.provinz];
      Object.entries(p.figuren).forEach(([id, f]) => (k[id] = typenIn(f).reduce((n, typ) => n + figurStaerke(s, id, ort.provinz, typ, kontext), 0)));
      Object.entries(p.festungen).forEach(([id, n]) => { if (istClan(s, id, "schildkroete")) k[id] = (k[id] || 0) + n; });   // S. 26: Festung = 1 Stärke
    } else {
      Object.entries(s.schreine[ort.schrein] || {}).forEach(([id, n]) => (k[id] = n * (istClan(s, id, "mond") ? 2 : 1)));
      Object.entries((s.schreinMonster || {})[ort.schrein] || {}).forEach(([id, l]) => (k[id] = (k[id] || 0) + l.length * (istClan(s, id, "mond") ? 2 : 1)));
    }
    return k;
  }
  /* Sonne (Dynasty S. 2): gewinnt sie einen Gleichstand über die Ehre, +1 Münze und +1 SP; jeder gleichauf liegende Gegner
     (auch ein Verbündeter, S. 12) verliert 1 Münze und 1 SP, wenn er sie hat. werte = Stärke bzw. Gebote der Beteiligten */
  function sonneGleichstand(s, werte, sieger, kontext) {
    if (!sieger || !istClan(s, sieger, "sonne")) return [];
    const gegner = Object.keys(werte).filter(id => id !== sieger && werte[id] === werte[sieger]);
    if (!gegner.length) return [];
    const sp = s.spieler[sieger]; sp.muenzen++; sp.sp++;
    gegner.forEach(g => { const o = s.spieler[g]; if (o.muenzen > 0) o.muenzen--; if (o.sp > 0) o.sp--; });
    return [{ art: "sonne", spieler: sieger, gegner, kontext, provinz: arguments[4] || null }];
  }
  /* Wer hat die meiste Stärke? Gleichstand: höhere Ehre (S. 7). Ohne Stärke: niemand */
  function staerkster(s, kraefte) {
    let best = null;
    Object.entries(kraefte).forEach(([id, n]) => {
      if (n <= 0) return;
      if (!best || n > kraefte[best] || (n === kraefte[best] && hoeher(s, id, best))) best = id;
    });
    return best;
  }
  /* Bestand eines Spielers: Vorrat + Brett + Schreine + Geiseln bei anderen – Grundfiguren müssen immer 1/3/6 sein,
     jedes Monster genau einmal vorkommen */
  function figurenGesamt(s, id) {
    const n = leer(), dazu = f => { GRUND.forEach(t => (n[t] += f[t] || 0)); (f.monster || []).forEach(m => n.monster.push(m)); };
    dazu(s.spieler[id].vorrat);
    Object.values(s.provinzen).forEach(p => { if (p.figuren[id]) dazu(p.figuren[id]); });
    Object.values(s.schreine).forEach(sch => (n.shinto += sch[id] || 0));
    Object.keys(s.schreinMonster || {}).forEach(kami => schreinMonster(s, kami, id).forEach(m => n.monster.push(m)));
    Object.values(s.geiseln).forEach(liste => liste.forEach(g => { if (g.besitzer === id) rein(n, g.typ); }));
    n.monster.sort();
    return n;
  }
  /* Was der Spieler am Stapel geheim sieht (S. 13): die obersten 4 – nur für ihn anzeigen */
  function mandatHand(s) {
    const p = s.politik;
    if (PHASEN[s.phase] !== "politik" || p.offen || LEISTE[p.schritt] !== "m") return [];
    return p.stapel.slice(0, 4);
  }
  /* Wer ist gerade gefragt? (für Bildschirm und KI) */
  function amZug(s) {
    const p = s.politik, ph = PHASEN[s.phase];
    if (s.jahreszeit >= JAHRESZEITEN.length) return null;
    if (ph === "krieg" && s.krieg && s.krieg.schlacht) {
      const sch = s.krieg.schlacht;
      if (sch.schritt === "bieten") { const offen = sch.teilnehmer.filter(id => !sch.gebote[id]); return { art: "gebot", spieler: offen[0], offen }; }
      if (sch.schritt === "entschaedigung") return { art: "entschaedigung", spieler: sch.wer, rest: sch.rest };
      return { art: "kriegsvorteil", spieler: sch.wer, vorteil: sch.schritt };
    }
    if (ph !== "politik") return null;
    if (!p.offen) return { art: "mandat_waehlen", spieler: p.am_zug };
    if (p.offen.art === "mandat") return { art: "mandat_ausfuehren", spieler: p.offen.reihe[p.offen.i], mandat: p.offen.mandat, bonus: hatBonus(s, p.offen.reihe[p.offen.i]) };
    return { art: "kami_ausfuehren", spieler: p.offen.gewinner, kami: p.offen.kami };
  }
  const hatBonus = (s, id) => { const o = s.politik.offen; return !!o && o.art === "mandat" && (id === o.wer || verbuendet(s, id, o.wer)); };

  /* ---------- Karten kaufen (Ausbilden S. 16, Ryujin S. 19); Monster/Glücksgott kommt sofort in eine Provinz mit eigener
     Festung (S. 16), ohne Festung auf der Karte in den Vorrat ---------- */
  function alleMonster(s) {
    const l = [];
    s.sitz.forEach(id => { l.push(...s.spieler[id].vorrat.monster); });
    Object.values(s.provinzen).forEach(p => Object.values(p.figuren).forEach(f => l.push(...(f.monster || []))));
    Object.values(s.geiseln).forEach(g => g.forEach(x => { if (istMonster(x.typ)) l.push(mId(x.typ)); }));
    Object.values(s.schreinMonster || {}).forEach(k => Object.values(k).forEach(m => l.push(...m)));
    return l;
  }
  function karteKaufen(s, id, kartenId, rabatt, provinz, schrein) {
    const i = s.auslage.findIndex(k => k.id === kartenId);
    if (i < 0) fehler("Karte liegt nicht aus: " + kartenId);
    const art = s.auslage[i].art || s.kartenArt[kartenId], monster = MONSTER_ARTEN.includes(art);
    if (art === "gluecksgott" && !s.spieler[id].dynastie) fehler("Glücksgötter kaufen nur Dynastie-Clans");          // Dynasty S. 1
    if (art === "monster" && s.spieler[id].dynastie) fehler("Dynastie-Clans kaufen keine normalen Monster");
    // Ziel des Monsters: eigene Festung (Libelle: jede Provinz); Mond nur, wo noch Platz ist – sonst bleibt es im Vorrat (FAQ 2.0)
    const orte = Object.keys(s.provinzen).filter(p => (istClan(s, id, "libelle") || s.provinzen[p].festungen[id]) && mondPlatz(s, id, p));
    if (schrein && kartenId !== "komainu") fehler("nur Komainu (zählt als Shinto) darf beim Kauf auf einen Schrein");
    if (schrein && !s.kami.includes(schrein)) fehler("Schrein liegt nicht aus: " + schrein);
    if (monster && !schrein && orte.length && !orte.includes(provinz)) fehler(provinz ? "Monster nur in eine Provinz mit eigener Festung" : "Provinz für das Monster wählen");
    const preis = preisFuer(s, id, s.auslage[i].kosten, rabatt);
    if (s.spieler[id].muenzen < preis) fehler("zu wenig Münzen für " + kartenId + " (" + preis + ")");
    s.spieler[id].muenzen -= preis;
    const k = s.auslage.splice(i, 1)[0];
    s.spieler[id].karten.push(k.id);
    if (art) s.kartenArt[k.id] = art;
    const ev = { art: "karte", spieler: id, karte: k.id, preis };
    if (monster) {
      const schon = alleMonster(s);
      let mid = k.id, nr = 2;
      while (schon.includes(mid)) mid = k.id + "#" + nr++;
      s.spieler[id].vorrat.monster.push(mid);
      if (schrein) { monsterZumSchrein(s, id, schrein, "monster:" + mid); ev.schrein = schrein; }
      else if (orte.length) { beschwoeren(s, id, provinz, "monster:" + mid); ev.provinz = provinz; }
      ev.monster = mid;
    }
    return ev;
  }

  /* ---------- Die fünf Mandate (S. 14–18): je Spieler ein Aufruf; bonus = Wählender oder sein Verbündeter ---------- */
  const MANDAT = {
    /* Rekrutieren: je eigener Festung 1 Figur dorthin; Bonus 1 weitere an eine eigene Festung.
       aktion: { rufen: [{provinz, typ, schrein?}], bonus: {provinz, typ, schrein?} } – Shinto mit schrein geht auf den Schrein */
    rekrutieren(s, id, a, bonus) {
      const rufen = a.rufen || [], je = {};
      if (a.bonus && !bonus) fehler("Bonus nur für den Wählenden und seinen Verbündeten");
      const alle = a.bonus ? rufen.concat([a.bonus]) : rufen;
      if (istClan(s, id, "libelle")) {                          // Libelle: in jede Provinz, Anzahl = eigene Festungen (S. 26)
        if (rufen.length > festungenAufKarte(s, id)) fehler("Libelle: höchstens " + festungenAufKarte(s, id) + " Figuren (eine je Festung)");
        alle.forEach(r => { if (!s.provinzen[r.provinz]) fehler("unbekannte Provinz: " + r.provinz); });
      } else {
        rufen.forEach(r => (je[r.provinz] = (je[r.provinz] || 0) + 1));
        Object.entries(je).forEach(([prov, n]) => {
          const f = (s.provinzen[prov] && s.provinzen[prov].festungen[id]) || 0;
          if (n > f) fehler(n + " Figuren nach " + prov + ", aber nur " + f + " Festung(en) dort");
        });
        if (a.bonus && !((s.provinzen[a.bonus.provinz] && s.provinzen[a.bonus.provinz].festungen[id]) || 0)) fehler("Bonus-Figur nur an eine eigene Festung");
      }
      return alle.map(r => {
        if (r.schrein) {
          if (istKomainu(r.typ)) { monsterZumSchrein(s, id, r.schrein, r.typ); return { art: "beschworen", spieler: id, typ: r.typ, schrein: r.schrein }; }
          if (r.typ !== "shinto") fehler("nur Shinto dürfen auf einen Schrein");
          zumSchrein(s, id, r.schrein, r.provinz);
          return { art: "beschworen", spieler: id, typ: "shinto", schrein: r.schrein };
        }
        beschwoeren(s, id, r.provinz, r.typ);
        return { art: "beschworen", spieler: id, typ: r.typ, provinz: r.provinz };
      });
    },
    /* Marschieren: jede Figur höchstens einmal in eine Nachbarprovinz; Bonus: für 3 Münzen eine Festung irgendwohin.
       aktion: { zuege: [{von, nach, typ, anzahl?}], festung: provinz } */
    marschieren(s, id, a, bonus) {
      const vorher = {}, genutzt = {}, ev = [];
      Object.keys(s.provinzen).forEach(p => (vorher[p] = Object.assign(kopie(s.provinzen[p].figuren[id] || leer()), { festung: s.provinzen[p].festungen[id] || 0 })));
      const zahl = (f, typ) => istMonster(typ) ? (hat(f, typ) ? 1 : 0) : f[typ] | 0;
      (a.zuege || []).forEach(z => {
        const anz = z.anzahl == null ? 1 : z.anzahl | 0, schl = z.von + "|" + z.typ;
        if (anz < 1 || !(typGueltig(z.typ) || z.typ === "festung")) fehler("ungültiger Zug");
        genutzt[schl] = (genutzt[schl] || 0) + anz;
        if (!vorher[z.von] || genutzt[schl] > zahl(vorher[z.von], z.typ)) fehler("jede Figur darf nur einmal ziehen (" + z.typ + " aus " + z.von + ")");
        for (let i = 0; i < anz; i++) bewegen(s, id, z.von, z.nach, z.typ);
        ev.push({ art: "gezogen", spieler: id, von: z.von, nach: z.nach, typ: z.typ, anzahl: anz });
      });
      if (a.festung) {
        if (!bonus) fehler("Festung bauen nur für den Wählenden und seinen Verbündeten");
        const preis = festungsPreis(s, id);
        if (s.spieler[id].muenzen < preis) fehler("Festung kostet " + preis + " Münzen");
        festungSetzen(s, id, a.festung);
        s.spieler[id].muenzen -= preis;
        ev.push({ art: "festung", spieler: id, provinz: a.festung });
      }
      return ev;
    },
    /* Ausbilden: 1 Karte zum Preis; Bonus 1 Münze billiger. aktion: { karte, provinz (für Monster) } */
    ausbilden(s, id, a, bonus) {
      return a.karte ? [karteKaufen(s, id, a.karte, bonus ? 1 : 0, a.provinz, a.schrein)] : [];
    },
    /* Ernten: jeder 1 Münze; Bonus: Belohnung jeder Provinz, in der man die meiste Stärke hat (Gleichstand: Ehre) */
    ernten(s, id, a, bonus) {
      const p = s.spieler[id], ev = [];
      p.muenzen += 1;
      ev.push({ art: "ernte", spieler: id, muenzen: 1 });
      const sonne = [];
      if (bonus) Object.keys(s.provinzen).forEach(prov => {
        const kr = staerke(s, { provinz: prov }, "ernte"), w = staerkster(s, kr);
        if (w && kr[id] === kr[w] && Object.keys(kr).some(x => x !== w && kr[x] === kr[w]) && istClan(s, w, "sonne")) sonne.push({ kr, w, prov });
        if (w !== id) return;
        const e = s.ernte[prov] || {};
        p.sp += e.sp || 0; p.muenzen += e.muenzen || 0; p.ronin += e.ronin || 0;
        ev.push({ art: "ernte", spieler: id, provinz: prov, sp: e.sp || 0, muenzen: e.muenzen || 0, ronin: e.ronin || 0 });
      });
      /* Sonne (Dynasty-Regeln S. 2: „Whenever the Sun Clan wins a dispute that is tied … in a Province during a Harvest“):
         jede Provinz ist ein eigener Streit -> je gewonnenem Gleichstand einmal. Gruppen-Auslegung Flo/Daniel 17.12.2026; die FAQ 2.0
         („all events of a Mandate … in a single moment“) liest sich auch als „einmal je Mandat“, so war es vorher gebaut. Merker je Provinz, damit dieselbe Provinz nicht doppelt zählt, wenn auch der Verbündete erntet. */
      if (bonus && !ev.some(e => e.provinz)) ev.push({ art: "ernte_nichts", spieler: id });   // Flo: sagen, wenn die Ernte nichts bringt
      const o = s.politik.offen, gezaehlt = o ? (o.sonneProv = o.sonneProv || []) : [];
      sonne.forEach(t => { if (gezaehlt.includes(t.prov)) return; gezaehlt.push(t.prov); ev.push(...sonneGleichstand(s, t.kr, t.w, "ernte", t.prov)); });
      return ev;
    },
    /* Verrat (S. 18): bis zu 2 Figuren von 2 verschiedenen Spielern gegen eigene derselben Art aus dem Vorrat; ein Monster
       ersetzt ein Monster; kein Daimyo (auch nichts, was „als Daimyo zählt"). Bündnisbruch und Ehrverlust beim Wählen.
       aktion: { tausch: [{provinz, gegner, typ, mit?}] } – mit = eigenes Monster aus dem Vorrat, sonst das erste */
    verraten(s, id, a) {
      const t = a.tausch || [];
      if (t.length > 2) fehler("höchstens 2 Figuren");
      if (t.length === 2 && t[0].gegner === t[1].gegner) fehler("die 2 Figuren müssen 2 verschiedenen Spielern gehören");
      return t.map(x => {
        if (x.gegner === id || !s.spieler[x.gegner]) fehler("ungültiger Gegner: " + x.gegner);
        if (wieDaimyo(x.typ)) fehler("Daimyo sind vor Verrat geschützt");
        const eigen = istMonster(x.typ) ? (x.mit || (s.spieler[id].vorrat.monster[0] ? "monster:" + s.spieler[id].vorrat.monster[0] : null)) : x.typ;
        if (!eigen || (istMonster(x.typ) && !istMonster(eigen)) || !hat(s.spieler[id].vorrat, eigen)) fehler("keine passende eigene Figur im Vorrat");
        wegnehmen(s, x.gegner, x.provinz, x.typ);
        beschwoeren(s, id, x.provinz, eigen);                  // gilt nicht als Beschwören im Sinn der Regeln (S. 18), nur Platzwechsel
        return { art: "verrat", spieler: id, gegner: x.gegner, provinz: x.provinz, typ: x.typ, mit: eigen };
      });
    }
  };

  /* ---------- Kami-Zug (S. 19): Schreine von links nach rechts; hält an, wenn der Gewinner etwas wählen muss ---------- */
  function kamiWeiter(s, ab) {
    const ev = [], p = s.politik;
    for (let i = ab; i < s.kami.length; i++) {
      const kami = s.kami[i], krs = staerke(s, { schrein: kami }), wer = staerkster(s, krs);
      if (!wer) continue;                                       // leerer Schrein wird übersprungen
      ev.push({ art: "schrein", kami, gewinner: wer }, ...sonneGleichstand(s, krs, wer, "schrein"));
      if (KAMI_WAHL.includes(kami)) { p.offen = { art: "kami", schrein: i, kami, gewinner: wer }; return ev; }
      const sp = s.spieler[wer];
      if (kami === "amaterasu") ehreAendern(s, wer, s.ehre.length);      // ganz nach oben; zählt schon am nächsten Schrein
      else if (kami === "hachiman") sp.ronin += 2;
      else if (kami === "susanoo") sp.sp += festungenAufKarte(s, wer);
      else if (kami === "tsukuyomi") sp.muenzen += 2;
    }
    p.offen = null;
    p.schritt++;
    return ev.concat(leisteWeiter(s));
  }
  /* Nach einem Schritt: nächster Kami-Zug von selbst, nach dem dritten beginnt der Krieg */
  function leisteWeiter(s) {
    const p = s.politik;
    if (p.schritt >= LEISTE.length) { s.phase = PHASEN.indexOf("krieg"); return [{ art: "phase", jahreszeit: JAHRESZEITEN[s.jahreszeit], phase: "krieg" }].concat(kriegStarten(s)); }
    if (LEISTE[p.schritt] === "k") return [{ art: "kami_zug", nummer: LEISTE.slice(0, p.schritt + 1).filter(x => x === "k").length }].concat(kamiWeiter(s, 0));
    return [];
  }

  /* ---------- Krieg (S. 20–25) ---------- */
  function markerGeben(s, id, provinz) { (s.kriegsmarker[id] = s.kriegsmarker[id] || []).push({ provinz, jahreszeit: JAHRESZEITEN[s.jahreszeit] }); }
  /* Karten „zu Beginn der Kriegsphase“: ohne Wahl rechnet der Motor selbst; mit Wahl (Provinz, Figur) kommt eine Erinnerung,
     die Wirkung macht der Besitzer über die Korrekturen. Reihenfolge: Karten, dann Fuchs, dann Koi-Tausch (Gruppen-Auslegung) */
  const KRIEGSBEGINN_HAND = ["way-of-the-ashigaru", "way-of-the-keiri", "daikaiju", "sunakake-baba"];
  const monsterAufBrett = (s, id, karte) => Object.values(s.provinzen).some(p => ((p.figuren[id] || {}).monster || []).some(m => m.split("#")[0] === karte));
  function kriegsbeginnKarten(s) {
    const ev = [];
    s.sitz.forEach(id => {
      const p = s.spieler[id];
      p.karten.filter(k => k !== "way-of-the-righteous").forEach(k => {
        if (k === "way-of-the-shogun") { p.muenzen += 3; ev.push({ art: "kriegsbeginn", spieler: id, karte: k, muenzen: 3 }); }
        else if (k === "way-of-the-moneylender") { p.muenzen += 5; ev.push({ art: "kriegsbeginn", spieler: id, karte: k, muenzen: 5 }); }
        else if (k === "way-of-the-ronin") { p.ronin += 2; ev.push({ art: "kriegsbeginn", spieler: id, karte: k, ronin: 2 }); }
        else if (k === "way-of-bushido") {                       // je verschiedene Tugend 2 Münzen und 2 SP
          const n = new Set(p.karten.filter(c => s.kartenArt[c] === "tugend")).size;
          p.muenzen += 2 * n; p.sp += 2 * n; ev.push({ art: "kriegsbeginn", spieler: id, karte: k, muenzen: 2 * n, sp: 2 * n });
        } else if (KRIEGSBEGINN_HAND.includes(k) && (k !== "sunakake-baba" || monsterAufBrett(s, id, k))) ev.push({ art: "kriegsbeginn_hand", spieler: id, karte: k });
      });
    });
    // Weg der Rechtschaffenen zuletzt und in Ehren-Reihenfolge: 1 Münze von jedem mit niedrigerer Ehre (wer keine hat, gibt nichts)
    s.ehre.forEach(id => s.spieler[id].karten.filter(k => k === "way-of-the-righteous").forEach(k => {
      const von = s.sitz.filter(o => o !== id && hoeher(s, id, o) && s.spieler[o].muenzen > 0);
      von.forEach(o => s.spieler[o].muenzen--); s.spieler[id].muenzen += von.length;
      ev.push({ art: "kriegsbeginn", spieler: id, karte: k, muenzen: von.length, von });
    }));
    return ev;
  }
  /* Fuchs, Listige Gegenwart: je 1 Bushi aus dem Vorrat in jede Provinz ohne eigene Stärke; Kriegsprovinzen zuerst,
     solange der Vorrat reicht. „darf“ nutzt der Motor immer (Gruppen-Auslegung); Karten mit Wahl (Keiri, Sunakake-Baba) handelt der
     Besitzer danach von Hand ab und kann so einen dieser Bushi treffen – wer das nicht will, nimmt ihn per Korrektur zurück */
  function fuchsGegenwart(s) {
    const ev = [];
    s.sitz.filter(id => istClan(s, id, "fuchs")).forEach(id => {
      const p = s.spieler[id], orte = [];
      s.kriegsprovinzen.concat(Object.keys(s.provinzen).filter(x => !s.kriegsprovinzen.includes(x))).forEach(pr => {
        if (p.vorrat.bushi <= 0 || (staerke(s, { provinz: pr })[id] || 0) > 0) return;
        const f = s.provinzen[pr].figuren[id] = s.provinzen[pr].figuren[id] || { daimyo: 0, shinto: 0, bushi: 0, monster: [] };
        f.bushi++; p.vorrat.bushi--; orte.push(pr);
      });
      if (orte.length) ev.push({ art: "fuchs_gegenwart", spieler: id, provinzen: orte });
    });
    return ev;
  }
  function kriegStarten(s) {
    s.krieg = { i: 0, schlacht: null, fertig: false };
    const ev = kriegsbeginnKarten(s).concat(fuchsGegenwart(s));
    s.sitz.forEach(id => { const p = s.spieler[id];             // Koi: zu Kriegsbeginn alle Ronin gegen Münzen (S. 26)
      if (istClan(s, id, "koi") && p.ronin > 0) { ev.push({ art: "koi_tausch", spieler: id, anzahl: p.ronin }); p.muenzen += p.ronin; p.ronin = 0; } });
    return ev.concat(kriegWeiter(s));
  }
  /* Kriegsfelder in Reihenfolge (S. 21): leer -> Marker weg; einer -> nimmt ihn; nur zwei Verbündete -> größere Stärke;
     sonst Schlacht mit allen, die Stärke haben */
  function kriegWeiter(s) {
    const ev = [], k = s.krieg;
    while (k.i < s.kriegsprovinzen.length) {
      const prov = s.kriegsprovinzen[k.i], kr = staerke(s, { provinz: prov }), nummer = k.i + 1;
      const dabei = s.sitz.filter(id => kr[id] > 0);
      if (!dabei.length) { ev.push({ art: "krieg_leer", provinz: prov, nummer }); k.i++; continue; }
      if (dabei.length === 1 || (dabei.length === 2 && verbuendet(s, dabei[0], dabei[1]))) {
        const w = staerkster(s, kr); markerGeben(s, w, prov);
        ev.push({ art: "krieg_kampflos", provinz: prov, nummer, gewinner: w, verbuendet: dabei.length === 2 }, ...(dabei.length === 2 ? sonneGleichstand(s, kr, w, "krieg") : [])); k.i++; continue;
      }
      k.schlacht = { provinz: prov, nummer, teilnehmer: dabei, gebote: {}, schritt: "bieten", wer: null, getoetet: 0, ronin: {}, sieger: null, rest: 0 };
      ev.push({ art: "schlacht", provinz: prov, nummer, teilnehmer: dabei.slice() });
      return ev;
    }
    k.fertig = true;
    ev.push({ art: "krieg_ende" });
    return ev;
  }
  /* Höchstes Gebot auf einen Vorteil; Gleichstand: höhere Ehre (zum Zeitpunkt der Auswertung – Seppuku kann sie ändern) */
  function vorteilGewinner(s, v) {
    const sch = s.krieg.schlacht; let best = null;
    sch.teilnehmer.forEach(id => {
      const n = sch.gebote[id][v]; if (n <= 0) return;
      if (!best || n > sch.gebote[best][v] || (n === sch.gebote[best][v] && hoeher(s, id, best))) best = id;
    });
    return best;
  }
  function geiselZiele(s, wer) {
    const sch = s.krieg.schlacht, l = [];
    Object.entries(s.provinzen[sch.provinz].figuren).forEach(([id, f]) => { if (id !== wer) typenIn(f).forEach(typ => { if (!wieDaimyo(typ)) l.push({ besitzer: id, typ }); }); });
    return l;
  }
  function aufdecken(s) {
    const sch = s.krieg.schlacht;
    sch.teilnehmer.forEach(id => { s.spieler[id].muenzen -= VORTEILE.reduce((n, v) => n + sch.gebote[id][v], 0); });   // Münzen liegen auf dem Kriegsplättchen
    sch.schritt = "aufgedeckt";
    return [{ art: "gebote_offen", provinz: sch.provinz, gebote: kopie(sch.gebote) }].concat(vorteilWeiter(s, 0));
  }
  /* Seppuku, Geisel, Ronin der Reihe nach; wer gewinnt, darf wählen (oder verzichten). Ohne Möglichkeit wird übersprungen */
  function vorteilWeiter(s, ab) {
    const sch = s.krieg.schlacht, ev = [];
    for (let i = ab; i < 3; i++) {
      const v = VORTEILE[i], w = vorteilGewinner(s, v);
      if (!w) continue;
      ev.push(...sonneGleichstand(s, Object.fromEntries(sch.teilnehmer.map(id => [id, sch.gebote[id][v]])), w, "gebot"));
      const moeglich = v === "seppuku" ? anzahl(s.provinzen[sch.provinz].figuren[w]) > 0 : v === "geisel" ? geiselZiele(s, w).length > 0 : roninWert(s, w) > 0;
      if (!moeglich) { ev.push({ art: "vorteil_leer", vorteil: v, spieler: w }); continue; }
      sch.schritt = v; sch.wer = w;
      ev.push({ art: "vorteil", vorteil: v, spieler: w });
      return ev;
    }
    return ev.concat(ausgang(s));
  }
  const roninWert = (s, id) => istClan(s, id, "koi") ? s.spieler[id].muenzen : s.spieler[id].ronin;   // Koi: Münzen zählen als Ronin
  /* Ausgang (S. 23): größte Stärke (+ angeheuerte Ronin) gewinnt, Gleichstand Ehre, ohne Stärke die höchste Ehre; Verlierer
     sterben, außer Verbündete des Siegers. Dann Dichter und Entschädigung (S. 24) */
  function ausgang(s) {
    const sch = s.krieg.schlacht, prov = sch.provinz, kr = staerke(s, { provinz: prov }), ev = [], kraft = {};
    sch.teilnehmer.forEach(id => (kraft[id] = (kr[id] || 0) + (sch.ronin[id] || 0)));
    const sieger = staerkster(s, kraft) || sch.teilnehmer.slice().sort((a, b) => s.ehre.indexOf(a) - s.ehre.indexOf(b))[0];
    sch.sieger = sieger;
    ev.push(...sonneGleichstand(s, kraft, sieger, "krieg"));
    markerGeben(s, sieger, prov);
    let tote = 0;
    sch.teilnehmer.forEach(id => {
      if (id === sieger || verbuendet(s, id, sieger)) return;
      typenIn(s.provinzen[prov].figuren[id]).forEach(typ => { wegnehmen(s, id, prov, typ); tote++; });
    });
    sch.getoetet += tote;
    ev.push({ art: "schlacht_ausgang", provinz: prov, sieger, kraft, tote });
    const d = vorteilGewinner(s, "dichter");
    if (d) ev.push(...sonneGleichstand(s, Object.fromEntries(sch.teilnehmer.map(id => [id, sch.gebote[id].dichter])), d, "gebot"));
    if (d && sch.getoetet > 0) { s.spieler[d].sp += sch.getoetet; ev.push({ art: "dichter", spieler: d, sp: sch.getoetet }); }
    const verlierer = sch.teilnehmer.filter(id => id !== sieger);
    const topf = VORTEILE.reduce((n, v) => n + sch.gebote[sieger][v], 0);
    const je = Math.floor(topf / verlierer.length), rest = topf - je * verlierer.length;
    verlierer.forEach(id => (s.spieler[id].muenzen += je));
    ev.push({ art: "entschaedigung", sieger, je, rest });
    if (rest > 0) { sch.schritt = "entschaedigung"; sch.wer = sieger; sch.rest = rest; return ev; }
    return ev.concat(schlachtEnde(s));
  }
  function schlachtEnde(s) { s.krieg.schlacht = null; s.krieg.i++; return kriegWeiter(s); }
  /* Winterwertung (S. 25): Kriegsmarker 1/2/3 SP je Jahreszeit; verschiedene Provinzen 3–4 -> 10, 5–6 -> 20, 7–8 -> 30.
     Sieger: meiste SP, Gleichstand höhere Ehre; zwei verbündete Gleichstände teilen den Sieg (Gesamtplan-Frage 4 offen) */
  function wertung(s) {
    const tabelle = {};
    s.sitz.forEach(id => {
      const m = s.kriegsmarker[id] || [], markerSp = m.reduce((n, x) => n + (MARKER_SP[x.jahreszeit] || 0), 0);
      const verschieden = new Set(m.map(x => x.provinz)).size, bonus = verschieden >= 7 ? 30 : verschieden >= 5 ? 20 : verschieden >= 3 ? 10 : 0;
      const vorher = s.spieler[id].sp;
      s.spieler[id].sp += markerSp + bonus;
      tabelle[id] = { vorher, marker: m.length, markerSp, verschieden, bonus, gesamt: s.spieler[id].sp };
    });
    const best = Math.max(...s.sitz.map(id => s.spieler[id].sp));
    const gleich = s.sitz.filter(id => s.spieler[id].sp === best).sort((a, b) => s.ehre.indexOf(a) - s.ehre.indexOf(b));
    const sieger = [gleich[0]].concat(gleich.slice(1).filter(id => verbuendet(s, id, gleich[0])));
    const ev = sieger.length === 1 ? sonneGleichstand(s, Object.fromEntries(gleich.map(id => [id, best])), sieger[0], "ende") : [];
    if (ev.length) gleich.forEach(id => (tabelle[id].gesamt = s.spieler[id].sp));
    s.wertung = { tabelle, sieger };
    return [{ art: "wertung", tabelle: kopie(tabelle), sieger: sieger.slice() }].concat(ev);
  }

  /* ---------- Ablauf-Schritte ---------- */
  /* Jahreszeit vorbereiten (S. 10–11): Kriegsprovinzen = Spielerzahl + 2 aus dem gemischten Stapel der Jahreszeit
     (8 Marker, einer je Provinz) in Reihenfolge der Kriegszahlen; Auslage = Stapel der Jahreszeit;
     Münzen sind nach dem Aufräumen 0 -> Einkommen; Geiseln zurück (+1 Münze je Geisel) */
  function jahreszeitBeginnen(s) {
    if (PHASEN[s.phase] !== "aufbau") fehler("Jahreszeit beginnt nur in der Vorbereitung");
    const stapel = mischen(s, Object.keys(s.provinzen));
    s.kriegsprovinzen = stapel.slice(0, Math.min(stapel.length, s.sitz.length + 2));
    s.auslage = kopie(s.jahreszeitKarten[JAHRESZEITEN[s.jahreszeit]] || []);
    const zurueck = geiselnZurueck(s);
    Object.entries(s.spieler).forEach(([id, p]) => { p.muenzen = p.einkommen + (zurueck[id] || 0); });
    s.buendnisse = []; s.wuensche = {};                         // alte Bündnisse enden (S. 11)
    s.phase = PHASEN.indexOf("tee");
    return [{ art: "jahreszeit", jahreszeit: JAHRESZEITEN[s.jahreszeit], kriegsprovinzen: s.kriegsprovinzen.slice() }];
  }
  function geiselnZurueck(s) {
    const zurueck = {};
    Object.entries(s.geiseln).forEach(([halter, liste]) => {
      liste.forEach(g => { rein(s.spieler[g.besitzer].vorrat, g.typ); zurueck[halter] = (zurueck[halter] || 0) + 1; });
      s.geiseln[halter] = [];
    });
    return zurueck;
  }
  /* Politische Phase beginnen (S. 12): Frühling – höchste Ehre; später – links von dem, der zuletzt ein Mandat gespielt hat */
  function politikBeginnen(s) {
    if (PHASEN[s.phase] !== "tee") fehler("Politische Phase beginnt nach der Teezeremonie");
    const p = s.politik;
    p.am_zug = s.jahreszeit === 0 || !p.naechster ? s.ehre[0] : p.naechster;
    p.schritt = 0; p.offen = null; s.wuensche = {};
    s.phase = PHASEN.indexOf("politik");
    return [{ art: "phase", jahreszeit: JAHRESZEITEN[s.jahreszeit], phase: "politik", am_zug: p.am_zug }];
  }
  /* Aufräumen (S. 25): Münzen und Ronin weg, Shinto von den Schreinen zurück, Mandate neu mischen; dann nächste Jahreszeit,
     nach dem Herbst Winter: Geiseln zurück, Wertung */
  function aufraeumen(s) {
    Object.values(s.spieler).forEach(p => { p.muenzen = 0; p.ronin = 0; });
    Object.values(s.schreine).forEach(sch => Object.entries(sch).forEach(([id, n]) => (s.spieler[id].vorrat.shinto += n)));
    Object.values(s.schreinMonster || {}).forEach(k => Object.entries(k).forEach(([id, l]) => s.spieler[id].vorrat.monster.push(...l)));
    s.schreine = {}; s.schreinMonster = {}; s.krieg = null;
    const p = s.politik;
    p.stapel = mischen(s, p.stapel.concat(p.ausgelegt)); p.ausgelegt = []; p.angesagt = []; p.schritt = 0; p.offen = null;
    s.jahreszeit++; s.phase = 0;
    if (s.jahreszeit >= JAHRESZEITEN.length) { geiselnZurueck(s); return [{ art: "spielende" }].concat(wertung(s)); }
    return [{ art: "phase", jahreszeit: JAHRESZEITEN[s.jahreszeit], phase: "aufbau" }];
  }

  /* ---------- Züge ---------- */
  const laufend = s => PHASEN[s.phase] === "krieg" && s.krieg && s.krieg.schlacht;
  const ZUEGE = {
    /* Ein Knopf "weiter": Vorbereitung -> Tee -> Politik; nach dem Krieg -> Aufräumen -> nächste Jahreszeit */
    phase_weiter(s) {
      if (s.jahreszeit >= JAHRESZEITEN.length) fehler("Spiel ist zu Ende");
      if (s.profil === "mitzaehlen") {                          // nur weiterschalten, wie der bisherige Tisch
        if (s.phase < PHASEN.length - 1) s.phase++; else { s.phase = 0; s.jahreszeit++; }
        if (PHASEN[s.phase] === "tee") s.buendnisse = [];       // alte Bündnisse enden (S. 11)
        if (PHASEN[s.phase] === "politik") s.wuensche = {};
        return [s.jahreszeit >= JAHRESZEITEN.length ? { art: "spielende" } : { art: "phase", jahreszeit: JAHRESZEITEN[s.jahreszeit], phase: PHASEN[s.phase] }];
      }
      const ph = PHASEN[s.phase];
      if (ph === "aufbau") return jahreszeitBeginnen(s);
      if (ph === "tee") return politikBeginnen(s);
      if (ph === "politik") fehler("Politische Phase läuft noch (Schritt " + (s.politik.schritt + 1) + " von " + LEISTE.length + ")");
      if (!s.krieg || !s.krieg.fertig) fehler("Krieg läuft noch (Provinz " + ((s.krieg ? s.krieg.i : 0) + 1) + " von " + s.kriegsprovinzen.length + ")");
      return aufraeumen(s);
    },
    jahreszeit_beginn(s) { return jahreszeitBeginnen(s); },
    /* Teezeremonie (S. 11): jeder wählt freiwillig einen Wunsch-Partner; wünschen sich zwei gegenseitig, steht das Bündnis
       (beide müssen zustimmen, jeder höchstens eines). Ein anderer Wunsch oder partner: null löst ein bestehendes Bündnis. */
    buendnis_wunsch(s, z) {
      if (PHASEN[s.phase] !== "tee") fehler("Bündnisse nur in der Teezeremonie");
      const { spieler, partner } = z;
      if (!s.spieler[spieler]) fehler("unbekannter Spieler: " + spieler);
      if (partner && (!s.spieler[partner] || partner === spieler)) fehler("ungültiger Partner");
      s.wuensche = s.wuensche || {};
      const ev = [], alt = s.buendnisse.findIndex(b => b.includes(spieler));
      if (alt >= 0 && !(partner && s.buendnisse[alt].includes(partner))) {
        const b = s.buendnisse.splice(alt, 1)[0]; ev.push({ art: "buendnis_geloest", a: b[0], b: b[1] });
      }
      if (partner) s.wuensche[spieler] = partner; else delete s.wuensche[spieler];
      ev.push({ art: "wunsch", spieler, partner: partner || null });
      if (partner && s.wuensche[partner] === spieler && !s.buendnisse.some(b => b.includes(spieler) || b.includes(partner))) {
        s.buendnisse.push([partner, spieler]); ev.push({ art: "buendnis", a: partner, b: spieler });
      }
      return ev;
    },
    /* Geschenke: Münzen und Ronin, nur in Teezeremonie und Politik (S. 8, 20, Zusammenfassung S. 28) */
    geben(s, z) {
      if (!["tee", "politik"].includes(PHASEN[s.phase])) fehler("Geben nur in Teezeremonie und Politischer Phase");
      const v = s.spieler[z.von], an = s.spieler[z.an];
      if (!v || !an || z.von === z.an) fehler("ungültige Spieler");
      const m = z.muenzen | 0, r = z.ronin | 0;
      if (m < 0 || r < 0 || m > v.muenzen || r > v.ronin) fehler("so viel hat " + z.von + " nicht");
      v.muenzen -= m; an.muenzen += m; v.ronin -= r; an.ronin += r;
      return [{ art: "geschenk", von: z.von, an: z.an, muenzen: m, ronin: r }];
    },
    /* Mandat wählen (S. 13): eines der obersten 4, die anderen 3 bleiben ungemischt oben */
    mandat_waehlen(s, z) {
      const p = s.politik;
      if (PHASEN[s.phase] !== "politik" || p.offen || LEISTE[p.schritt] !== "m") fehler("jetzt wird kein Mandat gewählt");
      if (z.spieler !== p.am_zug) fehler("am Zug ist " + p.am_zug);
      if (!MANDATE.includes(z.mandat)) fehler("unbekanntes Mandat: " + z.mandat);
      // Lotus (S. 26): eines der 4 verdeckt hinlegen und ein beliebiges Mandat ansagen; alle anderen spielen ein Plättchen offen
      const lotus = istClan(s, z.spieler, "lotus"), plaettchen = lotus ? (z.plaettchen || z.mandat) : z.mandat;
      if (!lotus && z.plaettchen && z.plaettchen !== z.mandat) fehler("nur Lotus darf ein anderes Mandat ansagen");
      const i = p.stapel.slice(0, 4).indexOf(plaettchen);
      if (i < 0) fehler(plaettchen + " liegt nicht unter den obersten 4");
      p.stapel.splice(i, 1);
      p.ausgelegt.push(plaettchen); (p.angesagt = p.angesagt || []).push(z.mandat);
      const wer = z.spieler, rund = [];
      for (let x = links(s, wer); x !== wer; x = links(s, x)) rund.push(x);
      const reihe = z.mandat === "verraten" ? [wer] : z.mandat === "ausbilden" ? [wer].concat(rund) : rund.concat([wer]);
      const ev = [{ art: "mandat", spieler: wer, mandat: z.mandat, verdeckt: lotus }];
      if (z.mandat === "verraten") {                            // S. 18: Bündnis bricht sofort, Ehrverlust nur wenn verbündet
        const b = s.buendnisse.findIndex(x => x.includes(wer));
        if (b >= 0) { s.buendnisse.splice(b, 1); ehreAendern(s, wer, -1); ev.push({ art: "buendnis_gebrochen", spieler: wer }); }
      }
      p.offen = { art: "mandat", mandat: z.mandat, wer, reihe, i: 0 };
      return ev;
    },
    /* Mandat ausführen: der Reihe nach jeder einmal; leere Aktion = verzichten (Ernten wirkt trotzdem) */
    mandat_ausfuehren(s, z) {
      const p = s.politik, o = p.offen;
      if (PHASEN[s.phase] !== "politik" || !o || o.art !== "mandat") fehler("gerade wird kein Mandat ausgeführt");
      const id = o.reihe[o.i];
      if (z.spieler !== id) fehler("am Zug ist " + id);
      const ev = MANDAT[o.mandat](s, id, z.aktion || {}, hatBonus(s, id));
      o.i++;
      if (o.i < o.reihe.length) return ev;
      p.am_zug = p.naechster = links(s, o.wer);                 // Stapel geht nach links (S. 13)
      p.offen = null;
      p.schritt++;
      return ev.concat([{ art: "mandat_ende", mandat: o.mandat }], leisteWeiter(s));
    },
    /* Wahl des Schrein-Gewinners: Fujin {zuege: bis 2× {von, nach, typ}}, Raijin {provinz}, Ryujin {karte, provinz}; leer = verzichten */
    kami_ausfuehren(s, z) {
      const p = s.politik, o = p.offen;
      if (PHASEN[s.phase] !== "politik" || !o || o.art !== "kami") fehler("gerade ist kein Kami-Zug offen");
      if (z.spieler !== o.gewinner) fehler("am Zug ist " + o.gewinner);
      const a = z.aktion || {}, ev = [];
      if (o.kami === "fujin") {
        const zuege = a.zuege || [];
        if (zuege.length > 2) fehler("Fujin: höchstens 2 Bewegungen");
        zuege.forEach(m => { bewegen(s, o.gewinner, m.von, m.nach, m.typ); ev.push({ art: "gezogen", spieler: o.gewinner, von: m.von, nach: m.nach, typ: m.typ, anzahl: 1 }); });
      } else if (o.kami === "raijin" && a.provinz) {
        beschwoeren(s, o.gewinner, a.provinz, "bushi");
        ev.push({ art: "beschworen", spieler: o.gewinner, typ: "bushi", provinz: a.provinz });
      } else if (o.kami === "ryujin" && a.karte) ev.push(karteKaufen(s, o.gewinner, a.karte, 0, a.provinz, a.schrein));
      return ev.concat(kamiWeiter(s, o.schrein + 1));
    },
    /* Krieg: geheimes Gebot (S. 22) – Münzen auf Seppuku, Geisel, Ronin, Dichter; aufgedeckt wird, wenn alle geboten haben.
       Das Ereignis nennt keine Beträge (geheim bis zum Aufdecken) */
    gebot(s, z) {
      const sch = laufend(s) ? s.krieg.schlacht : null;
      if (!sch || sch.schritt !== "bieten") fehler("gerade wird nicht geboten");
      if (!sch.teilnehmer.includes(z.spieler)) fehler("nicht an dieser Schlacht beteiligt");
      if (sch.gebote[z.spieler]) fehler("schon geboten");
      const g = {}; let summe = 0;
      VORTEILE.forEach(v => { const n = Number((z.gebote || {})[v]) || 0; if (n < 0 || n !== Math.floor(n)) fehler("ungültiges Gebot"); g[v] = n; summe += n; });
      if (summe > s.spieler[z.spieler].muenzen) fehler("so viele Münzen hat " + z.spieler + " nicht");
      sch.gebote[z.spieler] = g;
      const ev = [{ art: "geboten", spieler: z.spieler, provinz: sch.provinz }];
      return sch.teilnehmer.every(id => sch.gebote[id]) ? ev.concat(aufdecken(s)) : ev;
    },
    /* Gewonnenen Vorteil nutzen oder verzichten: Seppuku {ja}, Geisel {ja, ziel: {besitzer, typ}}, Ronin {ja} */
    kriegsvorteil(s, z) {
      const sch = laufend(s) ? s.krieg.schlacht : null;
      if (!sch || !["seppuku", "geisel", "ronin"].includes(sch.schritt)) fehler("gerade ist kein Kriegsvorteil offen");
      if (z.spieler !== sch.wer) fehler("am Zug ist " + sch.wer);
      const v = sch.schritt, prov = sch.provinz, ev = [], sp = s.spieler[z.spieler];
      if (z.ja && v === "seppuku") {                            // alle eigenen Figuren dort sterben; je Figur 1 SP und 1 Ehre (S. 22)
        const typen = typenIn(s.provinzen[prov].figuren[z.spieler]);
        typen.forEach(typ => wegnehmen(s, z.spieler, prov, typ));
        sch.getoetet += typen.length; sp.sp += typen.length; ehreAendern(s, z.spieler, typen.length);
        ev.push({ art: "seppuku", spieler: z.spieler, provinz: prov, anzahl: typen.length });
      } else if (z.ja && v === "geisel") {                      // 1 Figur eines anderen (auch Verbündeten), kein Daimyo; 1 SP stehlen
        const ziel = z.ziel || {};
        if (!ziel.besitzer || ziel.besitzer === z.spieler || !s.spieler[ziel.besitzer]) fehler("ungültige Geisel");
        if (wieDaimyo(ziel.typ)) fehler("Daimyo können keine Geisel werden");
        ausProvinz(s, ziel.besitzer, prov, ziel.typ);
        (s.geiseln[z.spieler] = s.geiseln[z.spieler] || []).push({ besitzer: ziel.besitzer, typ: ziel.typ });
        const gestohlen = s.spieler[ziel.besitzer].sp > 0 ? 1 : 0;
        s.spieler[ziel.besitzer].sp -= gestohlen; sp.sp += gestohlen;
        ev.push({ art: "geisel", spieler: z.spieler, besitzer: ziel.besitzer, typ: ziel.typ, provinz: prov, sp: gestohlen });
      } else if (z.ja && v === "ronin") {                       // +1 Stärke je Ronin, sie werden nicht verbraucht (S. 23)
        sch.ronin[z.spieler] = roninWert(s, z.spieler);
        ev.push({ art: "ronin", spieler: z.spieler, anzahl: sch.ronin[z.spieler] });
      } else ev.push({ art: "vorteil_verzicht", vorteil: v, spieler: z.spieler });
      sch.schritt = "aufgedeckt"; sch.wer = null;
      return ev.concat(vorteilWeiter(s, VORTEILE.indexOf(v) + 1));
    },
    /* Rest der Entschädigung (S. 24): der Sieger bestimmt, welche Verlierer eine Münze mehr bekommen. extra = [ids] */
    entschaedigung(s, z) {
      const sch = laufend(s) ? s.krieg.schlacht : null;
      if (!sch || sch.schritt !== "entschaedigung") fehler("gerade wird keine Entschädigung verteilt");
      if (z.spieler !== sch.wer) fehler("am Zug ist " + sch.wer);
      const extra = z.extra || [], verlierer = sch.teilnehmer.filter(id => id !== sch.sieger);
      if (extra.length !== sch.rest || new Set(extra).size !== extra.length || !extra.every(id => verlierer.includes(id))) fehler("genau " + sch.rest + " verschiedene Verlierer wählen");
      extra.forEach(id => s.spieler[id].muenzen++);
      return [{ art: "entschaedigung_rest", sieger: sch.sieger, extra: extra.slice() }].concat(schlachtEnde(s));
    },
    /* Korrekturen (Mitzählen am echten Brett): stehen im Protokoll, prüfen nur, dass der Bestand stimmt */
    korrektur(s, z) {
      const p = s.spieler[z.spieler]; if (!p) fehler("unbekannter Spieler: " + z.spieler);
      if (z.feld === "ehre") { ehreAendern(s, z.spieler, z.um | 0); return [{ art: "korrektur", spieler: z.spieler, feld: "ehre", wert: s.ehre.indexOf(z.spieler) + 1 }]; }
      if (!["muenzen", "sp", "ronin"].includes(z.feld)) fehler("unbekanntes Feld: " + z.feld);
      p[z.feld] = Math.max(0, p[z.feld] + (z.um | 0));
      return [{ art: "korrektur", spieler: z.spieler, feld: z.feld, wert: p[z.feld] }];
    },
    /* Figur aus dem Vorrat auf eine Provinz oder einen Schrein (um +1) oder zurück in den Vorrat (um -1) */
    figur_korrektur(s, z) {
      if (!s.spieler[z.spieler]) fehler("unbekannter Spieler: " + z.spieler);
      const plus = (z.um | 0) > 0;
      if (z.schrein && istKomainu(z.typ)) {
        if (plus) monsterZumSchrein(s, z.spieler, z.schrein, z.typ);
        else {
          const l = schreinMonster(s, z.schrein, z.spieler), i = l.indexOf(mId(z.typ));
          if (i < 0) fehler("kein " + z.typ + " von " + z.spieler + " auf " + z.schrein);
          l.splice(i, 1); s.spieler[z.spieler].vorrat.monster.push(mId(z.typ));
        }
      } else if (z.schrein) {
        if (z.typ !== "shinto") fehler("nur Shinto und Komainu stehen auf Schreinen");
        if (plus) zumSchrein(s, z.spieler, z.schrein);
        else {
          const sch = s.schreine[z.schrein] || {};
          if (!(sch[z.spieler] > 0)) fehler("kein Shinto von " + z.spieler + " auf " + z.schrein);
          sch[z.spieler]--; if (!sch[z.spieler]) delete sch[z.spieler]; s.spieler[z.spieler].vorrat.shinto++;
        }
      } else if (plus) beschwoeren(s, z.spieler, z.provinz, z.typ);
      else wegnehmen(s, z.spieler, z.provinz, z.typ);
      return [{ art: "figur_korrektur", spieler: z.spieler, provinz: z.provinz || null, schrein: z.schrein || null, typ: z.typ, um: plus ? 1 : -1 }];
    },
    festung_korrektur(s, z) {
      if (!s.spieler[z.spieler]) fehler("unbekannter Spieler: " + z.spieler);
      if ((z.um | 0) > 0) festungSetzen(s, z.spieler, z.provinz);
      else {
        const p = s.provinzen[z.provinz];
        if (!p || !(p.festungen[z.spieler] > 0)) fehler("keine Festung von " + z.spieler + " in " + z.provinz);
        p.festungen[z.spieler]--; if (!p.festungen[z.spieler]) delete p.festungen[z.spieler]; s.spieler[z.spieler].festungen++;
      }
      return [{ art: "festung_korrektur", spieler: z.spieler, provinz: z.provinz, um: (z.um | 0) > 0 ? 1 : -1 }];
    },
    /* Geisel von Hand (echtes Brett): Figur aus einer Provinz zum Halter, kein Daimyo; um -1 gibt die zuletzt genommene Geisel
       dieses Besitzers ohne Münze zurück (Fehleintrag) */
    geisel_korrektur(s, z) {
      if (!s.spieler[z.halter] || !s.spieler[z.besitzer] || z.halter === z.besitzer) fehler("ungültige Geisel");
      const liste = s.geiseln[z.halter] || (s.geiseln[z.halter] = []);
      if ((z.um | 0) < 0) {
        const i = liste.map(g => g.besitzer).lastIndexOf(z.besitzer);
        if (i < 0) fehler("keine Geisel von " + z.besitzer + " bei " + z.halter);
        const g = liste.splice(i, 1)[0]; rein(s.spieler[g.besitzer].vorrat, g.typ);
        return [{ art: "geisel_korrektur", halter: z.halter, besitzer: z.besitzer, typ: g.typ, um: -1 }];
      }
      if (wieDaimyo(z.typ)) fehler("Daimyo können keine Geisel werden");
      ausProvinz(s, z.besitzer, z.provinz, z.typ);
      liste.push({ besitzer: z.besitzer, typ: z.typ });
      return [{ art: "geisel_korrektur", halter: z.halter, besitzer: z.besitzer, provinz: z.provinz, typ: z.typ, um: 1 }];
    },
    /* Schreine auslosen: 4 von 7, ausgewertet von links nach rechts (Plan 3.6) – Zufall aus dem Stand */
    schreine_losen(s, z) {
      s.kami = mischen(s, z.kami.slice()).slice(0, 4);
      return [{ art: "schreine", kami: s.kami.slice() }];
    }
  };
  function anwenden(stand, zug) {
    const fn = ZUEGE[zug && zug.art];
    if (!fn) fehler("unbekannter Zug: " + (zug && zug.art));
    if (stand.profil === "mitzaehlen" && !NUR_MITZAEHLEN.includes(zug.art)) fehler("Im Mitzähl-Modus gibt es nur Korrekturen und „Weiter“");
    const s = kopie(stand);
    const ereignisse = fn(s, zug);
    s.zug++;
    return { stand: s, ereignisse };
  }

  return { preisFuer, festungsPreis, roninWert: (s, id) => roninWert(s, id), istClan,
    PHASEN, JAHRESZEITEN, FIGUREN, FESTUNGEN, GRUND, MONSTER_ARTEN, MANDATE, MANDAT_STAPEL, LEISTE, KAMI_WAHL, VORTEILE, MARKER_SP,
    NUR_MITZAEHLEN, WIE_DAIMYO,
    netz, brettPruefen, neuesSpiel, aufwerten, anwenden, pruefsumme, zufall,
    figurenGesamt, festungenAufKarte, staerke, staerkster, mandatHand, amZug, verbuendet, typenIn, wieDaimyo, karteVon, geiselZiele: (s, w) => geiselZiele(s, w) };
});
