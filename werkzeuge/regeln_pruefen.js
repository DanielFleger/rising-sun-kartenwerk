/* Prüfprogramm für den Regel-Motor (Node, ohne Browser). Aufruf: node werkzeuge/regeln_pruefen.js
   Jede Prüfung hat eine Gegenprobe (absichtlich kaputt -> muss Rot werden), sonst wäre ein Grün keine Aussage.
   Seitenzahlen = offizielles Regelheft (quellen/regeln/rulebook.txt). */
"use strict";
const fs = require("fs"), path = require("path");
const R = require("../app/regeln/kern.js");
const brett = JSON.parse(fs.readFileSync(path.join(__dirname, "../daten/entwurf/brett.json"), "utf8"));
const clans = JSON.parse(fs.readFileSync(path.join(__dirname, "../daten/entwurf/clanwerte.json"), "utf8")).clans;
let rot = 0;
const pruefe = (name, ok, info) => { console.log((ok ? "grün " : "ROT  ") + name + (ok ? "" : "  -> " + info)); if (!ok) rot++; };
const wirft = fn => { try { fn(); return false; } catch (e) { return true; } };
const zug = (s, z) => R.anwenden(s, z).stand;
const KAMI = ["amaterasu", "fujin", "hachiman", "raijin", "ryujin", "susanoo", "tsukuyomi"];
const spieler = [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }, { id: "c", clan: "bonsai" }];

/* Stand mitten in der Politischen Phase bauen: Tee vorbei, bestimmter Spieler hat den Stapel, Stapel oben wie angegeben */
function politik(opt) {
  let s = R.neuesSpiel({ spieler: opt.spieler || spieler, startwert: 5, brett, clans, kami: opt.kami, karten: opt.karten });
  s = zug(s, { art: "phase_weiter" });
  (opt.buendnisse || []).forEach(([a, b]) => { s = zug(s, { art: "buendnis_wunsch", spieler: a, partner: b }); s = zug(s, { art: "buendnis_wunsch", spieler: b, partner: a }); });
  s = zug(s, { art: "phase_weiter" });
  if (opt.am_zug) s.politik.am_zug = opt.am_zug;
  if (opt.stapel) s.politik.stapel = opt.stapel.concat(s.politik.stapel.filter((m, i) => i >= opt.stapel.length));
  if (opt.schritt != null) s.politik.schritt = opt.schritt;
  return s;
}
/* Mandat wählen und alle der Reihe nach ausführen lassen; aktionen[id] = Aktion, sonst verzichten */
function mandatRunde(s, wer, mandat, aktionen) {
  s = zug(s, { art: "mandat_waehlen", spieler: wer, mandat });
  const reihe = s.politik.offen.reihe.slice();
  reihe.forEach(id => (s = zug(s, { art: "mandat_ausfuehren", spieler: id, aktion: (aktionen || {})[id] || {} })));
  return s;
}

// 1. Brett: jede Verbindung in beide Richtungen, alles erreichbar
const f1 = R.brettPruefen(brett);
pruefe("Brett vollständig und beidseitig", f1.length === 0, f1.join("; "));
const n = R.netz(brett); n.kansai.see.delete("hokkaido");
const g1 = R.brettPruefen(brett, n);
pruefe("Gegenprobe: eine Richtung gelöscht wird erkannt", g1.some(t => t.includes("hokkaido -> kansai")), g1.join("; ") || "nicht erkannt");
const ohneHokkaido = Object.assign({}, brett, { see: brett.see.filter(([a, b]) => a !== "hokkaido" && b !== "hokkaido") });
const g2 = R.brettPruefen(ohneHokkaido);
pruefe("Gegenprobe: abgehängte Provinz wird erkannt", g2.some(t => t.includes("nicht erreichbar: hokkaido")), g2.join("; ") || "nicht erkannt");
pruefe("Brett: 8 Provinzen, 5 Land- und 6 Seewege", brett.provinzen.length === 8 && brett.land.length === 5 && brett.see.length === 6,
  brett.provinzen.length + "/" + brett.land.length + "/" + brett.see.length);

// 2. Gleiche Züge, gleicher Startwert -> gleiche Prüfsumme; anderer Startwert -> anderes Ergebnis
function partie(startwert) {
  let s = R.neuesSpiel({ spieler, startwert, brett, clans });
  for (const z of [{ art: "schreine_losen", kami: KAMI }, { art: "phase_weiter" }, { art: "korrektur", spieler: "a", feld: "muenzen", um: 3 }, { art: "phase_weiter" }])
    s = zug(s, z);
  return s;
}
const s1 = partie(42), s2 = partie(42), s3 = partie(43);
pruefe("Wiederholung ergibt dieselbe Prüfsumme", R.pruefsumme(s1) === R.pruefsumme(s2), R.pruefsumme(s1) + " ≠ " + R.pruefsumme(s2));
pruefe("Gegenprobe: anderer Startwert lost andere Schreine", JSON.stringify(s1.kami) !== JSON.stringify(s3.kami), JSON.stringify(s1.kami));
pruefe("Schreine: 4 verschiedene aus 7", s1.kami.length === 4 && new Set(s1.kami).size === 4 && s1.kami.every(k => KAMI.includes(k)), JSON.stringify(s1.kami));

// 3. anwenden verändert den alten Stand nicht
const vorher = R.neuesSpiel({ spieler, startwert: 7, brett, clans }), summe = R.pruefsumme(vorher);
R.anwenden(vorher, { art: "korrektur", spieler: "b", feld: "sp", um: 5 });
pruefe("Alter Stand bleibt unverändert", R.pruefsumme(vorher) === summe, "Stand wurde verändert");

// 4. Aufbau (S. 8): Heimat, Figuren, Ehrenleiste, Mandatstapel
const a = R.neuesSpiel({ spieler, startwert: 3, brett, clans });
pruefe("Koi startet in Edo mit Daimyo, Bushi und Festung",
  a.provinzen.edo.figuren.a && a.provinzen.edo.figuren.a.daimyo === 1 && a.provinzen.edo.figuren.a.bushi === 1 && a.provinzen.edo.festungen.a === 1, JSON.stringify(a.provinzen.edo));
pruefe("Lotus startet in Nagato, Bonsai in Kyushu", !!a.provinzen.nagato.figuren.b && !!a.provinzen.kyushu.figuren.c, "Heimat falsch");
const zehn = (s, id) => { const x = R.figurenGesamt(s, id); return x.daimyo === 1 && x.shinto === 3 && x.bushi === 6 && s.spieler[id].festungen + R.festungenAufKarte(s, id) === 4; };
// … und jedes gekaufte Monster genau einmal (Vorrat, Brett oder als Geisel bei anderen)
const zehnM = (s, id) => zehn(s, id) && JSON.stringify(R.figurenGesamt(s, id).monster.map(R.karteVon).sort()) ===
  JSON.stringify(s.spieler[id].karten.filter(k => R.MONSTER_ARTEN.includes(s.kartenArt[k])).sort());
pruefe("Jeder Clan hat 10 Figuren und 4 Festungen (Vorrat + Brett)", ["a", "b", "c"].every(id => zehn(a, id)), JSON.stringify(R.figurenGesamt(a, "a")));
const kaputt = JSON.parse(JSON.stringify(a)); kaputt.provinzen.edo.figuren.a.bushi = 2;
pruefe("Gegenprobe: doppelte Figur wird erkannt", !zehn(kaputt, "a"), JSON.stringify(R.figurenGesamt(kaputt, "a")));
pruefe("Ehrenleiste nach Start-Ehrenrang (Koi 1, Lotus 3, Bonsai 7)", JSON.stringify(a.ehre) === '["a","b","c"]', JSON.stringify(a.ehre));
const umgedreht = R.neuesSpiel({ spieler: spieler.slice().reverse(), startwert: 3, brett, clans });
pruefe("Gegenprobe: Reihenfolge der Plätze ändert die Ehrenleiste nicht", JSON.stringify(umgedreht.ehre) === '["a","b","c"]', JSON.stringify(umgedreht.ehre));
const zaehl = l => l.reduce((o, m) => (o[m] = (o[m] || 0) + 1, o), {});
pruefe("Mandatstapel: 10 Plättchen, je Art 2 (Aufteilung gerechnet, nicht belegt)", a.politik.stapel.length === 10 && R.MANDATE.every(m => zaehl(a.politik.stapel)[m] === 2), JSON.stringify(zaehl(a.politik.stapel)));

// 5. Jahreszeit-Beginn (S. 10–11): Kriegsprovinzen = Spieler + 2, Münzen = Einkommen
const j1 = zug(a, { art: "phase_weiter" });
pruefe("Kriegsprovinzen: Spielerzahl + 2, alle verschieden", j1.kriegsprovinzen.length === 5 && new Set(j1.kriegsprovinzen).size === 5, JSON.stringify(j1.kriegsprovinzen));
pruefe("Einkommen: Koi 5, Lotus 7, Bonsai 4", j1.spieler.a.muenzen === 5 && j1.spieler.b.muenzen === 7 && j1.spieler.c.muenzen === 4,
  [j1.spieler.a.muenzen, j1.spieler.b.muenzen, j1.spieler.c.muenzen].join("/"));
pruefe("Jahreszeit kann nicht zweimal beginnen", wirft(() => zug(j1, { art: "jahreszeit_beginn" })), "kein Fehler");
const g = JSON.parse(JSON.stringify(a)); g.jahreszeit = 1; g.geiseln = { a: [{ besitzer: "b", typ: "bushi" }] }; g.spieler.b.vorrat.bushi--;
const gz = zug(g, { art: "phase_weiter" });
pruefe("Geiseln zurück: Besitzer bekommt die Figur, Halter 1 Münze mehr (Koi 5+1)", gz.spieler.a.muenzen === 6 && gz.spieler.b.vorrat.bushi === g.spieler.b.vorrat.bushi + 1 && zehn(gz, "b"),
  gz.spieler.a.muenzen + " Münzen");

// 6. Teezeremonie: Bündnis nur bei gegenseitigem Wunsch, jeder höchstens eines; Geschenke nur in Tee und Politik
const bw1 = zug(j1, { art: "buendnis_wunsch", spieler: "a", partner: "b" });
pruefe("Gegenprobe: einseitiger Wunsch ist noch kein Bündnis", bw1.buendnisse.length === 0 && bw1.wuensche.a === "b", JSON.stringify(bw1.buendnisse));
const t1 = zug(bw1, { art: "buendnis_wunsch", spieler: "b", partner: "a" });
pruefe("Gegenseitiger Wunsch: Bündnis Koi + Lotus", t1.buendnisse.length === 1 && t1.buendnisse[0].slice().sort().join("") === "ab", JSON.stringify(t1.buendnisse));
const t1c = zug(zug(t1, { art: "buendnis_wunsch", spieler: "c", partner: "a" }), { art: "buendnis_wunsch", spieler: "a", partner: "c" });
pruefe("Anderer Wunsch löst das alte Bündnis, neues erst bei Gegenseitigkeit (a+c)", t1c.buendnisse.length === 1 && t1c.buendnisse[0].slice().sort().join("") === "ac", JSON.stringify(t1c.buendnisse));
pruefe("Wunsch „keins“ löst das Bündnis", zug(t1, { art: "buendnis_wunsch", spieler: "b", partner: null }).buendnisse.length === 0, "nicht gelöst");
pruefe("Gegenprobe: Bündnis-Wunsch außerhalb der Teezeremonie geht nicht", wirft(() => zug(a, { art: "buendnis_wunsch", spieler: "a", partner: "b" })), "kein Fehler");
const gs = zug(t1, { art: "geben", von: "b", an: "c", muenzen: 2 });
pruefe("Geschenk: 2 Münzen von Lotus an Bonsai", gs.spieler.b.muenzen === 5 && gs.spieler.c.muenzen === 6, gs.spieler.b.muenzen + "/" + gs.spieler.c.muenzen);
pruefe("Gegenprobe: mehr verschenken als man hat geht nicht", wirft(() => zug(t1, { art: "geben", von: "b", an: "c", muenzen: 8 })), "kein Fehler");

