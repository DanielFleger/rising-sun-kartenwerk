/* Kartendarsteller: bereinigtes Original-Bild + Titel, Münzen, Art-Zeile, Einschränkung, Überschrift und
   Text in der gewählten Sprache – an den gemessenen Stellen der Karte (daten/entwurf/layout.json).
   Alles bleibt veränderbar: andere Kartenart = Rahmen einer echten Karte dieser Art darüber,
   andere Kosten = andere Münzreihe (auch 14), andere Texte = neuer Text. (Daniel 11.10.2026)
   Maße: x relativ zur Kartenbreite, y relativ zur Kartenhöhe; Schrift in cqw (1 % der Kartenbreite). */
(function (RS) {
  "use strict";
  const VERH = 1306 / 819;                       // Höhe / Breite einer Karte (gemessen)
  const MUENZ_D = 0.072 * VERH;                  // Münzdurchmesser in Kartenbreiten (Radius 0,036 H)
  const MUENZ_ABSTAND = 0.0973;                  // gemessener Abstand zweier Münzmitten
  const passungen = {};                          // Schriftverkleinerung je Inhalt (einmal gemessen)
  const RAND_BREIT = 0.035;                      // Textrand bei langen Texten (sonst 0,075)
  // Schriftgröße in cqw: wie im Druck dieser Karte (gemessene Zeilenhöhe; eine Zeile ist in Jost ~1,04 em hoch),
  // eigene Karten ohne Messung: Mittel aller Karten (Zeilenhöhe 6,47 % der Breite)
  RS.schriftGroesse = v => +(((v.basis.layout && v.basis.layout.zeile) || 0.0647) * 100 / 1.04).toFixed(3);

  /* Was gezeigt wird: Originalkarte in der aktuellen Sprache, oder eigene Karte auf Grundlage einer Originalkarte */
  RS.kartenAnsicht = function (k, sprache) {
    sprache = sprache || RS.sprache;
    const de = sprache === "de";
    if (k.eigen) {
      const e = k.roh;
      const t = (feld) => (de ? e[feld + "_de"] : e[feld + "_en"]) || e[feld + "_de"] || e[feld + "_en"] || "";
      let basis = RS.kartenOriginal ? RS.kartenOriginal(e.basis) : RS.D.karten.find(x => x.id === e.basis);   // Vorlage immer das Original, auch wenn die Karte für alle bearbeitet ist
      if (!basis) {
        // Ohne Vorlage: leere Pergament-Karte mit Vorlagen-Maßen der echten Karten
        basis = { id: "leer", virtuell: true, art: null,
          bild: { sauber: "bilder/teile/leer.jpg", sauber_klein: "bilder/teile/leer.jpg" },
          layout: { innen: [0.05, 0.032, 0.95, 0.968], titel: [0.045, 0.121], zweizeilig: false, muenzen_y: null,
            text: [0.70, 0.962], links: null, rechts: null } };
      }
      // Eigene Kartenart: Beschriftung frei, Rahmen wie eine echte Art (leer = Rahmen der Vorlage)
      const art = e.art || basis.art || "verbesserung";
      const rahmenArt = art === "eigen" ? (e.rahmen || basis.art || "verbesserung") : art;
      // Ebenen (Daniel 11.10.2026): jede Ebene ist ein eigenes Bild oder ein Teil einer Karte (Figur / Hintergrund),
      // frei verschieb-, skalier- und drehbar. Unten liegt Pergament – nur alte eigene Karten ohne Ebenen zeigen
      // noch den Vorlagen-Hintergrund als Ganzes.
      const ebenen = RS.ebenenVon(e).filter(x => x.sichtbar !== false)
        .map(x => Object.assign({}, x, { src: RS.ebeneQuelle(x) })).filter(x => x.src);
      const vorlageGrund = !Array.isArray(e.ebenen) && !basis.virtuell && !e.bildDaten;
      return { basis, art, rahmenArt, artLabel: art === "eigen" ? t("art_eigen") : null, kosten: Number(e.kosten) || 0,
        name: t("name"), text: t("text"), ueberschrift: t("ueberschrift"), einschraenkung: e.einschraenkung || "", sprache,
        kanji: e.kanji || "", ebenen, vorlageGrund,
        // Schriftfarbe und Schatten (Daniel 11.10.2026: auf bunten Hintergründen sonst schlecht lesbar)
        schrift: e.schrift && e.schrift.farbe ? { farbe: e.schrift.farbe, schatten: e.schrift.schatten || "leuchten",
          schattenFarbe: e.schrift.schattenFarbe || "#f1e8d4" } : null };
    }
    return { basis: k, art: k.art, rahmenArt: k.art, kosten: k.kosten || 0, sprache, ebenen: [], vorlageGrund: true,
      name: de ? (k.name.de || k.name.en) : k.name.en, text: de ? (k.text.de || k.text.en) : k.text.en,
      ueberschrift: de ? (k.ueberschrift_de || k.ueberschrift) : k.ueberschrift,
      einschraenkung: k.nur_fuer ? (RS.LABELS[sprache].einschraenkung || {}).dynastie : "" };
  };

  /* Ebenen einer eigenen Karte; alte Karten (Hintergrundbild/Figur als Einzelfelder) werden umgedeutet */
  RS.ebenenVon = function (e) {
    if (Array.isArray(e.ebenen)) return e.ebenen;
    const alt = [];
    if (e.bildDaten) alt.push({ id: "alt-grund", quelle: "bild", daten: e.bildDaten, fuellend: true, r: 0 });
    if (e.figur) alt.push({ id: "alt-figur", quelle: "bild", daten: e.figur, x: e.figur_x != null ? +e.figur_x : .5,
      y: e.figur_y != null ? +e.figur_y : .45, g: e.figur_g != null ? +e.figur_g : .7, r: 0 });
    return alt;
  };
  /* Bildadresse einer Ebene für die Seite (Karten-Teile als Datei, eigene Bilder als Daten-Adresse) */
  RS.ebeneQuelle = function (x) {
    if (x.quelle === "bild") return x.daten || null;
    const karte = RS.kartenOriginal ? RS.kartenOriginal(x.karte) : RS.D.karten.find(k => k.id === x.karte);
    if (!karte) return null;
    return (karte.ebenen && karte.ebenen[x.teil]) || karte.bild.sauber;
  };
  /* Die zwei Ebenen einer Vorlage: ihr Hintergrund (füllend) und ihre Figur an der Originalstelle */
  RS.ebenenFuerVorlage = function (k) {
    const id = () => "e" + Math.random().toString(36).slice(2, 9);
    if (!k.ebenen) return [{ id: id(), quelle: "karte", karte: k.id, teil: "ganz", fuellend: true, r: 0, ar: 1 / VERH }];
    const b = k.ebenen.box;
    return [{ id: id(), quelle: "karte", karte: k.id, teil: "hintergrund", fuellend: true, r: 0, ar: 1 / VERH },
      RS.figurEbene(k)];
  };
  RS.figurEbene = function (k) {
    const b = k.ebenen.box;
    return { id: "e" + Math.random().toString(36).slice(2, 9), quelle: "karte", karte: k.id, teil: "figur",
      x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, g: b[2] - b[0], r: 0, ar: (b[2] - b[0]) / ((b[3] - b[1]) * VERH) };
  };

  /* Geometrie aus den gemessenen Werten der Grundkarte */
  RS.kartenGeometrie = function (v, zwei) {
    const L = v.basis.layout, innen = L.innen;
    const umbruch = zwei && !L.zweizeilig;        // Name passt nicht in eine Zeile: Titel und Münzen wie bei zweizeiligen Originalen
    const t1 = umbruch ? 0.18 : L.titel[1];
    const titelMitte = v.art === "kami" && v.basis.art === "kami" && !umbruch ? 0.06 : (0.055 + (t1 - 0.01)) / 2;
    const muenzY = umbruch ? Math.max(L.muenzen_y || 0, 0.222) : (L.muenzen_y || (t1 + 0.042));
    const links = L.links ? { x: (L.links[0] + L.links[2]) / 2, y: (L.links[1] + L.links[3]) / 2 } : { x: innen[0] + 0.045, y: 0.48 };
    const rechts = L.rechts ? { x: (L.rechts[0] + L.rechts[2]) / 2, y: (L.rechts[1] + L.rechts[3]) / 2 } : { x: innen[2] - 0.045, y: 0.5 };
    // Senkrechte Beschriftungen: dürfen von unter den Münzen bis über den Text reichen; zu lang = kleiner + verschoben
    const frei0 = muenzY + 0.045, frei1 = L.text[0] - 0.005;
    const senkrecht = (text, pos, groesse) => {
      const zeichen = Math.max(1, String(text || "").length);
      const max = (frei1 - frei0) * VERH * 100 / (zeichen * 0.7);
      const f = Math.min(groesse, max);
      const halb = zeichen * 0.7 * f / 100 / VERH / 2;
      const y = Math.min(Math.max(pos.y, frei0 + halb), frei1 - halb);
      return { x: pos.x, y, f };
    };
    return { titelMitte, titelZweizeilig: !!L.zweizeilig || !!zwei, muenzY, links, rechts, senkrecht,
      text: { oben: L.text[0] + 0.008, unten: L.text[1] - 0.012, links: innen[0] + 0.075, rechts: 1 - innen[2] + 0.075 } };
  };

  /* Münzplätze: eine Reihe bis 8 Münzen (bei vielen enger), darüber eine zweite Reihe darunter */
  RS.muenzPlaetze = function (n, mitteY) {
    const plaetze = [];
    if (n <= 0) return plaetze;
    const reihen = n > 8 ? 2 : 1;
    for (let r = 0; r < reihen; r++) {
      const inReihe = reihen === 1 ? n : (r === 0 ? Math.ceil(n / 2) : Math.floor(n / 2));
      const abstand = Math.min(MUENZ_ABSTAND, 0.74 / Math.max(1, inReihe - 1));
      const y = mitteY + r * 0.072 * 0.88;            // Reihenabstand knapp ein Münzdurchmesser (0,072 H)
      for (let i = 0; i < inReihe; i++) plaetze.push({ x: 0.503 + (i - (inReihe - 1) / 2) * abstand, y });
    }
    return plaetze;
  };

  /* Fremder Rahmen auf einer Vorlage: in 9 Teile geschnitten und so gedehnt, dass sein Innenrand mindestens so
     weit innen liegt wie der Rahmen der Vorlage – sonst schaut der alte Rahmen durch (Daniel 11.10.2026, Hotei).
     F = Innenmaß des Rahmenbilds, T = Innenmaß auf der Karte (je Seite das weiter innen liegende). */
  RS.rahmenNoetig = v => !!v.rahmenArt && (v.rahmenArt !== v.basis.art || !v.vorlageGrund);
  RS.rahmenMasse = function (v) {
    const B = v.basis.layout.innen;
    // gleiche Art wie die Vorlage: ihr eigener Rahmen, direkt aus ihrem Bild (Raijin bleibt orange)
    if (v.rahmenArt === v.basis.art && !v.basis.virtuell) return { F: B, T: B, eigen: true };
    const F = ((RS.D.rahmen || {})[v.rahmenArt] || {}).innen;
    if (!F) return null;
    return { F, T: [Math.max(B[0], F[0]), Math.max(B[1], F[1]), Math.min(B[2], F[2]), Math.min(B[3], F[3])], eigen: false };
  };
  function rahmenHtml(v) {
    const m = RS.rahmenMasse(v);
    if (!m) return '<img class="rs-rahmen" alt="" src="bilder/teile/rahmen-' + v.rahmenArt + '.png">';
    const { F, T } = m, f = x => x.toFixed(3);
    const breite = [T[1] * VERH, 1 - T[2], (1 - T[3]) * VERH, T[0]].map(x => f(x * 100) + "cqw").join(" ");
    const schnitt = [F[1], 1 - F[2], 1 - F[3], F[0]].map(x => f(x * 100) + "%").join(" ");
    const quelle = m.eigen ? v.basis.bild.sauber : "bilder/teile/rahmen-" + v.rahmenArt + ".png";
    return '<div class="rs-rahmen rs-rahmen9" style="border-width:' + breite + ";border-image:url(" + quelle + ") " + schnitt + ' stretch"></div>';
  }

  const esc = s => RS.esc(s);
  function textHtml(v) {
    return (v.ueberschrift ? '<div class="rs-ue">' + esc(v.ueberschrift) + "</div>" : "") + '<div class="rs-tx">' + RS.textHtml(v.text || "") + "</div>";
  }

  /* Einmal messen, wie stark Titel und Text verkleinert werden müssen (gilt für jede Größe, weil alles in cqw ist) */
  let messplatz = null;
  function passung(v, g) {
    const schluessel = [v.basis.id, v.art, v.name, v.text, v.ueberschrift].join("|");
    if (passungen[schluessel]) return passungen[schluessel];
    if (!messplatz) {
      messplatz = document.createElement("div");
      messplatz.style.cssText = "position:absolute;left:-9999px;top:0;width:400px;visibility:hidden;pointer-events:none";
      document.body.appendChild(messplatz);
    }
    const k = document.createElement("div");
    k.className = "rs-karte"; k.style.width = "400px"; k.style.setProperty("--schrift", RS.schriftGroesse(v) + "cqw");
    k.innerHTML = '<div class="rs-titel" style="top:' + g.titelMitte * 100 + '%"><span>' + esc(v.name) + "</span></div>" +
      '<div class="rs-text" style="top:' + g.text.oben * 100 + "%;bottom:" + (1 - g.text.unten) * 100 + "%;left:" + g.text.links * 100 + "%;right:" + g.text.rechts * 100 + '%">' + textHtml(v) + "</div>";
    messplatz.appendChild(k);
    const titel = k.querySelector(".rs-titel"), span = titel.firstChild, text = k.querySelector(".rs-text");
    // Titel nie über den Rahmen (Daniel 11.10.2026): einzeilig nur leicht verkleinern, dann auf zwei Zeilen
    // umbrechen (Höhe wie bei zweizeiligen Originalen, 0,13 H), notfalls im Wort trennen
    let einzeilig = !g.titelZweizeilig, brechen = false, ft = 1;
    const hoehe = 400 * VERH * 0.13;
    const passt = () => span.offsetWidth <= titel.clientWidth + 1 && (einzeilig || titel.offsetHeight <= hoehe);
    const schrumpfen = (von, bis) => { for (ft = von; ft > bis; ft -= 0.02) { k.style.setProperty("--fit-t", ft); if (passt()) return true; } return passt(); };
    titel.classList.toggle("einzeilig", einzeilig);
    let ok = schrumpfen(1, einzeilig ? 0.6 : 0.3);
    if (!ok && einzeilig) {
      einzeilig = false; titel.classList.remove("einzeilig"); ok = schrumpfen(1, 0.3);
      // Ein Wort lässt sich nicht umbrechen: bleibt eine Zeile, dann auch die Lage der einzeiligen Vorlage
      if (titel.offsetHeight < parseFloat(getComputedStyle(titel).fontSize) * 1.04 * 1.5) { einzeilig = true; titel.classList.add("einzeilig"); }
    }
    if (!ok) { brechen = true; titel.classList.add("brechen"); schrumpfen(0.6, 0.24); }
    // Text: zum Messen oben verankern – unten verankerter Text, der oben herausläuft, zählt der Browser nicht mit
    text.style.justifyContent = "flex-start";
    // Erst mit dem üblichen Rand (7,5 %) bis 90 % Schrift; passt es dann nicht, Kasten auf 3,5 % Rand verbreitern
    // wie lange Texte im Druck (gemessen 11.10.2026: Median 7,7 %, lange Texte bis 3,5 %), dann weiter verkleinern
    let fx = 1, breit = false;
    const passtText = () => text.scrollHeight <= text.clientHeight + 1;
    for (; fx > 0.9; fx -= 0.02) { k.style.setProperty("--fit-x", fx); if (passtText()) break; }
    if (!passtText()) {
      breit = true;
      const I = v.basis.layout.innen;
      text.style.left = (I[0] + RAND_BREIT) * 100 + "%"; text.style.right = (1 - I[2] + RAND_BREIT) * 100 + "%";
      for (fx = 1; fx > 0.3; fx -= 0.02) { k.style.setProperty("--fit-x", fx); if (passtText()) break; }
    }
    messplatz.removeChild(k);
    const p = { t: ft, x: fx, einzeilig, brechen, breit };
    // nur merken, wenn die Schriften geladen sind – vorher misst der Browser mit Ersatzschrift (deutsche Texte liefen unten über)
    if (schriftenDa) { passungen[schluessel] = p; passungAblegen(); } else vorlaeufig = true;
    return p;
  }

  /* Karte als HTML: <div class="rs-karte"> – klein = Kachelbild (360 px), sonst Großansicht */
  RS.kartenPassung = function (v) {
    const p = passung(v, RS.kartenGeometrie(v));
    const g = RS.kartenGeometrie(v, !p.einzeilig);
    if (p.breit) { const I = v.basis.layout.innen; g.text.links = I[0] + RAND_BREIT; g.text.rechts = 1 - I[2] + RAND_BREIT; }
    return { p, g };
  };
  RS.karteHtml = function (v, klein) {
    const { p, g } = RS.kartenPassung(v);
    const d = document.createElement("div");
    d.className = "rs-karte";
    d.style.setProperty("--fit-t", p.t); d.style.setProperty("--fit-x", p.x); d.style.setProperty("--schrift", RS.schriftGroesse(v) + "cqw");
    if (v.schrift) {
      d.classList.add("eigene-schrift"); d.dataset.schatten = v.schrift.schatten;
      d.style.setProperty("--schrift-farbe", v.schrift.farbe); d.style.setProperty("--schatten-farbe", v.schrift.schattenFarbe);
    }
    d.setAttribute("role", "img"); d.setAttribute("aria-label", v.name + ". " + (v.ueberschrift ? v.ueberschrift + ". " : "") + String(v.text || "").replace(/\{(SP|M|R)\}/g, ""));
    // Großansicht: das kleine Bild (schon geladen) liegt darunter, bis das scharfe da ist – nie eine leere Karte
    let html = '<img class="rs-grund" alt="" decoding="async"' + (v.vorlageGrund && !klein ? ' style="background:url(&quot;' + esc(v.basis.bild.sauber_klein) + '&quot;) center/100% 100%"' : "") + ' src="' +
      (v.vorlageGrund ? (klein ? v.basis.bild.sauber_klein : v.basis.bild.sauber) : "bilder/teile/leer.jpg") + '">';
    if (v.basis.virtuell && v.kanji) html += '<div class="rs-kanji">' + esc(v.kanji) + "</div>";
    if (v.ebenen && v.ebenen.length) {           // Ebenen bleiben innerhalb des Rahmens der Vorlage
      const I = v.basis.layout.innen;
      html += '<div class="rs-ebenen" style="clip-path:inset(' + [I[1], 1 - I[2], 1 - I[3], I[0]].map(x => (x * 100).toFixed(2) + "%").join(" ") + ')">' +
        v.ebenen.map(x => '<img class="rs-ebene' + (x.fuellend ? " fuellend" : "") + '" alt="" draggable="false" data-ebene="' + esc(x.id) +
          '" src="' + x.src + '" style="' + (x.fuellend ? "transform:rotate(" + (x.r || 0) + "deg)"
            : "left:" + x.x * 100 + "%;top:" + x.y * 100 + "%;width:" + x.g * 100 + "%;transform:translate(-50%,-50%) rotate(" + (x.r || 0) + "deg)") + '">').join("") +
        "</div>";
    }
    if (RS.rahmenNoetig(v)) html += rahmenHtml(v);
    html += '<div class="rs-titel' + (p.einzeilig ? " einzeilig" : "") + (p.brechen ? " brechen" : "") + '" style="top:' + g.titelMitte * 100 + '%"><span>' + esc(v.name) + "</span></div>";
    if (v.art !== "kami" || v.kosten) {
      // rechte Münze liegt über der linken und wirft ihren Schatten nach links unten auf sie (Daniel 11.10.2026)
      html += RS.muenzPlaetze(v.kosten, g.muenzY).map(m =>
        '<img class="rs-muenze" alt="" src="bilder/teile/muenze.png" style="left:' + m.x * 100 + "%;top:" + m.y * 100 + '%">').join("");
    }
    const artText = v.artLabel != null ? String(v.artLabel).toUpperCase() : (RS.LABELS[v.sprache].artKarte || {})[v.art] || "";
    const a = g.senkrecht(artText, g.links, 3.55);
    html += '<div class="rs-art" style="left:' + a.x * 100 + "%;top:" + a.y * 100 + "%;font-size:" + a.f + 'cqw">' + esc(artText) + "</div>";
    if (v.einschraenkung) {
      const e = g.senkrecht(v.einschraenkung, g.rechts, 3.1);
      html += '<div class="rs-ein" style="left:' + e.x * 100 + "%;top:" + e.y * 100 + "%;font-size:" + e.f + 'cqw">' + esc(v.einschraenkung) + "</div>";
    }
    html += '<div class="rs-text" style="top:' + g.text.oben * 100 + "%;bottom:" + (1 - g.text.unten) * 100 + "%;left:" + g.text.links * 100 + "%;right:" + g.text.rechts * 100 + '%">' + textHtml(v) + "</div>";
    d.innerHTML = html;
    return d;
  };

  RS.passungLeeren = () => Object.keys(passungen).forEach(k => delete passungen[k]);
  /* Sobald die Schriften da sind: neu messen und alles einmal neu zeichnen (die Ansichten hören auf „sprache“) */
  let schriftenDa = !document.fonts, vorlaeufig = false;
  /* Gemessene Passungen bleiben im Browser (je Fassung und Kartentext): das Messen aller 83 Karten kostet sonst bei jedem Laden
     rund 0,2 s (gemessen 29.12.2026) */
  const ABLAGE = "rs-passungen", STAND = String((window.RS_FASSUNG && RS_FASSUNG.nr) || "");
  try { const a = JSON.parse(localStorage.getItem(ABLAGE) || "null"); if (a && a.stand === STAND) Object.assign(passungen, a.werte); } catch (e) { /* leer anfangen */ }
  RS.passungenBekannt = Object.keys(passungen).length > 0;       // dann muss der Start nicht auf die Schriften warten
  let ablegenGeplant = false;
  function passungAblegen() {
    if (ablegenGeplant) return;
    ablegenGeplant = true;
    Promise.resolve().then(() => {                               // einmal je Zeichendurchgang schreiben, nicht je Karte
      ablegenGeplant = false;
      try { localStorage.setItem(ABLAGE, JSON.stringify({ stand: STAND, werte: passungen })); } catch (e) { /* voll: nur im Speicher */ }
    });
  }
  // Erst wenn die Seite samt Google-Stilvorlage geladen ist, kennt der Browser die Schriften – vorher wäre load() sofort „fertig“
  if (document.fonts) (document.readyState === "complete" ? Promise.resolve() : new Promise(ok => window.addEventListener("load", ok, { once: true })))
    .then(() => Promise.all(["Jost", "Shojumaru", "Yuji Boku"].map(f => document.fonts.load('400 1em "' + f + '"').catch(() => null))))
    .then(() => document.fonts.ready)
    .then(() => { schriftenDa = true; if (vorlaeufig && RS.melden) RS.melden("sprache"); });   // nur neu zeichnen, wenn ohne Schrift gemessen wurde
})(window.RS);