// 7. Politische Phase: Stapel, Hand, Reihenfolge (S. 12–13)
const p0 = zug(t1, { art: "phase_weiter" });
pruefe("Frühling: Stapel hat die höchste Ehre (Koi)", p0.politik.am_zug === "a" && R.amZug(p0).art === "mandat_waehlen", JSON.stringify(R.amZug(p0)));
const hand = R.mandatHand(p0), nichtInHand = R.MANDATE.find(m => !hand.includes(m));
pruefe("Hand = oberste 4 Plättchen", hand.length === 4 && JSON.stringify(hand) === JSON.stringify(p0.politik.stapel.slice(0, 4)), JSON.stringify(hand));
if (nichtInHand) pruefe("Gegenprobe: Mandat außerhalb der obersten 4 geht nicht", wirft(() => zug(p0, { art: "mandat_waehlen", spieler: "a", mandat: nichtInHand })), "kein Fehler");
const gew = hand[2], p1 = zug(p0, { art: "mandat_waehlen", spieler: "a", mandat: gew });
const rest = hand.filter((m, i) => i !== 2);
pruefe("Die anderen 3 bleiben ungemischt oben", JSON.stringify(p1.politik.stapel.slice(0, 3)) === JSON.stringify(rest) && p1.politik.stapel.length === 9, JSON.stringify(p1.politik.stapel));
pruefe("Gegenprobe: falscher Spieler darf nicht wählen", wirft(() => zug(p0, { art: "mandat_waehlen", spieler: "b", mandat: hand[0] })), "kein Fehler");
const reihe = m => zug(politik({ am_zug: "b", stapel: [m] }), { art: "mandat_waehlen", spieler: "b", mandat: m }).politik.offen.reihe.join("");
pruefe("Reihenfolge: links vom Wählenden zuerst, Wählender zuletzt (Rekrutieren: c a b)", reihe("rekrutieren") === "cab", reihe("rekrutieren"));
pruefe("Ausbilden: Wählender zuerst (b c a)", reihe("ausbilden") === "bca", reihe("ausbilden"));
pruefe("Verrat: nur der Wählende (b)", reihe("verraten") === "b", reihe("verraten"));
const r0 = zug(politik({ am_zug: "b", stapel: ["rekrutieren"] }), { art: "mandat_waehlen", spieler: "b", mandat: "rekrutieren" });
pruefe("Gegenprobe: außer der Reihe ausführen geht nicht", wirft(() => zug(r0, { art: "mandat_ausfuehren", spieler: "b", aktion: {} })), "kein Fehler");

// 8. Rekrutieren (S. 14): je Festung 1 Figur, Bonus nur Wählender + Verbündeter, Shinto auf Schrein
const rk = politik({ am_zug: "b", stapel: ["rekrutieren"], buendnisse: [["a", "b"]], kami: ["hachiman", "raijin", "susanoo", "tsukuyomi"] });
const rk1 = zug(rk, { art: "mandat_waehlen", spieler: "b", mandat: "rekrutieren" });       // Reihe c, a, b
pruefe("Gegenprobe: 2 Figuren an 1 Festung ohne Bonus geht nicht (Bonsai)",
  wirft(() => zug(rk1, { art: "mandat_ausfuehren", spieler: "c", aktion: { rufen: [{ provinz: "kyushu", typ: "bushi" }, { provinz: "kyushu", typ: "bushi" }] } })), "kein Fehler");
pruefe("Gegenprobe: Bonus für Nicht-Verbündete geht nicht (Bonsai)",
  wirft(() => zug(rk1, { art: "mandat_ausfuehren", spieler: "c", aktion: { rufen: [{ provinz: "kyushu", typ: "bushi" }], bonus: { provinz: "kyushu", typ: "bushi" } } })), "kein Fehler");
pruefe("Gegenprobe: Bushi auf einen Schrein geht nicht",
  wirft(() => zug(rk1, { art: "mandat_ausfuehren", spieler: "c", aktion: { rufen: [{ provinz: "kyushu", typ: "bushi", schrein: "hachiman" }] } })), "kein Fehler");
const rk2 = zug(rk1, { art: "mandat_ausfuehren", spieler: "c", aktion: { rufen: [{ provinz: "kyushu", typ: "shinto", schrein: "hachiman" }] } });
const rk3 = zug(rk2, { art: "mandat_ausfuehren", spieler: "a", aktion: { rufen: [{ provinz: "edo", typ: "bushi" }], bonus: { provinz: "edo", typ: "shinto" } } });
pruefe("Shinto geht direkt auf den Schrein (Bonsai)", rk2.schreine.hachiman.c === 1 && !rk2.provinzen.kyushu.figuren.c.shinto && zehn(rk2, "c"), JSON.stringify(rk2.schreine));
pruefe("Verbündeter des Wählenden bekommt den Bonus (Koi: 2 Figuren in Edo)", rk3.provinzen.edo.figuren.a.bushi === 2 && rk3.provinzen.edo.figuren.a.shinto === 1, JSON.stringify(rk3.provinzen.edo.figuren.a));

// 9. Marschieren (S. 15): einmal je Figur in Nachbarprovinz, Festung für 3 Münzen nur mit Bonus
const ms = politik({ am_zug: "a", stapel: ["marschieren"] });
const ms1 = zug(ms, { art: "mandat_waehlen", spieler: "a", mandat: "marschieren" });       // Reihe b, c, a
pruefe("Gegenprobe: Edo -> Hokkaido ist nicht benachbart",
  wirft(() => zug(zug(zug(ms1, { art: "mandat_ausfuehren", spieler: "b" }), { art: "mandat_ausfuehren", spieler: "c" }),
    { art: "mandat_ausfuehren", spieler: "a", aktion: { zuege: [{ von: "edo", nach: "hokkaido", typ: "bushi" }] } })), "kein Fehler");
const ms2 = zug(zug(ms1, { art: "mandat_ausfuehren", spieler: "b" }), { art: "mandat_ausfuehren", spieler: "c" });
pruefe("Gegenprobe: dieselbe Figur zweimal ziehen geht nicht",
  wirft(() => zug(ms2, { art: "mandat_ausfuehren", spieler: "a", aktion: { zuege: [{ von: "edo", nach: "kyoto", typ: "bushi" }, { von: "kyoto", nach: "kansai", typ: "bushi" }] } })), "kein Fehler");
const ms3 = zug(ms2, { art: "mandat_ausfuehren", spieler: "a", aktion: { zuege: [{ von: "edo", nach: "kyoto", typ: "bushi" }], festung: "kansai" } });
pruefe("Bushi Edo -> Kyoto, Festung in Kansai für 3 Münzen (Koi 5 -> 2)",
  ms3.provinzen.kyoto.figuren.a.bushi === 1 && ms3.provinzen.kansai.festungen.a === 1 && ms3.spieler.a.muenzen === 2 && ms3.spieler.a.festungen === 2, JSON.stringify(ms3.spieler.a));
const ms4 = politik({ am_zug: "c", stapel: ["marschieren"] });
const ms5 = zug(ms4, { art: "mandat_waehlen", spieler: "c", mandat: "marschieren" });       // Reihe a, b, c
pruefe("Gegenprobe: Festung ohne Bonus geht nicht", wirft(() => zug(ms5, { art: "mandat_ausfuehren", spieler: "a", aktion: { festung: "kyoto" } })), "kein Fehler");
const arm = JSON.parse(JSON.stringify(ms5)); arm.spieler.c.muenzen = 0;   // Bonsai zahlt nur 1 (Clan-Fähigkeit), also 0 Münzen
const arm2 = zug(zug(arm, { art: "mandat_ausfuehren", spieler: "a" }), { art: "mandat_ausfuehren", spieler: "b" });
pruefe("Gegenprobe: Festung ohne genug Münzen geht nicht", wirft(() => zug(arm2, { art: "mandat_ausfuehren", spieler: "c", aktion: { festung: "kyoto" } })), "kein Fehler");

// 10. Ernten (S. 17): jeder 1 Münze, Bonus = Provinz-Belohnung bei größter Stärke, Gleichstand -> Ehre
function ernteMit(ehre) {
  let s = politik({ am_zug: "c", stapel: ["ernten"], buendnisse: [["a", "c"]] });
  s.ehre = ehre;
  s.provinzen.edo.figuren.c = { daimyo: 0, shinto: 0, bushi: 2 }; s.spieler.c.vorrat.bushi -= 2;  // Gleichstand in Edo: Bonsai 2 gegen Koi 2 (Daimyo + Bushi)
  return mandatRunde(s, "c", "ernten");
}
const e1 = ernteMit(["a", "b", "c"]), e2 = ernteMit(["c", "a", "b"]);
pruefe("Ernten: Koi (verbündet) gewinnt Edo-Gleichstand mit höherer Ehre: 5+1+2 Münzen, 2 SP", e1.spieler.a.muenzen === 8 && e1.spieler.a.sp === 2, e1.spieler.a.muenzen + " Münzen, " + e1.spieler.a.sp + " SP");
pruefe("Gegenprobe: mit Bonsai oben geht Edo an Bonsai (Koi nur +1)", e2.spieler.a.muenzen === 6 && e2.spieler.a.sp === 0 && e2.spieler.c.sp === 3,
  "Koi " + e2.spieler.a.muenzen + "/" + e2.spieler.a.sp + ", Bonsai SP " + e2.spieler.c.sp);
pruefe("Ernten ohne Bonus: Lotus nur +1 Münze (7 -> 8)", e1.spieler.b.muenzen === 8 && e1.spieler.b.sp === 0, e1.spieler.b.muenzen + "/" + e1.spieler.b.sp);

// 11. Verrat (S. 18): Bündnis bricht, Ehre sinkt nur wenn verbündet; Tausch-Regeln
const vr = politik({ am_zug: "a", stapel: ["verraten"], buendnisse: [["a", "b"]] });
const vr1 = zug(vr, { art: "mandat_waehlen", spieler: "a", mandat: "verraten" });
pruefe("Verrat: Bündnis bricht, Koi verliert Ehre (a b c -> b a c)", vr1.buendnisse.length === 0 && vr1.ehre.join("") === "bac", JSON.stringify(vr1.ehre));
const vo = zug(politik({ am_zug: "a", stapel: ["verraten"], buendnisse: [["b", "c"]] }), { art: "mandat_waehlen", spieler: "a", mandat: "verraten" });
pruefe("Gegenprobe: ohne eigenes Bündnis kein Ehrverlust, fremdes bleibt", vo.ehre.join("") === "abc" && vo.buendnisse.length === 1, vo.ehre.join("") + " " + JSON.stringify(vo.buendnisse));
// Gegenprobe Daimyo: der Verräter hat einen Daimyo im Vorrat (sonst wäre der Fehler nur „kein passender Vorrat")
const vrD = JSON.parse(JSON.stringify(vr1)); vrD.provinzen.edo.figuren.a.daimyo = 0; vrD.spieler.a.vorrat.daimyo = 1;
let grundD = ""; try { zug(vrD, { art: "mandat_ausfuehren", spieler: "a", aktion: { tausch: [{ provinz: "nagato", gegner: "b", typ: "daimyo" }] } }); } catch (e) { grundD = e.message; }
pruefe("Gegenprobe: Daimyo kann nicht verraten werden (auch mit Daimyo im Vorrat)", /Daimyo/.test(grundD), grundD || "kein Fehler");
const vr2 = JSON.parse(JSON.stringify(vr1)); vr2.provinzen.nagato.figuren.b.shinto = 1; vr2.spieler.b.vorrat.shinto--;
pruefe("Gegenprobe: 2 Figuren desselben Spielers gehen nicht",
  wirft(() => zug(vr2, { art: "mandat_ausfuehren", spieler: "a", aktion: { tausch: [{ provinz: "nagato", gegner: "b", typ: "bushi" }, { provinz: "nagato", gegner: "b", typ: "shinto" }] } })), "kein Fehler");
const vr3 = zug(vr2, { art: "mandat_ausfuehren", spieler: "a", aktion: { tausch: [{ provinz: "nagato", gegner: "b", typ: "bushi" }, { provinz: "kyushu", gegner: "c", typ: "bushi" }] } });
pruefe("Verrat: Bushi von Lotus und Bonsai durch Koi-Bushi ersetzt, alle behalten 10 Figuren",
  vr3.provinzen.nagato.figuren.a.bushi === 1 && !vr3.provinzen.nagato.figuren.b.bushi && vr3.provinzen.kyushu.figuren.a.bushi === 1 && ["a", "b", "c"].every(id => zehn(vr3, id)),
  JSON.stringify(vr3.provinzen.nagato.figuren));

// 12. Kami-Zug – Beispiel S. 20: Susanoo, Amaterasu, Hachiman, Raijin
const vier = [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }, { id: "c", clan: "schildkroete" }, { id: "d", clan: "libelle" }];
function kamiBeispiel(kamiListe) {
  const s = politik({ spieler: vier, am_zug: "b", stapel: ["ernten"], schritt: 2, kami: kamiListe });
  const setze = (kami, id, n) => { (s.schreine[kami] = s.schreine[kami] || {})[id] = n; s.spieler[id].vorrat.shinto -= n; };
  setze(kamiListe[0], "d", 1); setze(kamiListe[0], "a", 1);       // Susanoo: Libelle 1, Koi 1
  setze(kamiListe[1], "d", 1);                                      // Amaterasu: nur Libelle
  setze(kamiListe[2], "d", 1); setze(kamiListe[2], "b", 1);        // Hachiman: Libelle 1, Lotus 1
  setze(kamiListe[3], "c", 2); setze(kamiListe[3], "a", 1);        // Raijin: Schildkröte 2, Koi 1
  s.provinzen.kyoto.festungen.a = 1; s.spieler.a.festungen--;      // Koi hat 2 Festungen
  return mandatRunde(s, "b", "ernten");
}
const k1 = kamiBeispiel(["susanoo", "amaterasu", "hachiman", "raijin"]);
pruefe("Susanoo: Gleichstand, Koi hat mehr Ehre -> 2 SP (2 Festungen)", k1.spieler.a.sp === 2, "Koi SP " + k1.spieler.a.sp);
pruefe("Amaterasu: Libelle springt an die Spitze", k1.ehre[0] === "d", JSON.stringify(k1.ehre));
pruefe("Hachiman: Libelle gewinnt den Gleichstand dank neuer Ehre -> 2 Ronin", k1.spieler.d.ronin === 2 && k1.spieler.b.ronin === 1, "Libelle " + k1.spieler.d.ronin + ", Lotus " + k1.spieler.b.ronin);
const k0 = kamiBeispiel(["susanoo", "tsukuyomi", "hachiman", "raijin"]);
pruefe("Gegenprobe: ohne Amaterasu gewinnt Lotus Hachiman", k0.spieler.b.ronin === 3 && k0.spieler.d.ronin === 0, "Lotus " + k0.spieler.b.ronin + ", Libelle " + k0.spieler.d.ronin);
pruefe("Raijin: Kami-Zug wartet auf die Wahl der Schildkröte", R.amZug(k1).art === "kami_ausfuehren" && R.amZug(k1).spieler === "c", JSON.stringify(R.amZug(k1)));
pruefe("Gegenprobe: ein anderer darf Raijin nicht nutzen", wirft(() => zug(k1, { art: "kami_ausfuehren", spieler: "a", aktion: { provinz: "edo" } })), "kein Fehler");
const k2 = zug(k1, { art: "kami_ausfuehren", spieler: "c", aktion: { provinz: "hokkaido" } });
pruefe("Raijin: Bushi irgendwohin (Hokkaido), danach geht die Leiste weiter", k2.provinzen.hokkaido.figuren.c.bushi === 1 && k2.politik.schritt === 4 && !k2.politik.offen, "Schritt " + k2.politik.schritt);

// 13. Ganze Partie mit Zufallszügen: Leiste, Stapel nach links, Aufräumen, Spielende, Erhaltungssätze
function rng(x) { return () => { x = (x + 0x6D2B79F5) >>> 0; let t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const KARTEN = { fruehling: [{ id: "f0", kosten: 0 }, { id: "f2", kosten: 2 }, { id: "oni-of-skulls", kosten: 2, art: "monster" }, { id: "komainu", kosten: 2, art: "monster" }, { id: "justice", kosten: 1, art: "tugend" }],
  sommer: [{ id: "s1", kosten: 1 }, { id: "yurei", kosten: 3, art: "monster" }, { id: "way-of-the-katana", kosten: 2, art: "kriegs-upgrade" }],
  herbst: [{ id: "h1", kosten: 1 }, { id: "river-dragon", kosten: 3, art: "monster" }, { id: "path-of-the-dragon", kosten: 2, art: "verbesserung" }] };
const zielFuerMonster = (s, id, karte) => { const k = s.auslage.find(x => x.id === karte); if (!k || !R.MONSTER_ARTEN.includes(k.art)) return undefined; return Object.keys(s.provinzen).find(p => s.provinzen[p].festungen[id]); };
function aktionFuer(s, id, art, mandat, zf) {
  const w = l => l[Math.floor(zf() * l.length)], vorrat = s.spieler[id].vorrat, typen = ["bushi", "shinto", "daimyo"].filter(t => vorrat[t] > 0);
  const meine = Object.keys(s.provinzen).filter(p => s.provinzen[p].figuren[id]);
  if (art === "kami") {
    const k = s.politik.offen.kami;
    if (k === "fujin" && meine.length) { const v = w(meine), f = s.provinzen[v].figuren[id], t = w(["daimyo", "shinto", "bushi"].filter(x => f[x] > 0)); return { zuege: [{ von: v, nach: w(s.nachbarn[v].land.concat(s.nachbarn[v].see)), typ: t }] }; }
    if (k === "raijin") return { provinz: w(Object.keys(s.provinzen)) };
    if (k === "ryujin" && s.auslage.length) { const karte = w(s.auslage).id; return { karte, provinz: zielFuerMonster(s, id, karte) }; }
    return {};
  }
  const bonus = R.amZug(s).bonus;
  if (mandat === "rekrutieren") {
    const rufen = [];
    Object.keys(s.provinzen).forEach(p => { for (let i = 0; i < (s.provinzen[p].festungen[id] || 0); i++) if (typen.length && zf() < 0.8) {
      const t = w(typen); rufen.push(t === "shinto" && s.kami.length && zf() < 0.6 ? { provinz: p, typ: t, schrein: w(s.kami) } : { provinz: p, typ: t }); } });
    const fest = Object.keys(s.provinzen).filter(p => s.provinzen[p].festungen[id]);
    return bonus && fest.length && typen.length ? { rufen, bonus: { provinz: w(fest), typ: w(typen) } } : { rufen };
  }
  if (mandat === "marschieren") {
    const zuege = meine.filter(() => zf() < 0.6).map(v => { const f = s.provinzen[v].figuren[id]; return { von: v, nach: w(s.nachbarn[v].land.concat(s.nachbarn[v].see)), typ: w(["daimyo", "shinto", "bushi"].filter(x => f[x] > 0)) }; });
    return bonus && s.spieler[id].muenzen >= 3 && zf() < 0.5 ? { zuege, festung: w(Object.keys(s.provinzen)) } : { zuege };
  }
  if (mandat === "ausbilden" && s.auslage.length) { const karte = w(s.auslage).id; return { karte, provinz: zielFuerMonster(s, id, karte) }; }
  if (mandat === "verraten") {
    const ziele = [];
    Object.keys(s.provinzen).forEach(p => Object.entries(s.provinzen[p].figuren).forEach(([g, f]) => {
      if (g !== id) ["shinto", "bushi"].forEach(t => { if (f[t] > 0 && vorrat[t] > 0) ziele.push({ provinz: p, gegner: g, typ: t }); }); }));
    const t1 = ziele.length ? w(ziele) : null, t2 = t1 ? ziele.filter(x => x.gegner !== t1.gegner) : [];
    return { tausch: [t1, t2.length ? w(t2) : null].filter(Boolean) };
  }
  return {};
}
function ganzePartie(startwert, mitPruefung, anzahl) {
  const zf = rng(startwert * 7919), alle = [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }, { id: "c", clan: "schildkroete" }, { id: "d", clan: "libelle" }].slice(0, anzahl || 4);
  let s = R.neuesSpiel({ spieler: alle, startwert, brett, clans, karten: KARTEN });
  s = zug(s, { art: "schreine_losen", kami: KAMI });
  const zahl = { erfolg: {}, verzicht: 0, schritte: 0, startspieler: [], letzter: [], ende: null, verletzt: [] };
  const pruef = (s, wo) => {
    if (!mitPruefung) return;
    s.sitz.forEach(id => {
      if (!zehnM(s, id)) zahl.verletzt.push(wo + ": " + id + " " + JSON.stringify(R.figurenGesamt(s, id)) + " F" + (s.spieler[id].festungen + R.festungenAufKarte(s, id)));
      const p = s.spieler[id]; if (p.muenzen < 0 || p.ronin < 0 || p.sp < 0) zahl.verletzt.push(wo + ": negativ bei " + id);
    });
    if ([...s.ehre].sort().join("") !== [...s.sitz].sort().join("")) zahl.verletzt.push(wo + ": Ehrenleiste kaputt " + s.ehre);
  };
  for (let j = 0; j < 3; j++) {
    s = zug(s, { art: "phase_weiter" });                                   // Vorbereitung -> Tee
    if (zf() < 0.5) { const p = s.sitz[1 + Math.floor(zf() * (s.sitz.length - 1))]; s = zug(zug(s, { art: "buendnis_wunsch", spieler: s.sitz[0], partner: p }), { art: "buendnis_wunsch", spieler: p, partner: s.sitz[0] }); }   // Bündnis mit 50 %
    s = zug(s, { art: "phase_weiter" });                                   // Tee -> Politik
    zahl.startspieler.push(s.politik.am_zug);
    let sicherung = 0, letzter = null;
    while (R.PHASEN[s.phase] === "politik" && sicherung++ < 500) {
      const am = R.amZug(s);
      let z;
      if (am.art === "mandat_waehlen") { const h = R.mandatHand(s); z = { art: "mandat_waehlen", spieler: am.spieler, mandat: h[Math.floor(zf() * h.length)] }; letzter = am.spieler; }
      else {
        const art = am.art === "kami_ausfuehren" ? "kami" : "mandat", aktion = aktionFuer(s, am.spieler, art, am.mandat, zf);
        try { s = zug(s, { art: am.art, spieler: am.spieler, aktion }); zahl.schritte++; const leer = !Object.values(aktion).some(v => Array.isArray(v) ? v.length : v);
          if (!leer) zahl.erfolg[am.mandat || am.kami] = (zahl.erfolg[am.mandat || am.kami] || 0) + 1; pruef(s, "J" + j); continue; }
        catch (e) { zahl.verzicht++; z = { art: am.art, spieler: am.spieler, aktion: {} }; }
      }
      s = zug(s, z); zahl.schritte++; pruef(s, "J" + j);
    }
    zahl.letzter.push(letzter);
    let sich2 = 0;
    while (R.PHASEN[s.phase] === "krieg" && s.krieg && !s.krieg.fertig && sich2++ < 300) {
      const am = R.amZug(s);
      if (am.art === "gebot") {
        am.offen.forEach(id => { let rest = s.spieler[id].muenzen; const g = {}; R.VORTEILE.forEach(v => { const n = Math.floor(zf() * (rest + 1) * 0.6); g[v] = n; rest -= n; });
          s = zug(s, { art: "gebot", spieler: id, gebote: g }); pruef(s, "Gebot J" + j); });
        zahl.erfolg.schlacht = (zahl.erfolg.schlacht || 0) + 1;
      } else if (am.art === "kriegsvorteil") {
        const ja = zf() < 0.75, ziele = am.vorteil === "geisel" ? R.geiselZiele(s, am.spieler) : [];
        s = zug(s, { art: "kriegsvorteil", spieler: am.spieler, ja, ziel: ziele[Math.floor(zf() * ziele.length)] });
        if (ja) zahl.erfolg[am.vorteil] = (zahl.erfolg[am.vorteil] || 0) + 1; pruef(s, "Vorteil J" + j);
      } else if (am.art === "entschaedigung") {
        const sch = s.krieg.schlacht; s = zug(s, { art: "entschaedigung", spieler: am.spieler, extra: sch.teilnehmer.filter(x => x !== sch.sieger).slice(0, am.rest) });
        zahl.erfolg.rest = (zahl.erfolg.rest || 0) + 1; pruef(s, "Rest J" + j);
      } else break;
    }
    const r = R.anwenden(s, { art: "phase_weiter" });                      // nach dem Krieg -> Aufräumen
    s = r.stand; pruef(s, "Aufräumen J" + j);
    if (r.ereignisse[0].art === "spielende") zahl.ende = s;
    if (r.ereignisse[0].art !== "spielende") zahl.marker = (zahl.marker || 0) + Object.values(s.kriegsmarker).reduce((n, l) => n + l.length, 0);
    else if (mitPruefung && (Object.values(s.spieler).some(p => p.muenzen || p.ronin) || Object.keys(s.schreine).length || s.politik.stapel.length !== 10))
      zahl.verletzt.push("Aufräumen J" + j + " unvollständig");
  }
  zahl.stand = s;
  return zahl;
}
let verletzt = [], erfolg = {}, startOk = true, endeOk = true;
for (let sw = 1; sw <= 30; sw++) {
  const z = ganzePartie(sw, true);
  verletzt = verletzt.concat(z.verletzt);
  Object.entries(z.erfolg).forEach(([k, v]) => (erfolg[k] = (erfolg[k] || 0) + v));
  const sitz = z.stand.sitz, links = id => sitz[(sitz.indexOf(id) + 1) % sitz.length];
  if (z.startspieler[0] !== "a" || z.startspieler[1] !== links(z.letzter[0]) || z.startspieler[2] !== links(z.letzter[1])) startOk = false;
  if (!z.ende || z.stand.jahreszeit !== 3 || !wirft(() => zug(z.stand, { art: "phase_weiter" }))) endeOk = false;
}
pruefe("30 Zufallspartien mit Krieg: 10 Grundfiguren + jedes Monster einmal, 4 Festungen, nichts negativ, Ehrenleiste ganz, Aufräumen vollständig", verletzt.length === 0, verletzt.slice(0, 3).join(" | "));
const arten = ["rekrutieren", "marschieren", "ausbilden", "verraten"];
pruefe("Kein hohles Grün: jedes Mandat wurde in den Zufallspartien wirklich ausgeführt", arten.every(m => erfolg[m] > 20), JSON.stringify(erfolg));
pruefe("Kein hohles Grün: Schlachten mit Seppuku, Geisel, Ronin und Rest-Entschädigung kamen vor", ["schlacht", "seppuku", "geisel", "ronin", "rest"].every(m => erfolg[m] > 3), JSON.stringify(erfolg));
pruefe("Stapel: Frühling höchste Ehre, danach links vom letzten Mandat-Spieler", startOk, "falscher Startspieler");
pruefe("Nach 3 Jahreszeiten Spielende, danach kein Zug mehr", endeOk, "kein sauberes Ende");
// 1v1 (Wunsch der Gruppe 16.10.2026) – offiziell 3–5 Spieler (Regelheft S. 2), der Motor muss 2 trotzdem sauber tragen
{
  let v2 = [], ende2 = true, schlacht2 = 0;
  for (let sw = 101; sw <= 120; sw++) {
    const z = ganzePartie(sw, true, 2);
    v2 = v2.concat(z.verletzt); schlacht2 += z.erfolg.schlacht || 0;
    if (!z.ende || z.stand.jahreszeit !== 3 || !wirft(() => zug(z.stand, { art: "phase_weiter" }))) ende2 = false;
  }
  pruefe("1v1: 20 Zufallspartien mit 2 Spielern bis zur Winterwertung – Figuren, Festungen, nichts negativ, Ehrenleiste, Aufräumen", v2.length === 0, v2.slice(0, 3).join(" | "));
  pruefe("1v1: jede Partie endet nach 3 Jahreszeiten, danach kein Zug mehr", ende2, "kein sauberes Ende");
  pruefe("1v1: Kein hohles Grün – es gab Schlachten", schlacht2 > 5, "Schlachten: " + schlacht2);
  let s2 = zug(R.neuesSpiel({ spieler: [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }], startwert: 5, brett, clans, karten: KARTEN }), { art: "schreine_losen", kami: KAMI });
  s2 = zug(s2, { art: "phase_weiter" });
  pruefe("1v1: 4 Kriegsprovinzen (Spielerzahl + 2, Regelheft S. 10)", s2.kriegsprovinzen.length === 4, "Kriegsprovinzen: " + s2.kriegsprovinzen.length);
}
const w1 = ganzePartie(9, false).stand, w2 = ganzePartie(9, false).stand;
pruefe("Ganze Partie wiederholt ergibt dieselbe Prüfsumme", R.pruefsumme(w1) === R.pruefsumme(w2), R.pruefsumme(w1) + " ≠ " + R.pruefsumme(w2));
// Gegenprobe zur Erhaltungsprüfung: eine verschwundene Figur muss auffallen
const weg = JSON.parse(JSON.stringify(w1)); const pv = Object.keys(weg.provinzen).find(p => weg.provinzen[p].figuren.a && weg.provinzen[p].figuren.a.bushi);
if (pv) weg.provinzen[pv].figuren.a.bushi--; else weg.spieler.a.vorrat.bushi--;
pruefe("Gegenprobe: verschwundene Figur fällt der Erhaltungsprüfung auf", !zehn(weg, "a"), "nicht erkannt");
pruefe("Politik lässt sich nicht überspringen", wirft(() => zug(p0, { art: "phase_weiter" })), "kein Fehler");

// 14. Korrektur-Züge (Krieg nachtragen) und Profil „mitzählen"
const kz = zug(zug(zug(a, { art: "phase_weiter" }), { art: "phase_weiter" }), { art: "korrektur", spieler: "c", feld: "ehre", um: 1 });
pruefe("Korrektur Ehre: Bonsai einen Platz hoch (a b c -> a c b)", kz.ehre.join("") === "acb", kz.ehre.join(""));
const kz1 = zug(kz, { art: "figur_korrektur", spieler: "a", provinz: "edo", typ: "bushi", um: -1 });
const mitSchrein = JSON.parse(JSON.stringify(kz1)); mitSchrein.kami = ["amaterasu", "fujin", "hachiman", "raijin"];
const kz2b = zug(mitSchrein, { art: "figur_korrektur", spieler: "a", schrein: "amaterasu", typ: "shinto", um: 1 });
pruefe("Figur-Korrektur: Bushi weg, Shinto auf Schrein, Bestand bleibt 10", !kz1.provinzen.edo.figuren.a.bushi && kz2b.schreine.amaterasu.a === 1 && zehn(kz2b, "a"), JSON.stringify(kz1.provinzen.edo.figuren.a));
pruefe("Gegenprobe: Shinto auf einen Schrein, der nicht ausliegt, geht nicht", wirft(() => zug(kz1, { art: "figur_korrektur", spieler: "a", schrein: "amaterasu", typ: "shinto", um: 1 })), "kein Fehler");
pruefe("Gegenprobe: Figur wegnehmen, die nicht dasteht, geht nicht", wirft(() => zug(kz1, { art: "figur_korrektur", spieler: "a", provinz: "edo", typ: "bushi", um: -1 })), "kein Fehler");
const kz3 = zug(kz, { art: "geisel_korrektur", halter: "b", besitzer: "a", provinz: "edo", typ: "bushi", um: 1 });
pruefe("Geisel: Koi-Bushi bei Lotus, Bestand bleibt 10", kz3.geiseln.b.length === 1 && !kz3.provinzen.edo.figuren.a.bushi && zehn(kz3, "a"), JSON.stringify(kz3.geiseln));
pruefe("Gegenprobe: Daimyo als Geisel geht nicht", wirft(() => zug(kz, { art: "geisel_korrektur", halter: "b", besitzer: "a", provinz: "edo", typ: "daimyo", um: 1 })), "kein Fehler");
const kz4 = zug(kz, { art: "festung_korrektur", spieler: "a", provinz: "edo", um: -1 });
pruefe("Festung-Korrektur: Festung zurück in den Vorrat (4 bleiben 4)", kz4.spieler.a.festungen === 4 && !kz4.provinzen.edo.festungen.a && zehn(kz4, "a"), JSON.stringify(kz4.spieler.a.festungen));
const mz = R.neuesSpiel({ spieler, startwert: 3, brett, clans, profil: "mitzaehlen" });
let mzs = mz; for (let i = 0; i < 4; i++) mzs = zug(mzs, { art: "phase_weiter" });
pruefe("Mitzählen: „Weiter“ schaltet nur (4× = Sommer, Vorbereitung), kein Einkommen", mzs.jahreszeit === 1 && mzs.phase === 0 && mzs.spieler.a.muenzen === 0, mzs.jahreszeit + "/" + mzs.phase + "/" + mzs.spieler.a.muenzen);
let mzp = mz; for (let i = 0; i < 2; i++) mzp = zug(mzp, { art: "phase_weiter" });
pruefe("Mitzählen: Politik lässt sich überspringen", R.PHASEN[zug(mzp, { art: "phase_weiter" }).phase] === "krieg", "nicht übersprungen");
pruefe("Gegenprobe: im Mitzählen gibt es keine Mandate", wirft(() => zug(mzp, { art: "mandat_waehlen", spieler: "a", mandat: "ernten" })), "kein Fehler");
const mzt = zug(zug(zug(mz, { art: "phase_weiter" }), { art: "buendnis_wunsch", spieler: "a", partner: "b" }), { art: "buendnis_wunsch", spieler: "b", partner: "a" });
let mzt2 = mzt; for (let i = 0; i < 4; i++) mzt2 = zug(mzt2, { art: "phase_weiter" });
pruefe("Mitzählen: Bündnis in der Teezeremonie geht, nächste Teezeremonie beginnt ohne Bündnis", mzt.buendnisse.length === 1 && mzt2.buendnisse.length === 0 && R.PHASEN[mzt2.phase] === "tee", JSON.stringify(mzt2.buendnisse));
let mze = mz; for (let i = 0; i < 12; i++) mze = zug(mze, { art: "phase_weiter" });
pruefe("Mitzählen: nach 3 Jahreszeiten Spielende", mze.jahreszeit === 3 && wirft(() => zug(mze, { art: "phase_weiter" })), mze.jahreszeit);

// 15. Monster-Figuren (Regelheft S. 7, 16, 18): Kauf beschwört, Erhalt, Stärke, Verrat Monster gegen Monster
const MK = { fruehling: [{ id: "oni-of-skulls", kosten: 2, art: "monster" }, { id: "river-dragon", kosten: 3, art: "monster" }, { id: "komainu", kosten: 2, art: "monster" },
  { id: "justice", kosten: 1, art: "tugend" }], sommer: [], herbst: [] };
const mk0 = politik({ am_zug: "a", stapel: ["ausbilden"], karten: MK });
const mk1 = zug(mk0, { art: "mandat_waehlen", spieler: "a", mandat: "ausbilden" });              // Reihe a, b, c
pruefe("Gegenprobe: Monster kaufen ohne Zielprovinz geht nicht (Koi hat eine Festung)", wirft(() => zug(mk1, { art: "mandat_ausfuehren", spieler: "a", aktion: { karte: "river-dragon" } })), "kein Fehler");
pruefe("Gegenprobe: Monster in Provinz ohne eigene Festung geht nicht", wirft(() => zug(mk1, { art: "mandat_ausfuehren", spieler: "a", aktion: { karte: "river-dragon", provinz: "kyoto" } })), "kein Fehler");
const mk2 = zug(mk1, { art: "mandat_ausfuehren", spieler: "a", aktion: { karte: "river-dragon", provinz: "edo" } });
// Komainu auf einen Schrein (FAQ 2.0: Monster UND Shinto; Regelheft S. 14: Shinto beim Beschwören auf einen Schrein) – Flo 17.12.2026
const KMI = ["amaterasu", "susanoo", "hachiman", "raijin"], kmB = Object.assign(JSON.parse(JSON.stringify(mk1)), { kami: KMI });
const kmS = zug(kmB, { art: "mandat_ausfuehren", spieler: "a", aktion: { karte: "komainu", schrein: KMI[1] } });
pruefe("Komainu: beim Kauf auf einen Schrein, zählt dort 1 wie ein Shinto, 10 Figuren + Monster stimmen",
  R.staerke(kmS, { schrein: KMI[1] }).a === 1 && R.figurenGesamt(kmS, "a").monster.includes("komainu") && zehn(kmS, "a") && !Object.values(kmS.provinzen).some(p => ((p.figuren.a || {}).monster || []).length),
  JSON.stringify(R.staerke(kmS, { schrein: KMI[1] })) + " " + JSON.stringify(R.figurenGesamt(kmS, "a")));
pruefe("Gegenprobe: ein anderes Monster darf nicht auf einen Schrein", wirft(() => zug(kmB, { art: "mandat_ausfuehren", spieler: "a", aktion: { karte: "river-dragon", schrein: KMI[1] } })), "kein Fehler");
const kmV = Object.assign(JSON.parse(JSON.stringify(mk0)), { kami: KMI }); kmV.spieler.a.vorrat.monster.push("komainu");
const kmV2 = mandatRunde(Object.assign(kmV, { politik: Object.assign(kmV.politik, { stapel: ["rekrutieren"].concat(kmV.politik.stapel.slice(1)) }) }), "a", "rekrutieren",
  { a: { rufen: [{ provinz: "edo", typ: "monster:komainu", schrein: kmV.kami[0] }] } });
const kmK = zug(kmS, { art: "figur_korrektur", spieler: "a", schrein: KMI[1], typ: "monster:komainu", um: -1 });
pruefe("Komainu: per Korrektur vom Schrein zurück in den Vorrat", !R.staerke(kmK, { schrein: KMI[1] }).a && kmK.spieler.a.vorrat.monster.includes("komainu"), JSON.stringify(kmK.spieler.a.vorrat.monster));
pruefe("Komainu: beim Rekrutieren aus dem Vorrat auf einen Schrein", R.staerke(kmV2, { schrein: kmV.kami[0] }).a === 1 && !kmV2.spieler.a.vorrat.monster.includes("komainu"),
  JSON.stringify(R.staerke(kmV2, { schrein: kmV.kami[0] })) + " " + JSON.stringify(kmV2.spieler.a.vorrat.monster));
pruefe("Flussdrache gekauft (3-1 = 2 Münzen) und sofort in Edo", mk2.spieler.a.muenzen === 3 && mk2.provinzen.edo.figuren.a.monster.includes("river-dragon"), JSON.stringify(mk2.provinzen.edo.figuren.a));
pruefe("Stärke in Edo: Daimyo 1 + Bushi 1 + Flussdrache 5 = 7", R.staerke(mk2, { provinz: "edo" }).a === 7, JSON.stringify(R.staerke(mk2, { provinz: "edo" })));
pruefe("Erhalt: 10 Grundfiguren + jedes gekaufte Monster genau einmal", zehnM(mk2, "a"), JSON.stringify(R.figurenGesamt(mk2, "a")));
// Oni der Schädel: 3 Stärke, wo der Besitzer die niedrigste Ehre hat (Ehre a b c -> Bonsai unten)
const os = JSON.parse(JSON.stringify(mk0)); os.spieler.c.vorrat.monster = ["oni-of-skulls"]; os.spieler.c.karten = ["oni-of-skulls"]; os.kartenArt["oni-of-skulls"] = "monster";
os.provinzen.kyushu.figuren.c.monster = []; const os1 = zug(os, { art: "figur_korrektur", spieler: "c", provinz: "kyushu", typ: "monster:oni-of-skulls", um: 1 });
pruefe("Oni der Schädel: allein in Kyushu = niedrigste Ehre -> 3 (+ Daimyo + Bushi = 5)", R.staerke(os1, { provinz: "kyushu" }).c === 5, JSON.stringify(R.staerke(os1, { provinz: "kyushu" })));
const os2 = JSON.parse(JSON.stringify(os1)); os2.ehre = ["c", "a", "b"]; os2.provinzen.kyushu.figuren.b = { daimyo: 0, shinto: 0, bushi: 1, monster: [] }; os2.spieler.b.vorrat.bushi--;
pruefe("Gegenprobe: mit Bonsai oben und Lotus in Kyushu nur 1 (= 3)", R.staerke(os2, { provinz: "kyushu" }).c === 3, JSON.stringify(R.staerke(os2, { provinz: "kyushu" })));

// 16. Krieg ohne Schlacht (S. 21): leer -> Marker weg; einer -> nimmt; nur zwei Verbündete -> größere Stärke
// 17. Schlacht – Beispiel S. 24–25 (Nagato: Schildkröte c, Koi a, Lotus b; Lotus+Schildkröte verbündet)
function kriegsBeispiel() {
  const drei = [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }, { id: "c", clan: "schildkroete" }];
  let s = politik({ spieler: drei, am_zug: "a", stapel: ["ernten"], schritt: 8, buendnisse: [["b", "c"]] });
  s.kriegsprovinzen = ["nagato"]; s.ehre = ["a", "b", "c"];
  for (const p of Object.values(s.provinzen)) { p.figuren = {}; p.festungen = {}; }
  ["a", "b", "c"].forEach(id => { s.spieler[id].vorrat = { daimyo: 1, shinto: 3, bushi: 6, monster: [] }; s.spieler[id].festungen = 4; });
  s.spieler.c.karten = ["oni-of-skulls"]; s.kartenArt["oni-of-skulls"] = "monster";
  s.provinzen.nagato.figuren = { c: { daimyo: 0, shinto: 0, bushi: 1, monster: ["oni-of-skulls"] }, a: { daimyo: 1, shinto: 0, bushi: 1, monster: [] }, b: { daimyo: 0, shinto: 1, bushi: 0, monster: [] } };
  s.spieler.c.vorrat.bushi--; s.spieler.a.vorrat.daimyo--; s.spieler.a.vorrat.bushi--; s.spieler.b.vorrat.shinto--;
  s = mandatRunde(s, "a", "ernten");                                    // letzter Mandat-Zug -> Kami-Zug (leer) -> Krieg
  ["a", "b", "c"].forEach(id => { s.spieler[id].ronin = { a: 2, b: 3, c: 1 }[id]; s.spieler[id].muenzen = { a: 8, b: 6, c: 4 }[id]; });
  s.spieler.c.sp = 5; s.spieler.a.sp = 0; s.spieler.b.sp = 0;
  return s;
}
const kb = kriegsBeispiel();
pruefe("Krieg beginnt nach dem 3. Kami-Zug, Schlacht in Nagato mit allen dreien", R.PHASEN[kb.phase] === "krieg" && kb.krieg.schlacht && kb.krieg.schlacht.teilnehmer.slice().sort().join("") === "abc",
  JSON.stringify(kb.krieg));
pruefe("Stärke vor der Schlacht: Schildkröte 4, Koi 2, Lotus 1", JSON.stringify(R.staerke(kb, { provinz: "nagato" })) === JSON.stringify({ c: 4, a: 2, b: 1 }), JSON.stringify(R.staerke(kb, { provinz: "nagato" })));
pruefe("Gegenprobe: Gebot über die eigenen Münzen geht nicht", wirft(() => zug(kb, { art: "gebot", spieler: "c", gebote: { geisel: 5 } })), "kein Fehler");
let k = zug(kb, { art: "gebot", spieler: "b", gebote: { seppuku: 1, geisel: 3, ronin: 2, dichter: 0 } });
k = zug(k, { art: "gebot", spieler: "a", gebote: { seppuku: 0, geisel: 0, ronin: 1, dichter: 3 } });
pruefe("Vor dem letzten Gebot ist nichts aufgedeckt", k.krieg.schlacht.schritt === "bieten" && k.spieler.b.muenzen === 6, k.krieg.schlacht.schritt);
k = zug(k, { art: "gebot", spieler: "c", gebote: { seppuku: 0, geisel: 3, ronin: 0, dichter: 1 } });
pruefe("Seppuku gewinnt Lotus (1 Münze) und wird gefragt", R.amZug(k).art === "kriegsvorteil" && R.amZug(k).spieler === "b" && k.krieg.schlacht.schritt === "seppuku", JSON.stringify(R.amZug(k)));
k = zug(k, { art: "kriegsvorteil", spieler: "b", ja: true });
pruefe("Seppuku: Lotus-Shinto tot, +1 SP, +1 Ehre (a b c -> b a c)", k.spieler.b.sp === 1 && k.ehre.join("") === "bac" && !((k.provinzen.nagato.figuren.b || {}).shinto), k.ehre.join("") + " SP " + k.spieler.b.sp);
pruefe("Geisel: Gleichstand 3:3, Lotus hat mehr Ehre und wird gefragt", R.amZug(k).spieler === "b" && k.krieg.schlacht.schritt === "geisel", JSON.stringify(R.amZug(k)));
pruefe("Gegenprobe: Daimyo als Geisel geht nicht", wirft(() => zug(k, { art: "kriegsvorteil", spieler: "b", ja: true, ziel: { besitzer: "a", typ: "daimyo" } })), "kein Fehler");
k = zug(k, { art: "kriegsvorteil", spieler: "b", ja: true, ziel: { besitzer: "c", typ: "monster:oni-of-skulls" } });
pruefe("Geisel: Oni der Schädel zu Lotus, 1 SP von der Schildkröte gestohlen", k.geiseln.b.length === 1 && k.spieler.c.sp === 4 && k.spieler.b.sp === 2, JSON.stringify(k.geiseln) + " " + k.spieler.c.sp + "/" + k.spieler.b.sp);
k = zug(k, { art: "kriegsvorteil", spieler: "b", ja: true });                       // Ronin: 3 dazu
pruefe("Ausgang: Lotus gewinnt mit 3 (Ronin), nimmt den Nagato-Marker", (k.kriegsmarker.b || []).some(m => m.provinz === "nagato"), JSON.stringify(k.kriegsmarker));
pruefe("Koi-Figuren tot (zurück im Vorrat), Schildkröten-Bushi lebt (Verbündete des Siegers)",
  !k.provinzen.nagato.figuren.a && k.provinzen.nagato.figuren.c && k.provinzen.nagato.figuren.c.bushi === 1 && k.spieler.a.vorrat.daimyo === 1, JSON.stringify(k.provinzen.nagato.figuren));
pruefe("Dichter: Koi gewinnt (3:1) und bekommt 3 SP (1 Seppuku + 2 eigene)", k.spieler.a.sp === 3, "Koi SP " + k.spieler.a.sp);
pruefe("Entschädigung: Lotus 6 Münzen -> je 3 an Koi und Schildkröte (Koi 8-4+3 = 7, Schildkröte 4-4+3 = 3, Lotus 0)",
  k.spieler.a.muenzen === 7 && k.spieler.c.muenzen === 3 && k.spieler.b.muenzen === 0, [k.spieler.a.muenzen, k.spieler.b.muenzen, k.spieler.c.muenzen].join("/"));
pruefe("Alle behalten ihre Figuren (Geisel und Tote mitgezählt)", ["a", "b", "c"].every(id => zehnM(k, id)), JSON.stringify(R.figurenGesamt(k, "c")));
pruefe("Krieg vorbei -> „Weiter“ räumt auf", k.krieg.fertig === true && R.PHASEN[zug(k, { art: "phase_weiter" }).phase] === "aufbau", JSON.stringify(k.krieg));
pruefe("Gegenprobe: vor Kriegsende kein Aufräumen", wirft(() => zug(kb, { art: "phase_weiter" })), "kein Fehler");
// Gegenprobe zum Ehren-Gleichstand: ohne Seppuku (Lotus verzichtet) bleibt Koi oben -> Geisel-Gleichstand gewinnt trotzdem Lotus (b vor c)
// 18. Winterwertung (S. 25): Marker 1/2/3 SP, Satz-Bonus 3–4 -> 10, 5–6 -> 20, 7–8 -> 30

// Gegenprobe Ehren-Zeitpunkt: verzichtet Lotus auf Seppuku, bleibt Koi oben – Geisel-Gleichstand Lotus/Schildkröte gewinnt trotzdem Lotus
let sk2 = zug(zug(zug(kb, { art: "gebot", spieler: "b", gebote: { seppuku: 1, geisel: 3, ronin: 2 } }), { art: "gebot", spieler: "a", gebote: { ronin: 1, dichter: 3 } }), { art: "gebot", spieler: "c", gebote: { geisel: 3, dichter: 1 } });
sk2 = zug(sk2, { art: "kriegsvorteil", spieler: "b", ja: false });
pruefe("Seppuku verzichtet: Ehre bleibt a b c, Geisel fragt Lotus", sk2.ehre.join("") === "abc" && R.amZug(sk2).spieler === "b" && sk2.krieg.schlacht.schritt === "geisel", sk2.ehre.join("") + " " + JSON.stringify(R.amZug(sk2)));
// Seppuku ändert den Gleichstand: Koi und Lotus bieten je 2 auf Geisel; ohne Seppuku gewinnt Koi (oben), mit Lotus-Seppuku gewinnt Lotus
const k3a = zug(zug(zug(kb, { art: "gebot", spieler: "b", gebote: { seppuku: 1, geisel: 2 } }), { art: "gebot", spieler: "a", gebote: { geisel: 2 } }), { art: "gebot", spieler: "c", gebote: {} });
const k3ja = zug(k3a, { art: "kriegsvorteil", spieler: "b", ja: true }), k3nein = zug(k3a, { art: "kriegsvorteil", spieler: "b", ja: false });
pruefe("Seppuku hebt die Ehre und gewinnt danach den Geisel-Gleichstand (Lotus statt Koi)", R.amZug(k3ja).spieler === "b" && R.amZug(k3nein).spieler === "a", R.amZug(k3ja).spieler + "/" + R.amZug(k3nein).spieler);
// Entschädigung mit Rest: Sieger hat 3 geboten, 2 Verlierer -> je 1, 1 Münze Rest nach Wahl
const k4 = zug(zug(zug(kb, { art: "gebot", spieler: "c", gebote: { dichter: 3 } }), { art: "gebot", spieler: "a", gebote: {} }), { art: "gebot", spieler: "b", gebote: {} });
pruefe("Schildkröte gewinnt (Stärke 4), 3 Münzen auf 2 Verlierer: je 1, Rest wird gefragt", R.amZug(k4).art === "entschaedigung" && R.amZug(k4).rest === 1 && k4.spieler.a.muenzen === 9 && k4.spieler.b.muenzen === 7,
  JSON.stringify(R.amZug(k4)) + " " + k4.spieler.a.muenzen + "/" + k4.spieler.b.muenzen);
pruefe("Gegenprobe: Rest an den Sieger selbst geht nicht", wirft(() => zug(k4, { art: "entschaedigung", spieler: "c", extra: ["c"] })), "kein Fehler");
const k4b = zug(k4, { art: "entschaedigung", spieler: "c", extra: ["b"] });
pruefe("Rest an Lotus: Koi 9, Lotus 8; Koi-Figuren tot, Lotus als Verbündete der Schildkröte lebt", k4b.spieler.a.muenzen === 9 && k4b.spieler.b.muenzen === 8 && !!k4b.provinzen.nagato.figuren.b && !k4b.provinzen.nagato.figuren.a,
  k4b.spieler.a.muenzen + "/" + k4b.spieler.b.muenzen + " " + JSON.stringify(k4b.provinzen.nagato.figuren));
pruefe("Gegenprobe: Geschenke im Krieg gesperrt", wirft(() => zug(kb, { art: "geben", von: "a", an: "b", muenzen: 1 })), "kein Fehler");
// Krieg ohne Schlacht (S. 21)
function kampflos(fig, bund) {
  const drei = [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }, { id: "c", clan: "schildkroete" }];
  let s = politik({ spieler: drei, am_zug: "a", stapel: ["ernten"], schritt: 8, buendnisse: bund || [] });
  s.kriegsprovinzen = ["kyoto"]; for (const p of Object.values(s.provinzen)) { p.figuren = {}; p.festungen = {}; }   // ohne Festungen: Schildkröten-Festung zählt sonst als Stärke
  Object.entries(fig).forEach(([id, n]) => { s.provinzen.kyoto.figuren[id] = { daimyo: 0, shinto: 0, bushi: n, monster: [] }; s.spieler[id].vorrat.bushi -= n; s.spieler[id].vorrat.daimyo = 1; });
  ["a", "b", "c"].forEach(id => { if (!fig[id]) s.spieler[id].vorrat.daimyo = 1; s.spieler[id].vorrat.bushi = 6 - (fig[id] || 0); });
  return mandatRunde(s, "a", "ernten");
}
const kl0 = kampflos({});
pruefe("Krieg: Provinz ohne Stärke -> Marker weg, Krieg sofort vorbei", kl0.krieg.fertig && !Object.keys(kl0.kriegsmarker).length, JSON.stringify(kl0.krieg));
const kl1 = kampflos({ b: 1 });
pruefe("Krieg: nur einer da -> er nimmt den Marker kampflos", (kl1.kriegsmarker.b || []).length === 1 && kl1.krieg.fertig, JSON.stringify(kl1.kriegsmarker));
const kl2 = kampflos({ b: 1, c: 1 }, [["b", "c"]]);
pruefe("Krieg: nur zwei Verbündete, Gleichstand -> höhere Ehre (Lotus) nimmt ihn, keine Schlacht", (kl2.kriegsmarker.b || []).length === 1 && kl2.krieg.fertig, JSON.stringify(kl2.kriegsmarker));
const kl3 = kampflos({ b: 1, c: 1 });
pruefe("Gegenprobe: zwei Nicht-Verbündete -> Schlacht", !!kl3.krieg.schlacht && !kl3.krieg.fertig, JSON.stringify(kl3.krieg));
// Feste Stärke-Karten: Weg des Katana (Bushi 2), Pfad des Drachen (Daimyo +3)
const st = R.neuesSpiel({ spieler, startwert: 3, brett, clans });
const stk = JSON.parse(JSON.stringify(st)); stk.spieler.a.karten = ["way-of-the-katana", "path-of-the-dragon"];
pruefe("Katana + Pfad des Drachen: Koi in Edo = Daimyo 4 + Bushi 2 = 6", R.staerke(stk, { provinz: "edo" }).a === 6, JSON.stringify(R.staerke(stk, { provinz: "edo" })));
pruefe("Gegenprobe: ohne Karten 2", R.staerke(st, { provinz: "edo" }).a === 2, JSON.stringify(R.staerke(st, { provinz: "edo" })));
// Yurei zählt als Daimyo: weder Geisel noch Verrat
const yu = JSON.parse(JSON.stringify(st)); yu.spieler.b.karten = ["yurei"]; yu.kartenArt.yurei = "monster"; yu.provinzen.nagato.figuren.b.monster = ["yurei"];
pruefe("Yurei: Stärke 2 und als Daimyo vor Geisel geschützt", R.staerke(yu, { provinz: "nagato" }).b === 4 && wirft(() => zug(yu, { art: "geisel_korrektur", halter: "a", besitzer: "b", provinz: "nagato", typ: "monster:yurei", um: 1 })), JSON.stringify(R.staerke(yu, { provinz: "nagato" })));
// 18. Winterwertung (S. 25)
function winter(marker, sp, ehre, bund) {
  let s = R.neuesSpiel({ spieler, startwert: 4, brett, clans });
  s.jahreszeit = 2; s.phase = 3; s.krieg = { i: 0, schlacht: null, fertig: true };
  s.kriegsmarker = marker; Object.entries(sp).forEach(([id, n]) => (s.spieler[id].sp = n)); if (ehre) s.ehre = ehre; s.buendnisse = bund || [];
  return R.anwenden(s, { art: "phase_weiter" });
}
const mk = (l, jz) => l.map(p => ({ provinz: p, jahreszeit: jz }));
const wi = winter({ a: mk(["edo", "kyoto", "oshu"], "fruehling").concat(mk(["edo"], "herbst")), b: mk(["nagato"], "sommer") }, { a: 10, b: 20, c: 5 });
pruefe("Winter: Koi 3×1 + 1×3 = 6 SP Marker + 10 Bonus (3 verschiedene) = 26; Lotus 2 SP = 22", wi.stand.spieler.a.sp === 26 && wi.stand.spieler.b.sp === 22 && wi.ereignisse.some(e => e.art === "wertung"),
  wi.stand.spieler.a.sp + "/" + wi.stand.spieler.b.sp);
pruefe("Sieger Koi (26)", JSON.stringify(wi.stand.wertung.sieger) === '["a"]', JSON.stringify(wi.stand.wertung.sieger));
const wi5 = winter({ c: mk(["edo", "kyoto", "oshu", "kansai", "nagato"], "fruehling") }, { a: 0, b: 0, c: 0 });
pruefe("Satz-Bonus: 5 verschiedene -> 20 (+5 Marker = 25)", wi5.stand.spieler.c.sp === 25, String(wi5.stand.spieler.c.sp));
const wg = winter({}, { a: 10, b: 10, c: 3 }, ["b", "a", "c"]);
pruefe("Gleichstand 10:10 -> höhere Ehre (Lotus) gewinnt allein", JSON.stringify(wg.stand.wertung.sieger) === '["b"]', JSON.stringify(wg.stand.wertung.sieger));
const wb = winter({}, { a: 10, b: 10, c: 3 }, ["b", "a", "c"], [["a", "b"]]);
pruefe("Gegenprobe: verbündete Gleichstände teilen den Sieg", wb.stand.wertung.sieger.slice().sort().join("") === "ab", JSON.stringify(wb.stand.wertung.sieger));

// 19. Alte Spielstände (Fassung 1) werden aufgewertet
const altStand = JSON.parse(JSON.stringify(R.neuesSpiel({ spieler, startwert: 5, brett, clans })));
altStand.version = 1; delete altStand.kriegsmarker; delete altStand.krieg; delete altStand.kartenArt;
altStand.sitz.forEach(id => delete altStand.spieler[id].vorrat.monster); Object.values(altStand.provinzen).forEach(p => Object.values(p.figuren).forEach(f => delete f.monster));
const neuStand = R.aufwerten(altStand);
pruefe("Fassung 1 -> 2: Monster-Vorrat, Kriegsmarker, Erhalt stimmen", neuStand.version === 2 && Array.isArray(neuStand.spieler.a.vorrat.monster) && ["a", "b", "c"].every(id => zehnM(neuStand, id)), JSON.stringify(neuStand.spieler.a.vorrat));
const altKrieg = JSON.parse(JSON.stringify(altStand)); altKrieg.phase = 3;
pruefe("Fassung 1 im Krieg: gilt als erledigt, „Weiter“ räumt auf", R.PHASEN[zug(R.aufwerten(altKrieg), { art: "phase_weiter" }).phase] === "aufbau", "nicht aufgeräumt");
pruefe("Gegenprobe: Fassung 2 bleibt unverändert", R.pruefsumme(R.aufwerten(neuStand)) === R.pruefsumme(neuStand), "verändert");

// 20. Weitere feste Stärke-Karten (Kartentext in daten/karten.js) – je mit Gegenprobe
const ws = R.neuesSpiel({ spieler, startwert: 3, brett, clans });
const mitKarten = (id, karten, art) => { const s = JSON.parse(JSON.stringify(ws)); s.spieler[id].karten = karten.slice(); karten.forEach(k => (s.kartenArt[k] = (art || {})[k] || "verbesserung")); return s; };
const fig = (s, prov, id, f) => { s.provinzen[prov].figuren[id] = Object.assign({ daimyo: 0, shinto: 0, bushi: 0, monster: [] }, f); return s; };
const loewe = mitKarten("a", ["path-of-the-lion"]);
pruefe("Pfad des Löwen: Daimyo +1 (Koi in Edo: 2 + 1 = 3)", R.staerke(loewe, { provinz: "edo" }).a === 3, JSON.stringify(R.staerke(loewe, { provinz: "edo" })));
const beg = fig(mitKarten("a", ["path-of-the-favored"]), "edo", "a", { daimyo: 1, bushi: 1, shinto: 1 });
pruefe("Pfad der Begünstigten: Shinto 3, wo Koi die höchste Ehre hat (1 + 1 + 3 = 5)", R.staerke(beg, { provinz: "edo" }).a === 5, JSON.stringify(R.staerke(beg, { provinz: "edo" })));
const beg2 = fig(JSON.parse(JSON.stringify(beg)), "edo", "b", { bushi: 1 }); beg2.ehre = ["b", "a", "c"];
pruefe("Gegenprobe: Lotus mit höherer Ehre in Edo -> Shinto nur 1 (= 3)", R.staerke(beg2, { provinz: "edo" }).a === 3, JSON.stringify(R.staerke(beg2, { provinz: "edo" })));
const blut = fig(mitKarten("c", ["oni-of-blood"], { "oni-of-blood": "monster" }), "kyushu", "c", { daimyo: 1, bushi: 1, monster: ["oni-of-blood"] });
const blut2 = fig(JSON.parse(JSON.stringify(blut)), "kyushu", "a", { bushi: 1 }); blut2.ehre = ["c", "a", "b"];
pruefe("Oni des Blutes: 4 bei niedrigster Ehre in der Provinz, sonst 2 (6 / 4)", R.staerke(blut, { provinz: "kyushu" }).c === 6 && R.staerke(blut2, { provinz: "kyushu" }).c === 4,
  R.staerke(blut, { provinz: "kyushu" }).c + "/" + R.staerke(blut2, { provinz: "kyushu" }).c);
const bisha = fig(mitKarten("a", ["bishamon"], { bishamon: "gluecksgott" }), "edo", "a", { daimyo: 1, bushi: 1, monster: ["bishamon"] });
const bisha2 = fig(JSON.parse(JSON.stringify(bisha)), "edo", "b", { monster: ["komainu"] }); bisha2.spieler.b.karten = ["komainu"]; bisha2.kartenArt.komainu = "monster";
pruefe("Bishamon: 4 nur mit gegnerischem Monster in der Provinz (3 / 6)", R.staerke(bisha, { provinz: "edo" }).a === 3 && R.staerke(bisha2, { provinz: "edo" }).a === 6,
  R.staerke(bisha, { provinz: "edo" }).a + "/" + R.staerke(bisha2, { provinz: "edo" }).a);
const krieger = fig(mitKarten("a", ["sacred-warrior", "justice", "mercy"], { "sacred-warrior": "monster", justice: "tugend", mercy: "tugend" }), "edo", "a", { daimyo: 1, bushi: 1, monster: ["sacred-warrior"] });
pruefe("Heiliger Krieger: 1 + 1 je Tugendkarte (2 Tugenden -> 3; Edo 5)", R.staerke(krieger, { provinz: "edo" }).a === 5, JSON.stringify(R.staerke(krieger, { provinz: "edo" })));
const daiko = fig(mitKarten("a", ["daikokuten"], { daikokuten: "gluecksgott" }), "edo", "a", { daimyo: 1, bushi: 1, monster: ["daikokuten"] });
pruefe("Daikokuten: 8 beim Ernten, sonst 1 (10 / 3)", R.staerke(daiko, { provinz: "edo" }, "ernte").a === 10 && R.staerke(daiko, { provinz: "edo" }).a === 3,
  R.staerke(daiko, { provinz: "edo" }, "ernte").a + "/" + R.staerke(daiko, { provinz: "edo" }).a);
// 21. Kami mit Wahl bzw. Münzen: Tsukuyomi, Fujin, Ryujin (S. 19)
function kamiRunde(kamiListe, setze, karten) {
  let s = politik({ am_zug: "b", stapel: ["ernten"], schritt: 2, kami: kamiListe, karten });
  setze(s); return mandatRunde(s, "b", "ernten");
}
const ts = kamiRunde(["tsukuyomi", "amaterasu", "hachiman", "susanoo"], s => { s.schreine.tsukuyomi = { c: 1 }; s.spieler.c.vorrat.shinto--; });
pruefe("Tsukuyomi: Bonsai bekommt 2 Münzen (4 + 1 Ernte + 2 = 7)", ts.spieler.c.muenzen === 7, String(ts.spieler.c.muenzen));
const fu = kamiRunde(["fujin", "amaterasu", "hachiman", "susanoo"], s => { s.schreine.fujin = { a: 1 }; s.spieler.a.vorrat.shinto--; });
const fu2 = zug(fu, { art: "kami_ausfuehren", spieler: "a", aktion: { zuege: [{ von: "edo", nach: "kyoto", typ: "bushi" }, { von: "kyoto", nach: "kansai", typ: "bushi" }] } });
pruefe("Fujin: dieselbe Figur zieht zweimal (Edo -> Kyoto -> Kansai)", fu2.provinzen.kansai.figuren.a && fu2.provinzen.kansai.figuren.a.bushi === 1, JSON.stringify(fu2.provinzen.kansai.figuren));
pruefe("Gegenprobe: Fujin mit 3 Bewegungen geht nicht", wirft(() => zug(fu, { art: "kami_ausfuehren", spieler: "a", aktion: { zuege: [{ von: "edo", nach: "kyoto", typ: "bushi" }, { von: "kyoto", nach: "kansai", typ: "bushi" }, { von: "edo", nach: "oshu", typ: "daimyo" }] } })), "kein Fehler");
const ry = kamiRunde(["ryujin", "amaterasu", "hachiman", "susanoo"], s => { s.schreine.ryujin = { b: 1 }; s.spieler.b.vorrat.shinto--; }, { fruehling: [{ id: "justice", kosten: 2, art: "tugend" }], sommer: [], herbst: [] });
const ry2 = zug(ry, { art: "kami_ausfuehren", spieler: "b", aktion: { karte: "justice" } });
pruefe("Ryujin: Karte zum vollen Preis (Lotus 7 + 1 + Ernte-Bonus 1 - 2)", ry2.spieler.b.karten.includes("justice") && ry2.spieler.b.muenzen === ry.spieler.b.muenzen - 2, ry.spieler.b.muenzen + " -> " + ry2.spieler.b.muenzen);
// 22. Geisel ohne Siegpunkte: nichts zu stehlen (S. 22)
let g0 = kriegsBeispiel(); g0.spieler.c.sp = 0;
g0 = zug(zug(zug(g0, { art: "gebot", spieler: "b", gebote: { geisel: 3 } }), { art: "gebot", spieler: "a", gebote: {} }), { art: "gebot", spieler: "c", gebote: {} });
g0 = zug(g0, { art: "kriegsvorteil", spieler: "b", ja: true, ziel: { besitzer: "c", typ: "bushi" } });
pruefe("Geisel bei 0 SP: Figur weg, aber kein SP gestohlen", g0.spieler.c.sp === 0 && g0.spieler.b.sp === 0 && g0.geiseln.b.length === 1, g0.spieler.c.sp + "/" + g0.spieler.b.sp);

// 23. Clan-Fähigkeiten (Regelheft S. 26, Dynasty-Regeln S. 2) – je mit Gegenprobe
const CK = { fruehling: [{ id: "f3", kosten: 3 }, { id: "oni-of-skulls", kosten: 2, art: "monster" }, { id: "bishamon", kosten: 2, art: "gluecksgott" }], sommer: [], herbst: [] };
// Kriegsbeginn (Flo 17.12.2026): Karten ohne Wahl rechnet der Motor, Karten mit Wahl erinnern, Fuchs stellt Bushi
function kriegsbeginnLauf(setze, mandat) {
  mandat = mandat || "ernten";
  let s = politik({ spieler: [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }, { id: "c", clan: "fuchs" }], am_zug: "b", stapel: [mandat], schritt: 8 });
  s.kriegsprovinzen = ["edo"]; s.ehre = ["a", "b", "c"]; setze(s);
  let alle = []; s = zug(s, { art: "mandat_waehlen", spieler: "b", mandat });
  while ((R.amZug(s) || {}).art === "mandat_ausfuehren") { const r = R.anwenden(s, { art: "mandat_ausfuehren", spieler: R.amZug(s).spieler, aktion: {} }); alle = alle.concat(r.ereignisse); s = r.stand; }
  return { s, alle };
}
const KxkbVor = kriegsbeginnLauf(() => {});
const Kxkb = kriegsbeginnLauf(s => { s.spieler.b.karten = ["way-of-the-shogun", "way-of-the-moneylender", "way-of-the-ronin", "way-of-the-ashigaru"]; });
pruefe("Kriegsbeginn: Weg des Shogun +3, Geldverleiher +5, Ronin +2 R (Lotus)", Kxkb.s.spieler.b.muenzen - KxkbVor.s.spieler.b.muenzen === 8 && Kxkb.s.spieler.b.ronin - KxkbVor.s.spieler.b.ronin === 2,
  (Kxkb.s.spieler.b.muenzen - KxkbVor.s.spieler.b.muenzen) + " M / " + (Kxkb.s.spieler.b.ronin - KxkbVor.s.spieler.b.ronin) + " R");
pruefe("Kriegsbeginn: Karte mit Wahl (Ashigaru) erinnert den Besitzer", Kxkb.alle.some(e => e.art === "kriegsbeginn_hand" && e.spieler === "b" && e.karte === "way-of-the-ashigaru"), JSON.stringify(Kxkb.alle.map(e => e.art)));
pruefe("Gegenprobe: ohne Karten kein Kriegsbeginn-Ereignis", !KxkbVor.alle.some(e => /^kriegsbeginn/.test(e.art)), JSON.stringify(KxkbVor.alle.map(e => e.art)));
const KxkbB = kriegsbeginnLauf(s => { s.spieler.b.karten = ["way-of-bushido", "justice", "justice", "mercy"]; ["justice", "mercy"].forEach(k => (s.kartenArt[k] = "tugend")); s.kartenArt["way-of-bushido"] = "kriegs-upgrade"; });
pruefe("Weg des Bushido: 2 verschiedene Tugenden -> +4 Münzen, +4 SP", KxkbB.s.spieler.b.muenzen - KxkbVor.s.spieler.b.muenzen === 4 && KxkbB.s.spieler.b.sp - KxkbVor.s.spieler.b.sp === 4,
  (KxkbB.s.spieler.b.muenzen - KxkbVor.s.spieler.b.muenzen) + " M / " + (KxkbB.s.spieler.b.sp - KxkbVor.s.spieler.b.sp) + " SP");
const KxkbR = kriegsbeginnLauf(s => { s.spieler.b.karten = ["way-of-the-righteous"]; });
pruefe("Weg der Rechtschaffenen: Lotus (Ehre 2) nimmt nur dem Fuchs (Ehre 3) 1 Münze, Koi (Ehre 1) behält",
  KxkbR.s.spieler.b.muenzen - KxkbVor.s.spieler.b.muenzen === 1 && KxkbR.s.spieler.c.muenzen === KxkbVor.s.spieler.c.muenzen - 1 && KxkbR.s.spieler.a.muenzen === KxkbVor.s.spieler.a.muenzen,
  [KxkbR.s.spieler.a.muenzen - KxkbVor.s.spieler.a.muenzen, KxkbR.s.spieler.b.muenzen - KxkbVor.s.spieler.b.muenzen, KxkbR.s.spieler.c.muenzen - KxkbVor.s.spieler.c.muenzen].join("/"));
const Kxfu = KxkbVor.alle.find(e => e.art === "fuchs_gegenwart"), KxfuchsOrte = Kxfu ? Kxfu.provinzen : [];
const KxkbRS = kriegsbeginnLauf(s => { s.spieler.b.karten = ["way-of-the-righteous"]; s.spieler.c.karten = ["way-of-the-shogun"]; s.spieler.c.muenzen = 0; s.sitz = ["c", "a", "b"]; }, "verraten");
const KxkbRA = kriegsbeginnLauf(s => { s.spieler.b.karten = ["way-of-the-righteous"]; s.spieler.c.karten = ["way-of-the-shogun"]; s.spieler.c.muenzen = 0; }, "verraten");
const KxkbRV = kriegsbeginnLauf(s => { s.spieler.c.muenzen = 0; }, "verraten");
pruefe("Weg der Rechtschaffenen: gleiches Ergebnis bei anderer Sitzordnung (Fuchs mit Shogun zahlt immer)", KxkbRS.s.spieler.b.muenzen === KxkbRA.s.spieler.b.muenzen && KxkbRS.s.spieler.c.muenzen === KxkbRA.s.spieler.c.muenzen && KxkbRS.s.spieler.b.muenzen - KxkbRV.s.spieler.b.muenzen === 1 && KxkbRS.s.spieler.c.muenzen === 2,
  KxkbRS.s.spieler.b.muenzen + "/" + KxkbRA.s.spieler.b.muenzen);
const KxfuHeimat = Object.keys(KxkbVor.s.provinzen).find(p => ((KxkbVor.s.provinzen[p].figuren.c || {}).daimyo || 0) > 0);
pruefe("Fuchs: Bushi in Provinzen ohne eigene Stärke, Kriegsprovinz Edo zuerst, nicht in die Heimat, bis der Vorrat leer ist (7 frei, 5 im Vorrat -> 5)",
  KxfuchsOrte[0] === "edo" && KxfuchsOrte.length === Math.min(7, KxfuchsOrte.length + KxkbVor.s.spieler.c.vorrat.bushi) && KxfuchsOrte.length === 5 && KxkbVor.s.spieler.c.vorrat.bushi === 0 && !KxfuchsOrte.includes(KxfuHeimat),
  JSON.stringify(KxfuchsOrte) + " Heimat " + KxfuHeimat + " Vorrat " + KxkbVor.s.spieler.c.vorrat.bushi);
const KxkbF = kriegsbeginnLauf(s => { s.spieler.c.vorrat.bushi = 2; });
const Kxfu2 = KxkbF.alle.find(e => e.art === "fuchs_gegenwart");
pruefe("Gegenprobe Fuchs: nur 2 Bushi im Vorrat -> 2 Provinzen", Kxfu2 && Kxfu2.provinzen.length === 2 && KxkbF.s.spieler.c.vorrat.bushi === 0, JSON.stringify(Kxfu2));
// Bonsai: alles höchstens 1, Rabatt danach -> 0; Festung 1 statt 3
const bo = zug(politik({ am_zug: "c", stapel: ["ausbilden"], karten: CK }), { art: "mandat_waehlen", spieler: "c", mandat: "ausbilden" });
const bo2 = zug(bo, { art: "mandat_ausfuehren", spieler: "c", aktion: { karte: "f3" } });
pruefe("Bonsai: Karte für 3 kostet mit Ausbilden-Bonus 0 (4 Münzen bleiben)", bo2.spieler.c.muenzen === 4 && bo2.spieler.c.karten.includes("f3"), String(bo2.spieler.c.muenzen));
const bo3 = zug(zug(bo, { art: "mandat_ausfuehren", spieler: "c", aktion: {} }), { art: "mandat_ausfuehren", spieler: "a", aktion: { karte: "f3" } });
pruefe("Gegenprobe: Koi zahlt für dieselbe Karte 3 (5 -> 2)", bo3.spieler.a.muenzen === 2, String(bo3.spieler.a.muenzen));
pruefe("Bonsai: Festung kostet 1, Koi 3", R.festungsPreis(bo, "c") === 1 && R.festungsPreis(bo, "a") === 3, R.festungsPreis(bo, "c") + "/" + R.festungsPreis(bo, "a"));
// Koi: zu Kriegsbeginn Ronin -> Münzen; beim Ronin-Anheuern zählen die Münzen
let koiS = politik({ spieler: [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }], am_zug: "a", stapel: ["ernten"], schritt: 8 });
koiS.kriegsprovinzen = ["edo"]; koiS.spieler.a.ronin = 3;
koiS.provinzen.edo.figuren.b = { daimyo: 0, shinto: 0, bushi: 3, monster: [] }; koiS.spieler.b.vorrat.bushi -= 3;
let koi = mandatRunde(koiS, "a", "ernten");                       // Ernte: Koi 5 + 1 (Edo gehört Lotus: 3 gegen 2), dann Krieg
pruefe("Koi: 3 Ronin werden zu Kriegsbeginn 3 Münzen (5 + 1 + 3 = 9, Ronin 0)", koi.spieler.a.ronin === 0 && koi.spieler.a.muenzen === 9, koi.spieler.a.muenzen + " M / " + koi.spieler.a.ronin + " R");
koi = zug(zug(koi, { art: "gebot", spieler: "a", gebote: { ronin: 1 } }), { art: "gebot", spieler: "b", gebote: {} });
koi = zug(koi, { art: "kriegsvorteil", spieler: "a", ja: true });
pruefe("Koi: Ronin anheuern = 8 Münzen im Vorrat -> 2 + 8 schlägt Lotus 3", (koi.kriegsmarker.a || []).some(m => m.provinz === "edo"), JSON.stringify(koi.kriegsmarker));
const nichtKoi = R.roninWert(koi, "b");
pruefe("Gegenprobe: bei Lotus zählen nur Ronin-Marker", nichtKoi === koi.spieler.b.ronin, nichtKoi + " / " + koi.spieler.b.ronin);
// Lotus: Plättchen verdeckt, beliebiges Mandat ansagen; das echte Plättchen kommt später zurück in den Stapel
const lo = politik({ am_zug: "b", stapel: ["ernten", "ernten", "ausbilden", "ausbilden"] });
const lo2 = zug(lo, { art: "mandat_waehlen", spieler: "b", mandat: "verraten", plaettchen: "ernten" });
pruefe("Lotus: legt „Ernten“ verdeckt, sagt „Verrat“ an", lo2.politik.offen.mandat === "verraten" && lo2.politik.ausgelegt.slice(-1)[0] === "ernten" && lo2.politik.angesagt.slice(-1)[0] === "verraten",
  JSON.stringify([lo2.politik.offen.mandat, lo2.politik.ausgelegt, lo2.politik.angesagt]));
pruefe("Gegenprobe: Koi darf kein fremdes Mandat ansagen", wirft(() => zug(politik({ am_zug: "a", stapel: ["ernten"] }), { art: "mandat_waehlen", spieler: "a", mandat: "verraten", plaettchen: "ernten" })), "kein Fehler");
// Libelle: beschwört überall (Anzahl = Festungen), bewegt überall
const li4 = [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }, { id: "d", clan: "libelle" }];
const lib = zug(politik({ spieler: li4, am_zug: "a", stapel: ["rekrutieren"] }), { art: "mandat_waehlen", spieler: "a", mandat: "rekrutieren" });   // Reihe b, d, a
const lib2 = zug(zug(lib, { art: "mandat_ausfuehren", spieler: "b", aktion: {} }), { art: "mandat_ausfuehren", spieler: "d", aktion: { rufen: [{ provinz: "kyushu", typ: "bushi" }] } });
pruefe("Libelle: rekrutiert in Kyushu ohne Festung dort", lib2.provinzen.kyushu.figuren.d && lib2.provinzen.kyushu.figuren.d.bushi === 1, JSON.stringify(lib2.provinzen.kyushu.figuren));
pruefe("Gegenprobe: Libelle mit 1 Festung rekrutiert nicht 2", wirft(() => zug(zug(lib, { art: "mandat_ausfuehren", spieler: "b", aktion: {} }), { art: "mandat_ausfuehren", spieler: "d", aktion: { rufen: [{ provinz: "kyushu", typ: "bushi" }, { provinz: "edo", typ: "bushi" }] } })), "kein Fehler");
const lim = zug(politik({ spieler: li4, am_zug: "a", stapel: ["marschieren"] }), { art: "mandat_waehlen", spieler: "a", mandat: "marschieren" });
const lim2 = zug(zug(lim, { art: "mandat_ausfuehren", spieler: "b", aktion: {} }), { art: "mandat_ausfuehren", spieler: "d", aktion: { zuege: [{ von: "hokkaido", nach: "nagato", typ: "bushi" }] } });
pruefe("Libelle: zieht Hokkaido -> Nagato (nicht benachbart)", lim2.provinzen.nagato.figuren.d && lim2.provinzen.nagato.figuren.d.bushi === 1, JSON.stringify(lim2.provinzen.nagato.figuren));
// Schildkröte: Festung zählt 1 Stärke, zieht mit, nimmt Kriegsmarker allein
const sk = R.neuesSpiel({ spieler: [{ id: "a", clan: "koi" }, { id: "c", clan: "schildkroete" }], startwert: 2, brett, clans });
pruefe("Schildkröte: Festung zählt 1 (Kyoto: Daimyo + Bushi + Festung = 3)", R.staerke(sk, { provinz: "kyoto" }).c === 3, JSON.stringify(R.staerke(sk, { provinz: "kyoto" })));
pruefe("Gegenprobe: Koi-Festung zählt nicht (Edo = 2)", R.staerke(sk, { provinz: "edo" }).a === 2, JSON.stringify(R.staerke(sk, { provinz: "edo" })));
const skn = JSON.parse(JSON.stringify(sk)); skn.provinzen.kyoto.figuren = {}; skn.spieler.c.vorrat.daimyo = 1; skn.spieler.c.vorrat.bushi = 6;
pruefe("Schildkröte: nur Festung, keine Figur -> trotzdem 1 Stärke (Beispiel Oshu S. 21)", R.staerke(skn, { provinz: "kyoto" }).c === 1, JSON.stringify(R.staerke(skn, { provinz: "kyoto" })));
const skm = zug(politik({ spieler: [{ id: "a", clan: "koi" }, { id: "b", clan: "lotus" }, { id: "c", clan: "schildkroete" }], am_zug: "a", stapel: ["marschieren"] }), { art: "mandat_waehlen", spieler: "a", mandat: "marschieren" });   // Reihe b, c, a
const skm2 = zug(zug(skm, { art: "mandat_ausfuehren", spieler: "b", aktion: {} }), { art: "mandat_ausfuehren", spieler: "c", aktion: { zuege: [{ von: "kyoto", nach: "kansai", typ: "festung" }] } });
pruefe("Schildkröte: Festung zieht Kyoto -> Kansai", skm2.provinzen.kansai.festungen.c === 1 && !skm2.provinzen.kyoto.festungen.c, JSON.stringify(skm2.provinzen.kansai.festungen));
pruefe("Gegenprobe: Koi-Festung zieht nicht", wirft(() => zug(zug(zug(skm, { art: "mandat_ausfuehren", spieler: "b", aktion: {} }), { art: "mandat_ausfuehren", spieler: "c", aktion: {} }), { art: "mandat_ausfuehren", spieler: "a", aktion: { zuege: [{ von: "edo", nach: "kyoto", typ: "festung" }] } })), "kein Fehler");
// Sonne: Gleichstand über Ehre gewonnen -> +1 Münze, +1 SP; Gegner -1/-1
const so = [{ id: "s", clan: "sonne" }, { id: "a", clan: "koi" }, { id: "b", clan: "lotus" }];
const soS = politik({ spieler: so, am_zug: "b", stapel: ["ernten"], schritt: 2, kami: ["tsukuyomi", "amaterasu", "hachiman", "susanoo"] });
soS.schreine.tsukuyomi = { s: 1, a: 1 }; soS.spieler.s.vorrat.shinto--; soS.spieler.a.vorrat.shinto--; soS.spieler.a.sp = 3; soS.ehre = ["s", "a", "b"];   // Sonne oben, damit sie den Gleichstand über die Ehre gewinnt
const soE = mandatRunde(soS, "b", "ernten");
pruefe("Sonne: gewinnt Schrein-Gleichstand über Ehre -> +1 SP, Koi -1 SP (3 -> 2)", soE.spieler.s.sp === 1 && soE.spieler.a.sp === 2, soE.spieler.s.sp + "/" + soE.spieler.a.sp);
const soO = JSON.parse(JSON.stringify(soS)); soO.schreine.tsukuyomi = { s: 2, a: 1 }; soO.spieler.s.vorrat.shinto--;
const soO2 = mandatRunde(soO, "b", "ernten");
pruefe("Gegenprobe: ohne Gleichstand nichts (Koi behält 3 SP)", soO2.spieler.a.sp === 3 && soO2.spieler.s.sp === 0, soO2.spieler.s.sp + "/" + soO2.spieler.a.sp);
// Sonne bei der Ernte: jeder gewonnene Gleichstand zählt (Dynasty S. 2, Flo/Daniel 17.12.2026) – zwei Provinzen = zweimal
let soH = politik({ spieler: so, am_zug: "s", stapel: ["ernten"], schritt: 2 });
["kyoto", "kansai"].forEach(p => ["s", "a"].forEach(id => { soH = zug(soH, { art: "figur_korrektur", spieler: id, provinz: p, typ: "bushi", um: 1 }); }));
soH.ehre = ["s", "a", "b"]; soH.spieler.a.sp = 5; soH.spieler.a.muenzen = 9;
const soH2 = mandatRunde(soH, "s", "ernten");
pruefe("Sonne: zwei Ernte-Gleichstände (Kyoto, Kansai) -> Koi verliert 2 SP (5 -> 3)", soH2.spieler.a.sp === 3, "Koi SP " + soH2.spieler.a.sp);
const soH1 = JSON.parse(JSON.stringify(soH)); soH1.provinzen.kansai.figuren.a.bushi = 0; soH1.spieler.a.vorrat.bushi++;
pruefe("Gegenprobe: nur ein Gleichstand -> Koi verliert 1 SP (5 -> 4)", mandatRunde(soH1, "s", "ernten").spieler.a.sp === 4, "Koi SP " + mandatRunde(soH1, "s", "ernten").spieler.a.sp);
const soE1 = mandatRunde(JSON.parse(JSON.stringify(soH1)), "s", "ernten");
pruefe("Sonne: zweiter Gleichstand bringt der Sonne +1 Münze und +1 SP mehr als einer; Koi 1 Münze weniger als bei einem",
  soH2.spieler.s.sp - soE1.spieler.s.sp === 1 && soH2.spieler.s.muenzen - soE1.spieler.s.muenzen === 1 && soE1.spieler.a.muenzen - soH2.spieler.a.muenzen === 1,
  "Sonne " + soH2.spieler.s.muenzen + "/" + soE1.spieler.s.muenzen + " M, " + soH2.spieler.s.sp + "/" + soE1.spieler.s.sp + " SP, Koi " + soH2.spieler.a.muenzen + "/" + soE1.spieler.a.muenzen + " M");
// Ernte ohne Ergebnis (Flo 17.12.2026): eigenes Ereignis, wenn der Bonus in keiner Provinz greift
{
  let en = politik({ spieler: so, am_zug: "b", stapel: ["ernten"], schritt: 2 });
  Object.values(en.provinzen).forEach(p => { if (p.figuren.b) { en.spieler.b.vorrat.bushi += p.figuren.b.bushi; en.spieler.b.vorrat.daimyo += p.figuren.b.daimyo; p.figuren.b.bushi = 0; p.figuren.b.daimyo = 0; } });
  en = zug(en, { art: "mandat_waehlen", spieler: "b", mandat: "ernten" });
  let alle = [];
  while (R.amZug(en).art === "mandat_ausfuehren") { const r = R.anwenden(en, { art: "mandat_ausfuehren", spieler: R.amZug(en).spieler, aktion: {} }); alle = alle.concat(r.ereignisse); en = r.stand; }
  pruefe("Ernte ohne Provinz: Ereignis ernte_nichts für Lotus (Bonus ohne Wirkung)", alle.some(e => e.art === "ernte_nichts" && e.spieler === "b"), JSON.stringify(alle.map(e => e.art)));
  pruefe("Gegenprobe: Koi ohne Bonus bekommt kein ernte_nichts", !alle.some(e => e.art === "ernte_nichts" && e.spieler === "a"), "falsch gemeldet");
}
// Mond: Figuren mindestens 2; höchstens 2 Mond-Figuren je Provinz
const mo = R.neuesSpiel({ spieler: [{ id: "m", clan: "mond" }, { id: "a", clan: "koi" }], startwert: 2, brett, clans });
pruefe("Mond: Daimyo + Bushi in Oshu = 4", R.staerke(mo, { provinz: "oshu" }).m === 4, JSON.stringify(R.staerke(mo, { provinz: "oshu" })));
const moL = JSON.parse(JSON.stringify(mo)); moL.spieler.m.karten = ["path-of-the-lion"];
pruefe("Mond + Pfad des Löwen: Daimyo 3 (+ Bushi 2 = 5)", R.staerke(moL, { provinz: "oshu" }).m === 5, JSON.stringify(R.staerke(moL, { provinz: "oshu" })));
pruefe("Mond: dritte Figur in Oshu geht nicht", wirft(() => zug(mo, { art: "figur_korrektur", spieler: "m", provinz: "oshu", typ: "bushi", um: 1 })), "kein Fehler");
pruefe("Gegenprobe: Koi darf eine dritte Figur nach Edo", zug(mo, { art: "figur_korrektur", spieler: "a", provinz: "edo", typ: "bushi", um: 1 }).provinzen.edo.figuren.a.bushi === 2, "abgelehnt");
// Dynastie: nur Dynastie-Clans kaufen Glücksgötter, Dynastie-Clans keine normalen Monster
const dy = zug(politik({ spieler: so, am_zug: "s", stapel: ["ausbilden"], karten: CK }), { art: "mandat_waehlen", spieler: "s", mandat: "ausbilden" });
dy.spieler.s.dynastie = true;
pruefe("Dynastie: Sonne darf kein normales Monster kaufen", wirft(() => zug(dy, { art: "mandat_ausfuehren", spieler: "s", aktion: { karte: "oni-of-skulls", provinz: "shikoku" } })), "kein Fehler");
pruefe("Dynastie: Sonne kauft den Glücksgott Bishamon", zug(dy, { art: "mandat_ausfuehren", spieler: "s", aktion: { karte: "bishamon", provinz: "shikoku" } }).spieler.s.karten.includes("bishamon"), "nicht gekauft");
const dy2 = zug(zug(dy, { art: "mandat_ausfuehren", spieler: "s", aktion: {} }), { art: "mandat_ausfuehren", spieler: "a", aktion: {} });
pruefe("Gegenprobe: Lotus darf keinen Glücksgott kaufen", wirft(() => zug(dy2, { art: "mandat_ausfuehren", spieler: "b", aktion: { karte: "bishamon", provinz: "nagato" } })), "kein Fehler");

console.log(rot ? "\n" + rot + " ROT" : "\nalles grün");
process.exit(rot ? 1 : 0);
