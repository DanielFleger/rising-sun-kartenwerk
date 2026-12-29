/* Partie am Spieltisch (Stufe 2, Plan recherche/2026-10-12_tisch-anschluss-plan.md): zeigt den Stand des Regel-Motors
   (app/regeln/kern.js) – Brett mit Figuren, Zug-Feld mit nur erlaubten Eingaben, Protokoll-Texte der Ereignisse.
   Der Tisch (app/tisch.js) hält den Stand in z.spiel und gibt über start(api) Zugriff: api.stand(), api.zug(zug),
   api.starten(), api.setzen(feld, wert). Züge prüft der Motor; lehnt er ab, bleibt der Stand, wie er war. */
(function (RS) {
  "use strict";
  const R = window.RS_REGELN;
  const TYPEN = ["daimyo", "shinto", "bushi"];
  // Positionen auf bilder/brett/brett.jpg (1600 × 1064), im 50-px-Raster abgelesen – Plan, Tabelle „Positionen"
  const BREIT = 1600, HOCH = 1064;
  const POS = {
    schrein: [[215, 84], [393, 84], [570, 84], [747, 84]],
    mandat: [[239, 239], [321, 239], [404, 239], [554, 239], [636, 239], [786, 239], [868, 239]],
    kami: [[480, 238], [712, 238], [945, 238]],
    krieg: [528, 590, 652, 714, 776, 838, 900, 962].map(y => [1448, y]),
    ehre: [0, 1, 2, 3, 4, 5].map(i => [68, 110 + i * 47.6]),
    stapel: [170, 238],                                         // Start-Symbol der Politik-Leiste
    // Siegpunkt-Leiste 0–50, gemessen (helle Läufe, Plan Krieg/Figuren/Punkte): 0–34 unten, 35–50 rechts hoch
    sp: [41, 85, 129, 172, 215, 259, 302, 345, 388, 430, 473, 516, 560, 603, 646, 689, 732, 775, 817, 860, 903, 946, 988, 1031, 1073, 1117, 1159, 1202, 1246, 1289,
      1332, 1375, 1419, 1462, 1512].map(x => [x, 1026]).concat(Array.from({ length: 16 }, (_, i) => [1549, 1026 - i * 50])),
    gold: [1230, 880],                                          // Münzbeutel auf dem Brett: dort startet das Gold
    bund: [1080, 52],                                           // freie Fläche oben rechts für Bündnis-Marker (S. 11), je Bündnis 44 px tiefer
    kreis: { kyushu: [146, 459], nagato: [602, 449], kyoto: [1062, 416], hokkaido: [1473, 299], oshu: [1308, 623], edo: [1055, 908],
      kansai: [679, 907], shikoku: [238, 891] },                // weißer Kreis je Provinz = Platz für die Kriegs-Fahne mit Nummer
    provinz: { kyushu: [175, 760], shikoku: [415, 880], nagato: [490, 635], kansai: [720, 745], kyoto: [935, 665],
      edo: [1090, 785], oshu: [1215, 515], hokkaido: [1400, 245] }
  };
  const STAPEL = '<svg viewBox="0 0 10 10" aria-hidden="true"><rect x="1.5" y="3.2" width="6" height="5.6" rx=".6" opacity=".55"/><rect x="2.5" y="2.2" width="6" height="5.6" rx=".6"/></svg>';
  // Figuren-Umrisse, selbst gezeichnet (12.10.2026): Daimyo = Helm mit Hörnern, Shinto = Priester mit hohem Hut, Bushi = Krieger mit Speer
  const FIGUR_PFAD = {
    daimyo: '<path d="M12 7.2C10.2 4.3 7.2 2.6 3.6 2.1c2.6 1.6 4.6 3.6 5.6 5.9z"/><path d="M12 7.2c1.8-2.9 4.8-4.6 8.4-5.1-2.6 1.6-4.6 3.6-5.6 5.9z"/><path d="M5.2 13.2C5.2 9 8.3 6.2 12 6.2s6.8 2.8 6.8 7z"/><path d="M3 13.2h18l-1.6 3.6H4.6z"/><path d="M8.6 16.8h6.8l-.8 1.6H9.4z"/><path d="M5.5 18.6h13l1.9 4.6H3.6z"/>',
    shinto: '<path d="M10.2 1.6c1.5-.6 3-.2 3.6 1.1l.5 5.4h-4.3z"/><circle cx="12" cy="10.4" r="2.7"/><path d="M12 13.4c-4 0-6.1 2.3-7 9.8h14c-.9-7.5-3-9.8-7-9.8z"/><path d="M17.6 12.2l2.6-6.4.9.4-2.6 6.4z"/><path d="M20.4 4.6l1.6.8-.9.7 1.4.9-1.1.5"/>',
    bushi: '<path d="M18.3 3.2h1.3v19.9h-1.3z"/><path d="M18.95 0l1.7 3.4h-3.4z"/><path d="M3.2 8.2L9.8 4.6l6.6 3.6z"/><circle cx="9.8" cy="10.6" r="2.5"/><path d="M9.8 13.4c-3.6 0-5.6 2.3-6.2 9.8h12.4c-.6-7.5-2.6-9.8-6.2-9.8z"/><path d="M13 15.2l5.4-1.7v2l-5 1.6z"/>'
  };
  const istMonster = typ => typeof typ === "string" && typ.startsWith("monster:");
  function figurBild(typ) {
    if (istMonster(typ)) { const k = R.karteVon(typ.slice(8)); return '<img class="pb-monster" src="bilder/figuren/' + RS.esc(k) + '.webp" alt="" title="' + RS.esc(karteName(k)) + '">'; }
    if (typ === "festung") return BURG;
    return '<svg class="pb-svg" viewBox="0 0 24 24" aria-hidden="true">' + FIGUR_PFAD[typ] + "</svg>";
  }
  const BURG = '<svg class="pb-burg" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 10V2.5h2v2h1v-2h2v2h1v-2h2V10z"/></svg>';

  Object.assign(RS.TEXTE.de, {
    "partie.typ.daimyo": "Daimyo", "partie.typ.shinto": "Shinto", "partie.typ.bushi": "Bushi",
    "partie.kurz.daimyo": "D", "partie.kurz.shinto": "S", "partie.kurz.bushi": "B",
    "partie.mandat.rekrutieren": "Rekrutieren", "partie.mandat.marschieren": "Marschieren", "partie.mandat.ausbilden": "Ausbilden",
    "partie.mandat.ernten": "Ernten", "partie.mandat.verraten": "Verrat",
    "partie.mk.rekrutieren": "Rekr.", "partie.mk.marschieren": "Marsch", "partie.mk.ausbilden": "Ausb.", "partie.mk.ernten": "Ernte", "partie.mk.verraten": "Verrat",
    "partie.titel": "Zug", "partie.startTitel": "Partie starten", "partie.starten": "Partie starten",
    "partie.profil": "Spielweise", "partie.profil.regeln": "Nach Regeln am Bildschirm", "partie.profil.mitzaehlen": "Nur mitzählen (echtes Brett)",
    "partie.profilHinweis.regeln": "Der Regel-Motor führt durch Teezeremonie und Politische Phase und lässt nur erlaubte Züge zu. Den Krieg wertet ihr vorerst am echten Brett aus und tragt ihn mit Korrekturen nach.",
    "partie.profilHinweis.mitzaehlen": "Wie bisher: „Weiter“ schaltet nur Jahreszeit und Phase, alles andere tragt ihr mit Korrekturen ein. Nichts wird abgelehnt.",
    "partie.pruefClans": "Jeder Platz hat einen Clan mit Startwerten (Heimat, Ehrenrang, Einkommen)",
    "partie.pruefSchreine": "4 Schreine gewählt", "partie.pruefSet": "Kartenset gewählt",
    "partie.ohneStart": "{0}: ohne Startwerte – im Clans-Reiter eintragen", "partie.eineQuelle": "Startwerte aus 1 Quelle",
    "partie.meinPlatz": "Dieser Browser spielt", "partie.allePlaetze": "alle Plätze (gemeinsamer Bildschirm)",
    "partie.platzWaehlen": "Wähle deinen Platz", "partie.platzWaehlenHinweis": "Im Live-Raum spielt jeder nur seinen eigenen Platz; dein Name aus dem Live-Fenster wird zum Platznamen.",
    "partie.ichBin": "Ich spiele {0}", "partie.vergeben": "{0} (vergeben)", "partie.duSpielst": "Du spielst: {0}", "partie.platzFrei": "Platz freigeben",
    "partie.nichtDeinPlatz": "Das ist nicht dein Platz – im Live-Raum ziehst du nur für deinen eigenen.", "partie.platzBesetzt": "Dieser Platz gehört schon jemand anderem.",
    "partie.e.platz": "übernimmt Platz {0}", "partie.e.platzFrei": "gibt seinen Platz frei",
    "partie.schritt": "Schritt {0} von {1}", "partie.amZug": "Jetzt: {0}", "partie.mitBonus": "mit Bonus", "partie.warte": "Warte auf {0} …",
    "partie.kiHinweis": "KI-Züge kommen mit Stufe 3 – bis dahin zieht ihr für diesen Platz.",
    "partie.aufbau": "{0} vorbereiten: Kriegsprovinzen werden gelost, jeder bekommt sein Einkommen, Geiseln gehen zurück.",
    "partie.aufbauKnopf": "{0} beginnen",
    "partie.tee": "Teezeremonie: Jeder darf einen Bündnispartner wählen (freiwillig). Wählen zwei sich gegenseitig, sind sie für diese Jahreszeit verbündet.",
    "partie.buendnisMit": "Bündnis mit", "partie.keinBuendnis": "– keins –", "partie.wartetAuf": "wartet auf {0}", "partie.verbuendetKurz": "verbündet ✓",
    "partie.ablauf.tee": "Tee", "partie.ablauf.kami": "Kami", "partie.ablauf.krieg": "Krieg", "partie.reihe": "Reihenfolge",
    "partie.beginnt": "{0} beginnt die Politische Phase – {1}.", "partie.grundEhre": "höchste Ehre", "partie.grundLinks": "links von {0}, der zuletzt ein Mandat gespielt hat",
    "partie.stapelMarke": "hat den Stapel", "partie.alle": "alle",
    "partie.tun.aufbau": "Jahreszeit beginnen – Einkommen und Kriegsprovinzen", "partie.tun.tee": "Bündnispartner wählen (freiwillig), dann weiter",
    "partie.tun.waehlen": "wählt ein Mandat", "partie.tun.ausfuehren": "führt {0} aus", "partie.tun.kami": "nutzt {0}", "partie.tun.krieg": "Krieg am echten Brett, dann aufräumen",
    "partie.tun.mitzaehlen": "mitzählen, dann weiter",
    "partie.teeEnde": "Teezeremonie beenden → Politische Phase",
    "partie.geben": "Geben (Münzen / Ronin)", "partie.gebenKnopf": "Geben", "partie.an": "an",
    "partie.stapel": "{0} hat den Mandat-Stapel und wählt ein Mandat.", "partie.handZeigen": "Mandate ansehen (nur {0} schaut hin)", "partie.handZeigenLive": "Mandate ansehen",
    "partie.frageJa": "Ja", "partie.frageNein": "Abbrechen", "partie.frageMandat": "„{0}“ wählen? Das lässt sich nicht zurücknehmen.",
    "partie.frageFestung": "Festung in {0} für {1} bauen?", "partie.frageNichtsGeplant": "Du hast keine Figur geplant – wirklich nicht marschieren?",
    "partie.frageNichtMarschieren": "Wirklich nicht marschieren? Deine Figuren bleiben stehen.",
    "partie.handWahl": "Eines anklicken – die anderen 3 bleiben verdeckt oben auf dem Stapel.",
    "partie.mandatJetzt": "{0} (gewählt von {1})", "partie.ausfuehren": "Ausführen", "partie.verzichten": "Verzichten",
    "partie.rekrutieren": "Je eigener Festung eine Figur aus dem Vorrat. Shinto auf die Götter: nur jetzt beim Beschwören – in der Liste unter „Shinto auf einen Schrein“ (bleibt dort bis zum Ende der Jahreszeit).", "partie.schreinGruppe": "Shinto auf einen Schrein",
    "partie.festungIn": "Festung in {0}", "partie.keine": "– keine –", "partie.zumSchrein": "Shinto → Schrein {0}",
    "partie.bonusFigur": "Bonus: 1 Figur mehr an eine eigene Festung", "partie.bonusFigurLibelle": "Bonus: 1 Figur mehr in eine beliebige Provinz (Libelle)", "partie.keineFestung": "Keine Festung auf dem Brett – nichts zu rekrutieren.",
    "partie.marschieren": "Jede Figur darf einmal in eine Nachbarprovinz ziehen (Grenze oder Seeweg).", "partie.marschierenLibelle": "Libelle: jede Figur darf einmal in eine beliebige Provinz ziehen.", "partie.marschierenKroete": "Schildkröte: auch die Festungen ziehen mit (Burg anklicken).",
    "partie.bleibt": "bleibt", "partie.see": "(See)", "partie.bonusFestung": "Bonus: Festung bauen für {0}", "partie.figurNr": "Figur {0}",
    "partie.lotusWahl": "Lotus: erst ein Plättchen verdeckt hinlegen, dann ein beliebiges Mandat ansagen.", "partie.lotusAnsage": "Verdeckt liegt: {0}. Welches Mandat sagst du an?",
    "partie.e.mandatVerdeckt": "{0} legt ein Mandat verdeckt und sagt {1} an (Lotus)", "partie.e.koi": "{0} tauscht {1} Ronin gegen Münzen (Koi)",
    "partie.e.sonne": "{0} gewinnt den Gleichstand über die Ehre (Sonne): +1 Münze, +1 SP; {1} verliert je 1",
    "partie.e.sonneIn": "☀ Gleichstand in {1}: {0} gewinnt über die Ehre (Sonne) – {0} +1 Münze, +1 SP; {2} −1 Münze, −1 SP",
    "partie.kriegGewonnen": "Kriegsmarker {0}: {1}",
    "partie.e.kriegsbeginn": "Kriegsbeginn: {0} – {1}: {2}", "partie.e.kriegsbeginnHand": "Kriegsbeginn: {0} hat „{1}“ – bitte von Hand ausführen (Korrekturen)",
    "partie.e.fuchs": "Kriegsbeginn: {0} (Fuchs) stellt je 1 Bushi nach {1}", "partie.konto": "Verlauf: Münzen, SP, Ronin", "partie.kontoSonst": "Zug {0}", "partie.kontoStart": "Spielbeginn: Einkommen und Startwerte", "partie.zuletzt": "Zuletzt betroffen: {0}", "partie.keineFiguren": "Keine Figuren auf dem Brett.",
    "partie.ausbilden": "1 Karte aus der Auslage kaufen.", "partie.keineKarte": "keine Karte", "partie.preis": "{0} Münzen", "partie.auslageLeer": "Die Auslage ist leer.",
    "partie.ernten": "+1 Münze.", "partie.ernteBonus": "Bonus – Provinzen mit deiner größten Stärke:", "partie.ernteNichts": "keine",
    "partie.verraten": "Bis zu 2 Figuren von 2 verschiedenen Spielern gegen eigene derselben Art tauschen (kein Daimyo).",
    "partie.tausch": "Tausch {0}", "partie.keinTausch": "– kein Tausch –",
    "partie.kami": "Schrein {0}: {1} gewinnt.", "partie.kamiKnopf": "Kami-Wirkung nutzen",
    "partie.fujin": "Bis zu 2 Bewegungen (dieselbe Figur auch zweimal).", "partie.bewegung": "Bewegung {0}",
    "partie.raijin": "1 Bushi in eine beliebige Provinz.", "partie.ryujin": "1 Karte zum vollen Preis.",
    "partie.krieg": "Kriegsphase: Schlachten am echten Brett auswerten (kommt als nächste Stufe) und unten bei „Korrekturen“ nachtragen – Figuren, Geiseln, Festungen; Münzen, SP, Ronin und Ehre an den Plätzen.",
    "partie.kriegEnde": "Krieg erledigt – aufräumen",
    "partie.mitzaehlen": "Mitzählen: Werte an den Plätzen und unten bei „Korrekturen“ eintragen.", "partie.weiter": "Weiter",
    "partie.ende": "Partie zu Ende. Endwertung (Winter-Verbesserungen, Kriegsmarker) bitte als SP-Korrektur eintragen.",
    "partie.rangliste": "Rangliste (SP, bei Gleichstand Ehre)",
    "partie.korrekturen": "Korrekturen (Krieg am echten Brett nachtragen)",
    "partie.korrFigur": "Figur", "partie.korrFestung": "Festung", "partie.korrGeisel": "Geisel",
    "partie.setzen": "+1 setzen", "partie.wegnehmen": "−1 wegnehmen", "partie.nimmt": "nimmt von", "partie.nehmen": "Geisel nehmen", "partie.zurueck": "zurückgeben",
    "partie.schrein": "Schrein {0}", "partie.vorrat": "Vorrat", "partie.festungen": "Festungen", "partie.festung": "Festung", "partie.eineMuenze": "1 Münze", "partie.karten": "Karten",
    "partie.geiseln": "Geiseln", "partie.verbuendet": "verbündet mit {0}", "partie.amZugMarke": "am Zug",
    "partie.gesperrt": "Während der Partie gesperrt – „Neues Spiel“ beendet sie.",
    "partie.e.jahreszeit": "{0} beginnt – Kriegsprovinzen: {1}; Einkommen verteilt", "partie.e.buendnis": "Bündnis: {0} und {1}",
    "partie.e.wunsch": "{0} möchte ein Bündnis mit {1}", "partie.e.wunschWeg": "{0} möchte kein Bündnis", "partie.e.geloest": "Bündnis gelöst: {0} und {1}",
    "partie.e.geschenk": "{0} gibt {1}: {2} Münzen, {3} Ronin", "partie.e.mandat": "{0} wählt {1}",
    "partie.e.gebrochen": "{0} bricht das Bündnis und verliert Ehre", "partie.e.beschworen": "{0} beschwört {1} in {2}",
    "partie.e.beschworenSchrein": "{0} schickt einen Shinto zum Schrein {1}", "partie.e.monsterAufSchrein": "{0} stellt {1} als Shinto auf den Schrein {2}", "partie.e.gezogen": "{0} zieht {1}× {2}: {3} → {4}",
    "partie.e.festung": "{0} baut eine Festung in {1}", "partie.e.karte": "{0} kauft {1} für {2}",
    "partie.e.ernte": "{0} erntet in {1}: {2}", "partie.e.ernteMuenze": "{0} bekommt 1 Münze", "partie.e.verrat": "{0} ersetzt {1} von {2} in {3}",
    "partie.e.kamiZug": "Kami-Zug {0}", "partie.e.schrein": "{0}: {1} gewinnt", "partie.e.phase": "{0} – {1}", "partie.e.spielende": "Spielende",
    "partie.e.korrektur": "Korrektur: {0} {1} → {2}", "partie.e.figur": "Korrektur: {0} {1} {2} ({3})",
    "partie.e.festungK": "Korrektur: {0} Festung {1} ({2})", "partie.e.geisel": "Korrektur: {0} nimmt {1} als Geisel ({2})",
    "partie.e.geiselZurueck": "Korrektur: {0} gibt {1} zurück", "partie.e.schreine": "Schreine: {0}", "partie.e.start": "Partie gestartet ({0})",
    "partie.e.quelle": "Hinweis: Startwerte von {0} stammen aus nur einer Quelle – am echten Clan-Schirm prüfen.",
    "partie.e.rueckgaengig": "hat rückgängig gemacht", "partie.ehre": "Ehre", "partie.ueberholt": "Dein letzter Schritt wurde von einem Mitspieler überholt – bitte noch einmal.",
    "partie.alteFassung": "Ein Mitspieler hat eine ältere Fassung der Seite – sein Stand wurde nicht übernommen. Bitte das Repo neu holen.",
    "partie.groesser": "Brett groß anzeigen",
    "partie.vorteil.seppuku": "Seppuku", "partie.vorteil.geisel": "Geisel", "partie.vorteil.ronin": "Ronin anheuern", "partie.vorteil.dichter": "Kaiserliche Dichter",
    "partie.kriegTitel": "Kriegsfelder in Reihenfolge", "partie.schlachtIn": "Schlacht in {0} (Kriegsfeld {1})", "partie.offenZeigen": "Münzen und Ronin liegen vor der Schlacht offen (S. 22).",
    "partie.staerke": "Stärke", "partie.gebotAbgeben": "Gebot abgeben: {0} (nur {0} schaut hin)", "partie.gebotKnopf": "Gebot abgeben", "partie.gebotSumme": "Summe {0} von {1} Münzen",
    "partie.hatGeboten": "hat geboten ✓", "partie.bietetNoch": "bietet noch …", "partie.gebotHinweis": "Geheim: Münzen auf die Vorteile verteilen (von links nach rechts ausgewertet). Nicht Gebotenes bleibt für spätere Schlachten.",
    "partie.seppukuFrage": "Seppuku: {0} eigene Figuren sterben – dafür +{0} SP und +{0} Ehre.", "partie.geiselFrage": "Geisel: 1 Figur eines anderen nehmen (kein Daimyo) und 1 SP stehlen.",
    "partie.roninFrage": "Ronin anheuern: +{0} Stärke in dieser Schlacht (die Ronin bleiben).", "partie.ja": "Ausführen", "partie.nein": "Verzichten",
    "partie.restFrage": "Entschädigung: {0} Münze(n) Rest – wer bekommt eine mehr?", "partie.verteilen": "Verteilen", "partie.kriegVorbei": "Alle Kriegsfelder sind entschieden.",
    "partie.aufraeumen": "Aufräumen → nächste Jahreszeit", "partie.monsterZiel": "Monster kommt nach", "partie.schreinGruppeKomainu": "Komainu auf einen Schrein (zählt als Shinto)", "partie.monsterKommtNach": "{0} kommt aufs Brett nach:",
    "partie.e.ernteNichts": "{0} erntet in keiner Provinz – nirgends die meiste Stärke (nur die 1 Münze)",
    "partie.teeZuZweit": "Zu zweit gibt es kein Bündnis: Ihr wärt die einzigen Partner, und Verbündete kämpfen nicht gegeneinander. Geben geht trotzdem.", "partie.wertungTitel": "Winterwertung",
    "partie.w.vorher": "vorher", "partie.w.marker": "Marker", "partie.w.markerSp": "Marker-SP", "partie.w.verschieden": "verschieden", "partie.w.bonus": "Bonus", "partie.w.gesamt": "gesamt",
    "partie.sitzordnung": "Sitzordnung (im Uhrzeigersinn)", "partie.platzNr": "Platz {0}", "partie.team": "Team mit {0}",
    "partie.korrekturen.regeln": "Korrekturen – nur für Kartenwirkungen, die der Motor noch nicht kennt (steht im Protokoll)",
    "partie.korrekturen.mitzaehlen": "Korrekturen (Mitzählen am echten Brett)", "partie.korrWert": "Münzen, SP, Ronin, Ehre",
    "partie.planHinweis": "Auf dem Brett eine eigene Figur anklicken, dann die Zielprovinz. Der Plan ist für alle sichtbar; erst „Bestätigen“ führt ihn aus.",
    "partie.planLeer": "Noch nichts geplant – ohne Plan bleiben alle Figuren stehen.", "partie.bestaetigen": "Bestätigen", "partie.planLeeren": "Plan leeren", "partie.planWeg": "aus dem Plan nehmen",
    "partie.planAndere": "{0} plant gerade – die Pfeile auf dem Brett zeigen den Entwurf.", "partie.hierher": "hierher",
    "partie.sieg": "Sieg: {0}", "partie.keinZurueck": "Aufgedeckte Gebote lassen sich nicht zurücknehmen.", "partie.kriegsmarker": "Kriegsmarker", "partie.kriegNr": "Krieg Nr. {0}: {1}",
    "partie.dran.waehlen": "wählt Mandat", "partie.dran.rekrutieren": "rekrutiert", "partie.dran.marschieren": "marschiert", "partie.dran.ausbilden": "bildet aus",
    "partie.dran.ernten": "erntet", "partie.dran.verraten": "verrät", "partie.dran.gebot": "bietet", "partie.dran.entschaedigung": "verteilt Münzen",
    "partie.dran.vorteil": "entscheidet", "partie.dran.kami": "nutzt {0}", "partie.monster": "Monster", "partie.monsterBrett": "{0} steht auf dem Brett in {1}", "partie.monsterVorrat": "{0} liegt im Vorrat – beim Rekrutieren wieder beschwörbar",
    "partie.tun.gebot": "die Beteiligten bieten geheim", "partie.tun.vorteil": "entscheidet: {0}", "partie.tun.rest": "verteilt den Rest der Entschädigung", "partie.tun.aufraeumen": "aufräumen, dann nächste Jahreszeit",
    "partie.e.schlacht": "Schlacht in {0} (Kriegsfeld {1}): {2}", "partie.e.kriegLeer": "Kriegsfeld {0} {1}: niemand da – Marker weg", "partie.e.kampflos": "Kriegsfeld {0} {1}: {2} nimmt den Marker kampflos",
    "partie.e.kriegEnde": "Krieg vorbei", "partie.e.geboten": "{0} hat geboten", "partie.e.geboteOffen": "Gebote aufgedeckt in {0}: {1}", "partie.e.vorteil": "{0} gewinnt {1}",
    "partie.e.vorteilLeer": "{0} gewinnt {1}, kann es aber nicht nutzen", "partie.e.verzicht": "{0} verzichtet auf {1}", "partie.e.seppuku": "{0}: Seppuku – {1} Figuren, +{1} SP, +{1} Ehre",
    "partie.e.geiselK": "{0} nimmt {1} als Geisel{2}", "partie.e.gestohlen": " und stiehlt 1 SP", "partie.e.ronin": "{0} heuert {1} Ronin an",
    "partie.e.ausgang": "{0} gewinnt die Schlacht in {1} – {2} Figuren sterben", "partie.e.dichter": "{0}: Kaiserliche Dichter, +{1} SP", "partie.e.entschaedigung": "{0} gibt jedem Verlierer {1} Münzen{2}",
    "partie.e.restOffen": " (Rest {0} nach Wahl)", "partie.e.rest": "{0} gibt je 1 Münze mehr an {1}", "partie.e.wertung": "Winterwertung – Sieg: {0}", "partie.e.monster": "{0} kauft {1} für {2} – das Monster steht in {3}", "partie.e.monsterSchrein": "{0} kauft {1} für {2} – steht als Shinto auf dem Schrein {3}",
  });
  Object.assign(RS.TEXTE.en, {
    "partie.typ.daimyo": "Daimyo", "partie.typ.shinto": "Shinto", "partie.typ.bushi": "Bushi",
    "partie.kurz.daimyo": "D", "partie.kurz.shinto": "S", "partie.kurz.bushi": "B",
    "partie.mandat.rekrutieren": "Recruit", "partie.mandat.marschieren": "Marshal", "partie.mandat.ausbilden": "Train",
    "partie.mandat.ernten": "Harvest", "partie.mandat.verraten": "Betray",
    "partie.mk.rekrutieren": "Recr.", "partie.mk.marschieren": "Marsh.", "partie.mk.ausbilden": "Train", "partie.mk.ernten": "Harv.", "partie.mk.verraten": "Betray",
    "partie.titel": "Turn", "partie.startTitel": "Start game", "partie.starten": "Start game",
    "partie.profil": "Mode", "partie.profil.regeln": "By the rules on screen", "partie.profil.mitzaehlen": "Track only (real board)",
    "partie.profilHinweis.regeln": "The rules engine guides you through the Tea Ceremony and the Political Phase and only allows legal moves. For now, resolve war on the real board and enter it as corrections.",
    "partie.profilHinweis.mitzaehlen": "As before: “Next” only advances season and phase; enter everything else as corrections. Nothing is rejected.",
    "partie.pruefClans": "Every seat has a clan with starting values (home, honor rank, income)",
    "partie.pruefSchreine": "4 shrines chosen", "partie.pruefSet": "Card set chosen",
    "partie.ohneStart": "{0}: no starting values – enter them in the Clans tab", "partie.eineQuelle": "starting values from 1 source",
    "partie.meinPlatz": "This browser plays", "partie.allePlaetze": "all seats (shared screen)",
    "partie.platzWaehlen": "Pick your seat", "partie.platzWaehlenHinweis": "In a live room everyone plays only their own seat; your name from the live window becomes the seat name.",
    "partie.ichBin": "I play {0}", "partie.vergeben": "{0} (taken)", "partie.duSpielst": "You play: {0}", "partie.platzFrei": "Release seat",
    "partie.nichtDeinPlatz": "That is not your seat – in a live room you only move for your own.", "partie.platzBesetzt": "This seat already belongs to someone else.",
    "partie.e.platz": "takes seat {0}", "partie.e.platzFrei": "releases their seat",
    "partie.schritt": "Step {0} of {1}", "partie.amZug": "Now: {0}", "partie.mitBonus": "with bonus", "partie.warte": "Waiting for {0} …",
    "partie.kiHinweis": "AI moves come with stage 3 – until then, play this seat yourselves.",
    "partie.aufbau": "Set up {0}: war provinces are drawn, everyone gets their income, hostages return.",
    "partie.aufbauKnopf": "Begin {0}",
    "partie.tee": "Tea Ceremony: everyone may choose an alliance partner (optional). If two choose each other, they are allied for this season.",
    "partie.buendnisMit": "Ally with", "partie.keinBuendnis": "– none –", "partie.wartetAuf": "waiting for {0}", "partie.verbuendetKurz": "allied ✓",
    "partie.ablauf.tee": "Tea", "partie.ablauf.kami": "Kami", "partie.ablauf.krieg": "War", "partie.reihe": "Order",
    "partie.beginnt": "{0} starts the Political Phase – {1}.", "partie.grundEhre": "highest honor", "partie.grundLinks": "left of {0}, who played the last mandate",
    "partie.stapelMarke": "holds the deck", "partie.alle": "everyone",
    "partie.tun.aufbau": "begin the season – income and war provinces", "partie.tun.tee": "choose alliance partners (optional), then continue",
    "partie.tun.waehlen": "chooses a mandate", "partie.tun.ausfuehren": "performs {0}", "partie.tun.kami": "uses {0}", "partie.tun.krieg": "war on the real board, then clean up",
    "partie.tun.mitzaehlen": "track, then continue",
    "partie.teeEnde": "End Tea Ceremony → Political Phase",
    "partie.geben": "Give (coins / Ronin)", "partie.gebenKnopf": "Give", "partie.an": "to",
    "partie.stapel": "{0} holds the mandate deck and chooses a mandate.", "partie.handZeigen": "Look at mandates (only {0} looks)", "partie.handZeigenLive": "Look at mandates",
    "partie.frageJa": "Yes", "partie.frageNein": "Cancel", "partie.frageMandat": "Choose “{0}”? This cannot be undone.",
    "partie.frageFestung": "Build a stronghold in {0} for {1}?", "partie.frageNichtsGeplant": "You planned no figure – really not marshal?",
    "partie.frageNichtMarschieren": "Really not marshal? Your figures stay where they are.",
    "partie.handWahl": "Click one – the other 3 go back face down on top of the deck.",
    "partie.mandatJetzt": "{0} (chosen by {1})", "partie.ausfuehren": "Perform", "partie.verzichten": "Pass",
    "partie.rekrutieren": "One figure from your reserve per own stronghold. Shinto to the gods: only now, when summoned – in the list under “Shinto to a shrine” (stays there until the season ends).", "partie.schreinGruppe": "Shinto to a shrine",
    "partie.festungIn": "Stronghold in {0}", "partie.keine": "– none –", "partie.zumSchrein": "Shinto → shrine {0}",
    "partie.bonusFigur": "Bonus: 1 more figure at one of your strongholds", "partie.bonusFigurLibelle": "Bonus: 1 more figure in any province (Dragonfly)", "partie.keineFestung": "No stronghold on the board – nothing to recruit.",
    "partie.marschieren": "Each figure may move once to an adjacent province (border or shipping route).", "partie.marschierenLibelle": "Dragonfly: each figure may move once to any province.", "partie.marschierenKroete": "Turtle: strongholds move too (click the castle).",
    "partie.bleibt": "stays", "partie.see": "(sea)", "partie.bonusFestung": "Bonus: build a stronghold for {0}", "partie.figurNr": "Figure {0}",
    "partie.lotusWahl": "Lotus: first place one tile face down, then announce any mandate.", "partie.lotusAnsage": "Face down: {0}. Which mandate do you announce?",
    "partie.e.mandatVerdeckt": "{0} places a mandate face down and announces {1} (Lotus)", "partie.e.koi": "{0} trades {1} Ronin for coins (Koi)",
    "partie.e.sonne": "{0} wins the honor tie (Sun): +1 coin, +1 VP; {1} loses 1 each",
    "partie.e.sonneIn": "☀ Tie in {1}: {0} wins on honor (Sun) – {0} +1 coin, +1 VP; {2} −1 coin, −1 VP",
    "partie.kriegGewonnen": "War token {0}: {1}",
    "partie.e.kriegsbeginn": "Start of war: {0} – {1}: {2}", "partie.e.kriegsbeginnHand": "Start of war: {0} has “{1}” – please resolve by hand (corrections)",
    "partie.e.fuchs": "Start of war: {0} (Fox) places 1 Bushi each in {1}", "partie.konto": "History: coins, VP, ronin", "partie.kontoSonst": "Move {0}", "partie.kontoStart": "Game start: income and starting values", "partie.zuletzt": "Last affected: {0}", "partie.keineFiguren": "No figures on the board.",
    "partie.ausbilden": "Buy 1 card from the display.", "partie.keineKarte": "no card", "partie.preis": "{0} coins", "partie.auslageLeer": "The display is empty.",
    "partie.ernten": "+1 coin.", "partie.ernteBonus": "Bonus – provinces where you have the most force:", "partie.ernteNichts": "none",
    "partie.verraten": "Replace up to 2 figures of 2 different players with your own of the same type (no Daimyo).",
    "partie.tausch": "Swap {0}", "partie.keinTausch": "– no swap –",
    "partie.kami": "Shrine {0}: {1} wins.", "partie.kamiKnopf": "Use Kami ability",
    "partie.fujin": "Up to 2 moves (the same figure may move twice).", "partie.bewegung": "Move {0}",
    "partie.raijin": "1 Bushi to any province.", "partie.ryujin": "1 card at full price.",
    "partie.krieg": "War Phase: resolve battles on the real board (comes as the next stage) and enter them under “Corrections” – figures, hostages, strongholds; coins, VP, Ronin and honor at the seats.",
    "partie.kriegEnde": "War done – clean up",
    "partie.mitzaehlen": "Tracking: enter values at the seats and under “Corrections”.", "partie.weiter": "Next",
    "partie.ende": "Game over. Please enter final scoring (Winter upgrades, war tokens) as VP corrections.",
    "partie.rangliste": "Ranking (VP, ties by honor)",
    "partie.korrekturen": "Corrections (enter war from the real board)",
    "partie.korrFigur": "Figure", "partie.korrFestung": "Stronghold", "partie.korrGeisel": "Hostage",
    "partie.setzen": "+1 place", "partie.wegnehmen": "−1 remove", "partie.nimmt": "takes from", "partie.nehmen": "Take hostage", "partie.zurueck": "return",
    "partie.schrein": "Shrine {0}", "partie.vorrat": "Reserve", "partie.festungen": "Strongholds", "partie.festung": "Stronghold", "partie.eineMuenze": "1 coin", "partie.karten": "Cards",
    "partie.geiseln": "Hostages", "partie.verbuendet": "allied with {0}", "partie.amZugMarke": "to act",
    "partie.gesperrt": "Locked during the game – “New game” ends it.",
    "partie.e.jahreszeit": "{0} begins – war provinces: {1}; income paid", "partie.e.buendnis": "Alliance: {0} and {1}",
    "partie.e.wunsch": "{0} wants an alliance with {1}", "partie.e.wunschWeg": "{0} wants no alliance", "partie.e.geloest": "Alliance dissolved: {0} and {1}",
    "partie.e.geschenk": "{0} gives {1}: {2} coins, {3} Ronin", "partie.e.mandat": "{0} chooses {1}",
    "partie.e.gebrochen": "{0} breaks the alliance and loses honor", "partie.e.beschworen": "{0} summons {1} in {2}",
    "partie.e.beschworenSchrein": "{0} sends a Shinto to the {1} shrine", "partie.e.monsterAufSchrein": "{0} places {1} as a Shinto on the {2} shrine", "partie.e.gezogen": "{0} moves {1}× {2}: {3} → {4}",
    "partie.e.festung": "{0} builds a stronghold in {1}", "partie.e.karte": "{0} buys {1} for {2}",
    "partie.e.ernte": "{0} harvests in {1}: {2}", "partie.e.ernteMuenze": "{0} gains 1 coin", "partie.e.verrat": "{0} replaces {1} of {2} in {3}",
    "partie.e.kamiZug": "Kami turn {0}", "partie.e.schrein": "{0}: {1} wins", "partie.e.phase": "{0} – {1}", "partie.e.spielende": "End of game",
    "partie.e.korrektur": "Correction: {0} {1} → {2}", "partie.e.figur": "Correction: {0} {1} {2} ({3})",
    "partie.e.festungK": "Correction: {0} stronghold {1} ({2})", "partie.e.geisel": "Correction: {0} takes {1} hostage ({2})",
    "partie.e.geiselZurueck": "Correction: {0} returns {1}", "partie.e.schreine": "Shrines: {0}", "partie.e.start": "Game started ({0})",
    "partie.e.quelle": "Note: starting values of {0} come from a single source – check against the real clan screen.",
    "partie.e.rueckgaengig": "undid the last step", "partie.ehre": "honor", "partie.ueberholt": "Your last step was overtaken by another player – please do it again.",
    "partie.alteFassung": "A player has an older version of the page – their state was not applied. Please pull the repo again.",
    "partie.groesser": "Show board large",
    "partie.vorteil.seppuku": "Seppuku", "partie.vorteil.geisel": "Take Hostage", "partie.vorteil.ronin": "Hire Ronin", "partie.vorteil.dichter": "Imperial Poets",
    "partie.kriegTitel": "War provinces in order", "partie.schlachtIn": "Battle in {0} (war province {1})", "partie.offenZeigen": "Coins and Ronin are shown openly before the battle (p. 22).",
    "partie.staerke": "Force", "partie.gebotAbgeben": "Place bid: {0} (only {0} looks)", "partie.gebotKnopf": "Place bid", "partie.gebotSumme": "Total {0} of {1} coins",
    "partie.hatGeboten": "has bid ✓", "partie.bietetNoch": "still bidding …", "partie.gebotHinweis": "Secret: spread coins over the advantages (resolved left to right). Coins not bid stay for later battles.",
    "partie.seppukuFrage": "Seppuku: {0} of your figures die – for +{0} VP and +{0} honor.", "partie.geiselFrage": "Take Hostage: take 1 figure of another player (no Daimyo) and steal 1 VP.",
    "partie.roninFrage": "Hire Ronin: +{0} Force in this battle (the Ronin stay).", "partie.ja": "Perform", "partie.nein": "Pass",
    "partie.restFrage": "Reparations: {0} coin(s) left over – who gets one more?", "partie.verteilen": "Distribute", "partie.kriegVorbei": "All war provinces are resolved.",
    "partie.aufraeumen": "Clean up → next season", "partie.monsterZiel": "Monster goes to", "partie.schreinGruppeKomainu": "Komainu to a shrine (counts as Shinto)", "partie.monsterKommtNach": "{0} goes onto the board in:",
    "partie.e.ernteNichts": "{0} harvests no province – nowhere the most force (only the 1 coin)",
    "partie.teeZuZweit": "With two players there are no alliances: you would be the only partners, and allies don't fight each other. Giving still works.", "partie.wertungTitel": "Winter scoring",
    "partie.w.vorher": "before", "partie.w.marker": "tokens", "partie.w.markerSp": "token VP", "partie.w.verschieden": "different", "partie.w.bonus": "bonus", "partie.w.gesamt": "total",
    "partie.sitzordnung": "Seating (clockwise)", "partie.platzNr": "Seat {0}", "partie.team": "Team with {0}",
    "partie.korrekturen.regeln": "Corrections – only for card effects the engine does not know yet (logged)",
    "partie.korrekturen.mitzaehlen": "Corrections (tracking at the real board)", "partie.korrWert": "Coins, VP, Ronin, honor",
    "partie.planHinweis": "Click one of your figures on the board, then the target province. Everyone sees the plan; only “Confirm” carries it out.",
    "partie.planLeer": "Nothing planned yet – without a plan all figures stay.", "partie.bestaetigen": "Confirm", "partie.planLeeren": "Clear plan", "partie.planWeg": "remove from plan",
    "partie.planAndere": "{0} is planning – the arrows on the board show the draft.", "partie.hierher": "here",
    "partie.sieg": "Winner: {0}", "partie.keinZurueck": "Revealed bids cannot be undone.", "partie.kriegsmarker": "War tokens", "partie.kriegNr": "War no. {0}: {1}",
    "partie.dran.waehlen": "picks mandate", "partie.dran.rekrutieren": "recruits", "partie.dran.marschieren": "marshals", "partie.dran.ausbilden": "trains",
    "partie.dran.ernten": "harvests", "partie.dran.verraten": "betrays", "partie.dran.gebot": "bidding", "partie.dran.entschaedigung": "pays out",
    "partie.dran.vorteil": "deciding", "partie.dran.kami": "uses {0}", "partie.monster": "Monsters", "partie.monsterBrett": "{0} stands on the board in {1}", "partie.monsterVorrat": "{0} is in the reserve – can be summoned again when recruiting",
    "partie.tun.gebot": "the players in the battle bid secretly", "partie.tun.vorteil": "decides: {0}", "partie.tun.rest": "distributes the rest of the reparations", "partie.tun.aufraeumen": "clean up, then next season",
    "partie.e.schlacht": "Battle in {0} (war province {1}): {2}", "partie.e.kriegLeer": "War province {0} {1}: nobody there – token discarded", "partie.e.kampflos": "War province {0} {1}: {2} takes the token without a battle",
    "partie.e.kriegEnde": "War is over", "partie.e.geboten": "{0} has bid", "partie.e.geboteOffen": "Bids revealed in {0}: {1}", "partie.e.vorteil": "{0} wins {1}",
    "partie.e.vorteilLeer": "{0} wins {1} but cannot use it", "partie.e.verzicht": "{0} passes on {1}", "partie.e.seppuku": "{0}: Seppuku – {1} figures, +{1} VP, +{1} honor",
    "partie.e.geiselK": "{0} takes {1} hostage{2}", "partie.e.gestohlen": " and steals 1 VP", "partie.e.ronin": "{0} hires {1} Ronin",
    "partie.e.ausgang": "{0} wins the battle in {1} – {2} figures die", "partie.e.dichter": "{0}: Imperial Poets, +{1} VP", "partie.e.entschaedigung": "{0} gives each loser {1} coins{2}",
    "partie.e.restOffen": " ({0} left over, winner's choice)", "partie.e.rest": "{0} gives 1 extra coin to {1}", "partie.e.wertung": "Winter scoring – winner: {0}", "partie.e.monster": "{0} buys {1} for {2} – the monster stands in {3}", "partie.e.monsterSchrein": "{0} buys {1} for {2} – placed as a Shinto on the {3} shrine",
  });

  let api = null;
  const ui = { hand: false, korrOffen: false, schluessel: "", gold: "", gebot: null, wahl: null, lotus: null, frage: null };
  const T = RS.t, esc = RS.esc;
  const Z = () => api.stand();
  const S = () => Z().spiel;
  const platz = id => Z().spieler.find(s => s.id === id);
  const sname = id => { const s = platz(id); return s ? s.name : id; };
  const clanVon = id => { const s = platz(id); return s ? RS.clan(s.clan) : null; };
  const farbe = id => { const c = clanVon(id); return c ? c.farbe : "#8a8076"; };
  const provName = id => ((RS.D.brett.provinzen.find(p => p.id === id)) || { name: id }).name;
  const kamiKarte = id => RS.D.karten.find(k => k.id === id);
  const kamiName = id => { const k = kamiKarte(id); return k ? RS.name(k) : id; };
  const karteName = id => { const k = RS.karte(id); return k ? RS.name(k) : id; };
  const typName = t => istMonster(t) ? karteName(R.karteVon(t.slice(8))) : t === "festung" ? T("partie.festung") : T("partie.typ." + t);
  const muenzen = n => n === 1 ? T("partie.eineMuenze") : T("partie.preis", n);
  const mandatName = m => T("partie.mandat." + m);
  const jzName = i => i >= R.JAHRESZEITEN.length ? T("tisch.endwertung") : RS.L("jahreszeit", R.JAHRESZEITEN[i]);
  const phaseName = p => T("tisch.phase." + p);
  const lage = ([x, y]) => "left:" + (x * 100 / BREIT).toFixed(2) + "%;top:" + (y * 100 / HOCH).toFixed(2) + "%";
  const opt = (wert, text, gewaehlt, aus) => '<option value="' + esc(wert) + '"' + (gewaehlt ? " selected" : "") + (aus ? " disabled" : "") + ">" + esc(text) + "</option>";
  const imRaum = () => !!(RS.liveTisch && RS.liveTisch.aktiv());
  const eigenerPlatz = () => { const ich = RS.liveIch(), p = Z().spieler.find(x => x.besitzer === ich); return p ? p.id : ""; };
  const meinPlatz = () => { if (imRaum()) return eigenerPlatz(); const m = RS.speicher.lesen("tisch.meinPlatz", ""); return Z().spieler.some(s => s.id === m) ? m : ""; };
  /* Im Live-Raum (Daniel 16.10.2026): nur für den eigenen Platz ziehen, kein „alle Plätze“. Ohne Raum: ein Bildschirm, wie bisher */
  const kiFrei = id => { const p = platz(id); return !!p && p.art === "ki" && !p.besitzer; };   // KI-Platz ohne Besitzer: zieht vorerst jeder (partie.kiHinweis)
  const darf = id => imRaum() ? !!id && (eigenerPlatz() === id || kiFrei(id)) : !meinPlatz() || meinPlatz() === id;
  function platzWahlHtml() {
    const z = Z(), ich = RS.liveIch(), mein = eigenerPlatz();
    if (mein) return '<div class="pz-platzwahl mein"><span>' + esc(T("partie.duSpielst", sname(mein))) + '</span> <button class="knopf hell klein" type="button" data-platz-frei>' + esc(T("partie.platzFrei")) + "</button></div>";
    return '<div class="pz-platzwahl"><b>' + esc(T("partie.platzWaehlen")) + '</b><span class="leise klein">' + esc(T("partie.platzWaehlenHinweis")) + "</span><div>" +
      z.spieler.map(p => { const frei = !p.besitzer || p.besitzer === ich;
        return '<button class="knopf' + (frei ? "" : " hell") + '" type="button" data-platz-wahl="' + p.id + '"' + (frei ? "" : " disabled") + ' style="--clan:' + farbe(p.id) + '">' +
          esc(frei ? T("partie.ichBin", p.name) : T("partie.vergeben", p.name)) + "</button>"; }).join("") + "</div></div>";
  }
  const ende = s => s.jahreszeit >= R.JAHRESZEITEN.length;
  /* Wer beginnt / hat den Stapel (S. 12): in der Politik der Halter; davor im Frühling die höchste Ehre, später links vom
     Letzten, der ein Mandat gespielt hat */
  function startSpieler(s) {
    if (!s || ende(s)) return null;
    const p = s.politik;
    if (R.PHASEN[s.phase] === "politik") return { id: p.am_zug, grund: null };
    if (s.jahreszeit === 0 || !p.naechster) return { id: s.ehre[0], grund: T("partie.grundEhre") };
    const i = s.sitz.indexOf(p.naechster), letzter = s.sitz[(i - 1 + s.sitz.length) % s.sitz.length];
    return { id: p.naechster, grund: T("partie.grundLinks", sname(letzter)) };
  }

  /* ---------- Startprüfung (auch vom Tisch beim Klick auf „Partie starten“ benutzt) ---------- */
  function startPruefung(z) {
    const ohne = z.spieler.filter(s => { const c = RS.clan(s.clan); return !c || !c.start || !c.start.heimat; });
    const punkte = [
      { ok: !ohne.length, text: T("partie.pruefClans"), fehlt: ohne.map(s => T("partie.ohneStart", s.name + (s.clan ? " (" + RS.clanName(RS.clan(s.clan)) + ")" : ""))) },
      { ok: z.kami.filter(Boolean).length === 4, text: T("partie.pruefSchreine") }
    ];
    if (z.profil !== "mitzaehlen") punkte.push({ ok: !!z.set, text: T("partie.pruefSet") });
    return { ok: punkte.every(p => p.ok), punkte };
  }

  /* ---------- Marschieren auf der Karte (Daniel 12.10.2026): erst Entwurf (für alle sichtbar, im Tisch-Stand z.entwurf),
     dann Bestätigen = ein Motor-Zug. Der Entwurf gilt nur für den Zug, in dem er entstand (s.zug) ---------- */
  function planAktiv(s) { const am = s && R.amZug(s); return am && am.art === "mandat_ausfuehren" && am.mandat === "marschieren" ? am : null; }
  function plan(s) { const am = planAktiv(s), e = Z().entwurf; return am && e && e.zug === s.zug && e.spieler === am.spieler ? e.zuege : []; }
  function verfuegbar(s, id, von, typ) {
    const f = s.provinzen[von].figuren[id], da = typ === "festung" ? (s.provinzen[von].festungen[id] || 0) : !f ? 0 : istMonster(typ) ? ((f.monster || []).includes(typ.slice(8)) ? 1 : 0) : f[typ] | 0;
    return da - plan(s).filter(m => m.von === von && m.typ === typ).length;
  }
  function planSetzen(zuege) { const s = S(), am = planAktiv(s); if (am) api.entwurf(zuege.length ? { zug: s.zug, spieler: am.spieler, zuege } : null); }

  /* ---------- Brett: Figuren, Festungen, Schreine, Leiste, Kriegsfelder, Ehre ---------- */
  function figurChip(id, f, festungen, von) {
    const s = S(), am = planAktiv(s), waehlbar = !!am && am.spieler === id && darf(id) && von;
    const knopf = (typ, inhalt) => {
      if (!waehlbar) return inhalt;
      const frei = verfuegbar(s, id, von, typ), an = ui.wahl && ui.wahl.von === von && ui.wahl.typ === typ;
      return '<button type="button" class="pb-wahl' + (an ? " an" : "") + '" data-fig="' + von + "|" + typ + '"' + (frei > 0 ? "" : " disabled") + ' title="' + esc(typName(typ)) + '">' + inhalt + "</button>";
    };
    const teile = TYPEN.filter(t => f && f[t] > 0).map(t => knopf(t, '<span class="pb-f">' + figurBild(t) + (f[t] > 1 ? "<i>" + f[t] + "</i>" : "") + "</span>"));
    ((f && f.monster) || []).forEach(m => teile.push(knopf("monster:" + m, figurBild("monster:" + m))));
    const burg = '<span class="pb-f">' + BURG + (festungen > 1 ? "<i>" + festungen + "</i>" : "") + "</span>";
    if (festungen) teile.push(R.istClan(s, id, "schildkroete") ? knopf("festung", burg) : burg);   // Schildkröte: Festungen ziehen mit
    const titel = sname(id) + ": " + TYPEN.filter(t => f && f[t] > 0).map(t => f[t] + " " + typName(t)).concat(((f && f.monster) || []).map(m => typName("monster:" + m)))
      .concat(festungen ? [festungen + " " + T(festungen === 1 ? "partie.festung" : "partie.festungen")] : []).join(", ");
    return '<span class="pb-fig" style="--clan:' + farbe(id) + '" title="' + esc(titel) + '">' + teile.join("") + "</span>";
  }
  /* Provinzen, die der letzte Zug betroffen hat (alle Ereignisse mit derselben Zeit wie der oberste Protokolleintrag) */
  /* Ziel des gekauften Monsters: Provinz oder (nur Komainu) „schrein:<kami>“ */
  function monsterZielWert(feld, karte) {
    const z = feld.querySelector("[data-monster-ziel]"), v = z ? z.value : "";
    if (v.startsWith("schrein:")) return karte === "komainu" ? { schrein: v.slice(8) } : {};   // Schrein nur für den Komainu
    return { provinz: v || undefined };
  }
  function zuletztProvinzen() {
    const pr = Z().protokoll || [], t = pr.length && pr[0].t, ids = [];
    if (!t) return ids;
    pr.filter(p => p.t === t && p.e).forEach(p => [p.e.provinz, p.e.nach].concat(p.e.provinzen || []).forEach(id => { if (id && POS.provinz[id] && !ids.includes(id)) ids.push(id); }));
    const sch = S() && S().krieg && S().krieg.schlacht; if (sch && !ids.includes(sch.provinz)) ids.push(sch.provinz);
    return ids;
  }
  function brettHtml() {
    const z = Z(), s = z.spiel, teile = ['<img src="bilder/brett/brett.jpg" alt="">'];
    const kami = s ? s.kami : z.kami;
    kami.forEach((id, i) => {
      const k = id && kamiKarte(id); if (!k || !POS.schrein[i]) return;
      const shinto = s && s.schreine[id] ? Object.entries(s.schreine[id]).filter(([, n]) => n > 0) : [];
      if (s && s.schreinMonster && s.schreinMonster[id]) Object.entries(s.schreinMonster[id]).forEach(([sid, l]) => { if (l.length) { const e = shinto.find(x => x[0] === sid); if (e) e[1] += l.length; else shinto.push([sid, l.length]); } });
      teile.push('<div class="pb-schrein" style="' + lage(POS.schrein[i]) + '" title="' + esc(kamiName(id) + " – " + T("tisch.kami." + id)) + '">' +
        '<img alt="" src="' + k.bild.sauber_klein + '"><span class="pb-name">' + esc(kamiName(id)) + "</span>" +
        (shinto.length ? '<span class="pb-shinto">' + shinto.map(([sid, n]) => '<span class="pb-fig" style="--clan:' + farbe(sid) + '" title="' + esc(sname(sid) + ": " + n + " Shinto") + '"><span class="pb-f">' + figurBild("shinto") + (n > 1 ? "<i>" + n + "</i>" : "") + "</span></span>").join("") + "</span>" : "") + "</div>");
    });
    if (!s) return teile.join("");
    Object.entries(POS.provinz).forEach(([id, xy]) => {
      const p = s.provinzen[id]; if (!p) return;
      const wer = s.sitz.filter(sid => p.figuren[sid] || p.festungen[sid]);
      if (wer.length) teile.push('<div class="pb-prov" style="' + lage(xy) + '" title="' + esc(provName(id)) + '">' + wer.map(sid => figurChip(sid, p.figuren[sid], p.festungen[sid], id)).join("") + "</div>");
    });
    const zuletzt = zuletztProvinzen();                       // Flo: Provinz eines Ereignisses hervorheben
    zuletzt.forEach(id => { const xy = POS.kreis[id] || POS.provinz[id]; if (xy) teile.push('<div class="pb-hell" style="' + lage(xy) + '" title="' + esc(T("partie.zuletzt", provName(id))) + '"></div>'); });
    const am = planAktiv(s), entwurf = plan(s);
    if (am && entwurf.length) {
      teile.push('<svg class="pb-pfeile" viewBox="0 0 ' + BREIT + " " + HOCH + '" aria-hidden="true"><defs><marker id="pb-spitze" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="' + farbe(am.spieler) + '"/></marker></defs>' +
        entwurf.map((m, i) => { const [x1, y1] = POS.provinz[m.von], [x2, y2] = POS.provinz[m.nach], ver = (i % 3 - 1) * 14;
          return '<path d="M' + x1 + " " + (y1 + ver) + " Q" + ((x1 + x2) / 2 + ver) + " " + ((y1 + y2) / 2 - 60) + " " + x2 + " " + (y2 + ver) + '" stroke="' + farbe(am.spieler) + '" />'; }).join("") + "</svg>");
      entwurf.forEach((m, i) => { const [x1, y1] = POS.provinz[m.von], [x2, y2] = POS.provinz[m.nach];
        teile.push('<div class="pb-planfig" style="' + lage([(x1 + x2) / 2 + (i % 3 - 1) * 14, (y1 + y2) / 2 - 30]) + ";--clan:" + farbe(am.spieler) + '">' +
          (darf(am.spieler) ? '<button type="button" data-plan-weg="' + i + '" title="' + esc(T("partie.planWeg")) + '">' + figurBild(m.typ) + "<b>✕</b></button>" : figurBild(m.typ)) + "</div>"); });
    }
    if (am && ui.wahl && darf(am.spieler)) {                    // Ziel-Felder: Nachbarn der gewählten Provinz
      const nb = s.nachbarn[ui.wahl.von];
      (R.istClan(s, am.spieler, "libelle") ? Object.keys(s.provinzen).filter(z => z !== ui.wahl.von) : nb.land.concat(nb.see)).forEach(z => teile.push('<div class="pb-zielfeld" style="' + lage(POS.provinz[z]) + '"><button type="button" data-ziel="' + z + '">' + esc(T("partie.hierher")) + " · " + esc(provName(z)) + "</button></div>"));
    }
    // Politik-Leiste: gespielte Mandate, aktueller Schritt hervorgehoben
    let m = 0, k = 0;
    const politik = R.PHASEN[s.phase] === "politik" && !ende(s);
    R.LEISTE.forEach((art, i) => {
      const jetzt = politik && i === s.politik.schritt;
      if (art === "m") {
        const gespielt = (s.politik.angesagt || s.politik.ausgelegt)[m];
        teile.push('<div class="pb-mandat' + (gespielt ? " belegt m-" + gespielt : "") + (jetzt ? " jetzt" : "") + '" style="' + lage(POS.mandat[m]) + '"' +
          (gespielt ? ' title="' + esc(mandatName(gespielt)) + '"' : "") + ">" + (gespielt ? "<span>" + esc(T("partie.mk." + gespielt)) + "</span>" : "") + "</div>");
        m++;
      } else { if (jetzt) teile.push('<div class="pb-kami jetzt" style="' + lage(POS.kami[k]) + '"></div>'); k++; }
    });
    const jz = R.JAHRESZEITEN[s.jahreszeit];
    s.kriegsprovinzen.forEach((id, i) => {
      const p = RS.D.brett.provinzen.find(x => x.id === id);
      const sieger = s.sitz.find(sid => (s.kriegsmarker[sid] || []).some(m => m.provinz === id && m.jahreszeit === jz));   // Flo: Marker gleich beim Sieger zeigen
      if (POS.krieg[i]) teile.push('<div class="pb-krieg' + (sieger ? " gewonnen" : "") + '" style="' + lage(POS.krieg[i]) + ";--prov:" + (p ? p.farbe : "#888") + (sieger ? ";--clan:" + farbe(sieger) : "") + '"' +
        (sieger ? ' title="' + esc(T("partie.kriegGewonnen", provName(id), sname(sieger))) + '"' : "") + ">" + esc(provName(id)) + (sieger ? '<span class="pb-sieger">' + esc(sname(sieger)) + "</span>" : "") + "</div>");
      if (POS.kreis[id]) teile.push('<div class="pb-kreis" style="' + lage(POS.kreis[id]) + ";--prov:" + (p ? p.farbe : "#888") + '" title="' + esc(T("partie.kriegNr", i + 1, provName(id))) + '">' + (i + 1) + "</div>");
    });
    s.ehre.slice(0, POS.ehre.length).forEach((sid, i) => teile.push('<div class="pb-ehre" style="' + lage(POS.ehre[i]) + ";--clan:" + farbe(sid) + '" title="' + esc((i + 1) + ". " + sname(sid)) + '"></div>'));
    const proFeld = {};                                         // Siegpunkt-Leiste: über 50 wieder ab 1, Marker mit „+50"
    s.sitz.forEach(sid => { const sp = s.spieler[sid].sp, feld = sp > 50 ? ((sp - 1) % 50) + 1 : sp; (proFeld[feld] = proFeld[feld] || []).push([sid, sp]); });
    Object.entries(proFeld).forEach(([feld, liste]) => liste.forEach(([sid, sp], i) => {
      const [x, y] = POS.sp[feld]; const dx = (i % 3) * 9 - (Math.min(liste.length, 3) - 1) * 4.5, dy = Math.floor(i / 3) * -9;
      teile.push('<div class="pb-sp" style="' + lage([x + dx, y + dy]) + ";--clan:" + farbe(sid) + '" title="' + esc(sname(sid) + ": " + sp + " SP") + '">' + (sp > 50 ? "<i>+" + (Math.floor((sp - 1) / 50) * 50) + "</i>" : "") + "</div>");
    }));
    s.buendnisse.forEach(([a, b], i) => teile.push('<div class="pb-bund" style="' + lage([POS.bund[0], POS.bund[1] + i * 44]) + '" title="' + esc(T("partie.e.buendnis", sname(a), sname(b))) + '">' +
      '<span style="--clan:' + farbe(a) + '"></span><span style="--clan:' + farbe(b) + '"></span></div>'));
    const st = startSpieler(s);
    if (st) teile.push('<div class="pb-stapel" style="' + lage(POS.stapel) + ";--clan:" + farbe(st.id) + '" title="' + esc(sname(st.id) + " – " + T("partie.stapelMarke")) + '">' + STAPEL + "</div>");
    return teile.join("");
  }

  /* ---------- Protokoll-Texte (erst beim Zeichnen übersetzt) ---------- */
  function belohnung(e) {
    return [["sp", "SP"], ["muenzen", "M"], ["ronin", "R"]].filter(([f]) => e[f]).map(([f, sym]) => e[f] + " " + sym).join(", ");
  }
  function ereignisText(e) {
    const n = sname;
    switch (e.art) {
      case "start": return T("partie.e.start", T("partie.profil." + e.profil));
      case "quelle": return T("partie.e.quelle", e.clans.map(id => { const c = RS.clan(id); return c ? RS.clanName(c) : id; }).join(", "));
      case "jahreszeit": return T("partie.e.jahreszeit", RS.L("jahreszeit", e.jahreszeit), e.kriegsprovinzen.map(provName).join(", "));
      case "buendnis": return T("partie.e.buendnis", n(e.a), n(e.b));
      case "wunsch": return e.partner ? T("partie.e.wunsch", n(e.spieler), n(e.partner)) : T("partie.e.wunschWeg", n(e.spieler));
      case "buendnis_geloest": return T("partie.e.geloest", n(e.a), n(e.b));
      case "geschenk": return T("partie.e.geschenk", n(e.von), n(e.an), e.muenzen, e.ronin);
      case "mandat": return e.verdeckt ? T("partie.e.mandatVerdeckt", n(e.spieler), mandatName(e.mandat)) : T("partie.e.mandat", n(e.spieler), mandatName(e.mandat));
      case "koi_tausch": return T("partie.e.koi", n(e.spieler), e.anzahl);
      case "kriegsbeginn": return T("partie.e.kriegsbeginn", n(e.spieler), karteName(e.karte), belohnung(e) || "–") + (e.von && e.von.length ? " (" + e.von.map(n).join(", ") + " −1)" : "");
      case "kriegsbeginn_hand": return T("partie.e.kriegsbeginnHand", n(e.spieler), karteName(e.karte));
      case "fuchs_gegenwart": return T("partie.e.fuchs", n(e.spieler), e.provinzen.map(provName).join(", "));
      case "sonne": return e.provinz ? T("partie.e.sonneIn", n(e.spieler), provName(e.provinz), e.gegner.map(n).join(", ")) : T("partie.e.sonne", n(e.spieler), e.gegner.map(n).join(", "));
      case "buendnis_gebrochen": return T("partie.e.gebrochen", n(e.spieler));
      case "beschworen": return e.schrein ? (e.typ && e.typ !== "shinto" ? T("partie.e.monsterAufSchrein", n(e.spieler), typName(e.typ), kamiName(e.schrein)) : T("partie.e.beschworenSchrein", n(e.spieler), kamiName(e.schrein))) : T("partie.e.beschworen", n(e.spieler), typName(e.typ), provName(e.provinz));
      case "gezogen": return T("partie.e.gezogen", n(e.spieler), e.anzahl, typName(e.typ), provName(e.von), provName(e.nach));
      case "festung": return T("partie.e.festung", n(e.spieler), provName(e.provinz));
      case "karte": return e.monster && e.provinz ? T("partie.e.monster", n(e.spieler), karteName(e.karte), muenzen(e.preis), provName(e.provinz))
        : e.schrein ? T("partie.e.monsterSchrein", n(e.spieler), karteName(e.karte), muenzen(e.preis), kamiName(e.schrein)) : T("partie.e.karte", n(e.spieler), karteName(e.karte), muenzen(e.preis));
      case "schlacht": return T("partie.e.schlacht", provName(e.provinz), e.nummer, e.teilnehmer.map(n).join(", "));
      case "krieg_leer": return T("partie.e.kriegLeer", e.nummer, provName(e.provinz));
      case "krieg_kampflos": return T("partie.e.kampflos", e.nummer, provName(e.provinz), n(e.gewinner));
      case "krieg_ende": return T("partie.e.kriegEnde");
      case "geboten": return T("partie.e.geboten", n(e.spieler));
      case "gebote_offen": return T("partie.e.geboteOffen", provName(e.provinz), Object.entries(e.gebote).map(([id, g]) => n(id) + " " + R.VORTEILE.map(v => g[v]).join("/")).join(" · "));
      case "vorteil": return T("partie.e.vorteil", n(e.spieler), T("partie.vorteil." + e.vorteil));
      case "vorteil_leer": return T("partie.e.vorteilLeer", n(e.spieler), T("partie.vorteil." + e.vorteil));
      case "vorteil_verzicht": return T("partie.e.verzicht", n(e.spieler), T("partie.vorteil." + e.vorteil));
      case "seppuku": return T("partie.e.seppuku", n(e.spieler), e.anzahl);
      case "geisel": return T("partie.e.geiselK", n(e.spieler), n(e.besitzer) + " " + typName(e.typ), e.sp ? T("partie.e.gestohlen") : "");
      case "ronin": return T("partie.e.ronin", n(e.spieler), e.anzahl);
      case "schlacht_ausgang": return T("partie.e.ausgang", n(e.sieger), provName(e.provinz), e.tote);
      case "dichter": return T("partie.e.dichter", n(e.spieler), e.sp);
      case "entschaedigung": return T("partie.e.entschaedigung", n(e.sieger), e.je, e.rest ? T("partie.e.restOffen", e.rest) : "");
      case "entschaedigung_rest": return T("partie.e.rest", n(e.sieger), e.extra.map(n).join(", "));
      case "wertung": return T("partie.e.wertung", e.sieger.map(n).join(" + "));
      case "ernte": return e.provinz ? T("partie.e.ernte", n(e.spieler), provName(e.provinz), belohnung(e) || "–") : T("partie.e.ernteMuenze", n(e.spieler));
      case "ernte_nichts": return T("partie.e.ernteNichts", n(e.spieler));
      case "verrat": return T("partie.e.verrat", n(e.spieler), typName(e.typ), n(e.gegner), provName(e.provinz));
      case "kami_zug": return T("partie.e.kamiZug", e.nummer);
      case "schrein": return T("partie.e.schrein", kamiName(e.kami), n(e.gewinner));
      case "phase": return T("partie.e.phase", RS.L("jahreszeit", e.jahreszeit), phaseName(e.phase));
      case "spielende": return T("partie.e.spielende");
      case "korrektur": return T("partie.e.korrektur", n(e.spieler), e.feld === "ehre" ? T("partie.ehre") : T("tisch.z." + e.feld), e.feld === "ehre" ? e.wert + "." : e.wert);
      case "figur_korrektur": return T("partie.e.figur", n(e.spieler), typName(e.typ), e.um > 0 ? "+1" : "−1", e.schrein ? T("partie.schrein", kamiName(e.schrein)) : provName(e.provinz));
      case "festung_korrektur": return T("partie.e.festungK", n(e.spieler), e.um > 0 ? "+1" : "−1", provName(e.provinz));
      case "geisel_korrektur": return e.um > 0 ? T("partie.e.geisel", n(e.halter), n(e.besitzer) + " " + typName(e.typ), provName(e.provinz)) : T("partie.e.geiselZurueck", n(e.halter), n(e.besitzer) + " " + typName(e.typ));
      case "schreine": return T("partie.e.schreine", e.kami.map(kamiName).join(", "));
      case "rueckgaengig": return e.wer + " " + T("partie.e.rueckgaengig");
      default: return "";
    }
  }
  const STILL = ["mandat_ende"];                               // Ereignisse ohne eigene Protokollzeile

  /* ---------- Zug-Feld ---------- */
  function spielerAuswahl(feld, auswahl, ohne) {
    return '<select data-feld="' + feld + '">' + Z().spieler.filter(p => !(ohne || []).includes(p.id)).map(p => opt(p.id, p.name, p.id === auswahl)).join("") + "</select>";
  }
  function gebenHtml(offen) {
    const s = S();
    return '<details class="pz-block"' + (offen ? " open" : "") + "><summary>" + esc(T("partie.geben")) + '</summary><div class="pz-zeile">' +
      spielerAuswahl("geben-von", meinPlatz() || s.sitz[0]) + " " + esc(T("partie.an")) + " " + spielerAuswahl("geben-an", s.sitz.find(x => x !== (meinPlatz() || s.sitz[0]))) +
      '<label>' + RS.ICON.M + ' <input type="number" min="0" value="0" data-feld="geben-m"></label>' +
      '<label>' + RS.ICON.R + ' <input type="number" min="0" value="0" data-feld="geben-r"></label>' +
      '<button class="knopf hell" type="button" data-zug="geben">' + esc(T("partie.gebenKnopf")) + "</button></div></details>";
  }
  function startHtml() {
    const z = Z(), p = startPruefung(z);
    return "<h3>" + esc(T("partie.startTitel")) + "</h3>" + (imRaum() ? platzWahlHtml() : "") +
      '<div class="pz-profil">' + esc(T("partie.profil")) + ": " + ["regeln", "mitzaehlen"].map(w =>
        '<label><input type="radio" name="pz-profil" value="' + w + '"' + ((z.profil || "regeln") === w ? " checked" : "") + "> " + esc(T("partie.profil." + w)) + "</label>").join(" ") + "</div>" +
      '<p class="leise klein">' + esc(T("partie.profilHinweis." + (z.profil || "regeln"))) + "</p>" +
      '<ul class="pz-pruef">' + p.punkte.map(x => '<li class="' + (x.ok ? "ok" : "fehlt") + '">' + (x.ok ? "✓ " : "✗ ") + esc(x.text) +
        (x.fehlt && x.fehlt.length ? "<small>" + x.fehlt.map(esc).join("<br>") + "</small>" : "") + "</li>").join("") + "</ul>" +
      '<button class="knopf" type="button" data-zug="start"' + (p.ok ? "" : " disabled") + ">" + esc(T("partie.starten")) + "</button>";
  }
  function kopfHtml(s) {
    const pol = R.PHASEN[s.phase] === "politik" && !ende(s);
    return '<div class="pz-kopf"><h3>' + esc(jzName(s.jahreszeit)) + (ende(s) ? "" : " · " + esc(phaseName(R.PHASEN[s.phase]))) +
      (pol ? ' <small class="leise">' + esc(T("partie.schritt", Math.min(s.politik.schritt + 1, R.LEISTE.length), R.LEISTE.length)) + "</small>" : "") + "</h3>" +
      (imRaum() ? "" : '<label class="pz-mein"><span>' + esc(T("partie.meinPlatz")) + '</span> <select data-feld="mein-platz">' + opt("", T("partie.allePlaetze"), !meinPlatz()) +
      Z().spieler.map(p => opt(p.id, p.name, p.id === meinPlatz())).join("") + "</select></label>") + "</div>" + (imRaum() ? platzWahlHtml() : "");
  }
  /* Ablauf der Jahreszeit: Vorbereitung · Tee · M1 M2 M3 · Kami · M4 M5 · Kami · M6 M7 · Kami · Krieg */
  function ablaufHtml(s) {
    const schritte = [["aufbau", phaseName("aufbau")], ["tee", T("partie.ablauf.tee")]];
    let m = 0;
    R.LEISTE.forEach(a => { if (a === "m") { const g = (s.politik.angesagt || s.politik.ausgelegt)[m]; schritte.push(["m" + (g ? " m-" + g : ""), g ? T("partie.mk." + g) : "M" + (m + 1)]); m++; } else schritte.push(["k", T("partie.ablauf.kami")]); });
    schritte.push(["krieg", T("partie.ablauf.krieg")]);
    const ph = R.PHASEN[s.phase];
    const jetzt = ph === "aufbau" ? 0 : ph === "tee" ? 1 : ph === "politik" ? 2 + Math.min(s.politik.schritt, R.LEISTE.length - 1) : schritte.length - 1;
    return '<ol class="pz-ablauf">' + schritte.map(([art, text], i) => '<li class="' + art + (i < jetzt ? " durch" : i === jetzt ? " jetzt" : "") + '">' + esc(text) + "</li>").join("") + "</ol>";
  }
  /* Was ist jetzt zu tun – und von wem */
  function jetztHtml(s) {
    const ph = R.PHASEN[s.phase];
    let id = null, tun = "", bonus = false;
    if (s.profil === "mitzaehlen") tun = ph === "tee" ? T("partie.tun.tee") : T("partie.tun.mitzaehlen");
    else if (ph === "aufbau") tun = T("partie.tun.aufbau");
    else if (ph === "tee") tun = T("partie.tun.tee");
    else if (ph === "politik") {
      const am = R.amZug(s); id = am.spieler; bonus = am.art === "mandat_ausfuehren" && am.bonus && am.mandat !== "verraten";
      tun = am.art === "mandat_waehlen" ? T("partie.tun.waehlen") : am.art === "mandat_ausfuehren" ? T("partie.tun.ausfuehren", mandatName(am.mandat)) : T("partie.tun.kami", kamiName(am.kami));
    } else {
      const am = R.amZug(s);
      if (!am) tun = T("partie.tun.aufraeumen");
      else if (am.art === "gebot") tun = T("partie.tun.gebot");
      else { id = am.spieler; tun = am.art === "entschaedigung" ? T("partie.tun.rest") : T("partie.tun.vorteil", T("partie.vorteil." + am.vorteil)); }
    }
    const st = startSpieler(s);
    return '<p class="pz-jetzt" style="--clan:' + (id ? farbe(id) : "var(--zinnober)") + '"><span class="ehre-punkt"></span><b>' + esc(T("partie.amZug", id ? sname(id) : T("partie.alle"))) + "</b> – " + esc(tun) +
      (bonus ? ' <span class="pz-bonus">' + esc(T("partie.mitBonus")) + "</span>" : "") + "</p>" +
      (st && st.grund && (ph === "aufbau" || ph === "tee") ? '<p class="pz-beginnt" style="--clan:' + farbe(st.id) + '"><span class="pz-stapel">' + STAPEL + "</span>" + esc(T("partie.beginnt", sname(st.id), st.grund)) + "</p>" : "");
  }
  /* Reihenfolge beim Ausführen eines Mandats: ✓ erledigt, rot = dran */
  function reiheHtml(s) {
    const o = s.politik.offen;
    return '<div class="pz-reihe"><span class="leise klein">' + esc(T("partie.reihe")) + ":</span> " + o.reihe.map((id, i) =>
      '<span class="pz-glied' + (i < o.i ? " durch" : i === o.i ? " jetzt" : "") + '" style="--clan:' + farbe(id) + '">' + (i < o.i ? "✓ " : "") + esc(sname(id)) + "</span>").join('<span class="leise">→</span>') + "</div>";
  }
  /* Teezeremonie: je Spieler ein freiwilliger Wunsch-Partner; gegenseitig = Bündnis (Motor-Zug buendnis_wunsch) */
  function teeHtml(s) {
    if (s.sitz.length === 2) return '<p class="klein">' + esc(T("partie.teeZuZweit")) + "</p>";   // nur ein möglicher Partner: ein Bündnis hebt jede Schlacht auf
    const zeilen = s.sitz.map(id => {
      const bund = s.buendnisse.find(b => b.includes(id)), partner = bund && bund.find(x => x !== id), wunsch = (s.wuensche || {})[id] || "";
      const status = partner ? '<span class="pz-ok">' + esc(T("partie.verbuendetKurz")) + "</span>" : wunsch ? '<span class="leise klein">' + esc(T("partie.wartetAuf", sname(wunsch))) + "</span>" : "";
      return '<div class="pz-bund" style="--clan:' + farbe(id) + '"><span class="ehre-punkt"></span><b>' + esc(sname(id)) + '</b><label><span class="leise klein">' + esc(T("partie.buendnisMit")) + '</span> <select data-wunsch="' + id + '"' + (darf(id) ? "" : " disabled") + ">" +
        opt("", T("partie.keinBuendnis"), !wunsch) + s.sitz.filter(x => x !== id).map(x => opt(x, sname(x), x === wunsch)).join("") + "</select></label>" + status + "</div>";
    });
    return '<p class="klein">' + esc(T("partie.tee")) + '</p><div class="pz-buende">' + zeilen.join("") + "</div>";
  }
  function wer(id) {                                          // Name und Bonus stehen schon in der Jetzt-Zeile
    const p = platz(id);
    return p && p.art === "ki" ? '<p class="leise klein">' + esc(T("partie.kiHinweis")) + "</p>" : "";
  }
  const knoepfe = (art, text) => '<div class="pz-knoepfe"><button class="knopf" type="button" data-zug="' + art + '">' + esc(T(text || (art === "kami" ? "partie.kamiKnopf" : "partie.ausfuehren"))) + "</button>" +
    '<button class="knopf hell" type="button" data-zug="verzichten">' + esc(T("partie.verzichten")) + "</button></div>";
  function eigeneFiguren(s, id) {
    const liste = [];
    Object.keys(s.provinzen).forEach(p => { const f = s.provinzen[p].figuren[id]; if (!f) return;
      TYPEN.forEach(t => { for (let i = 0; i < f[t]; i++) liste.push({ provinz: p, typ: t, nr: i + 1 }); });
      (f.monster || []).forEach(m => liste.push({ provinz: p, typ: "monster:" + m, nr: "" })); });
    return liste;
  }
  const nachbarn = (s, p) => s.nachbarn[p].land.map(n => [n, provName(n)]).concat(s.nachbarn[p].see.map(n => [n, provName(n) + " " + T("partie.see")]));
  function kartenWahl(s, id, rabatt) {
    if (!s.auslage.length) return '<p class="leise">' + esc(T("partie.auslageLeer")) + "</p>";
    const geld = s.spieler[id].muenzen, orte = Object.keys(s.provinzen).filter(p => R.istClan(s, id, "libelle") || s.provinzen[p].festungen[id]);
    const komainu = s.auslage.some(k => k.id === "komainu");
    const ziel = s.auslage.some(k => R.MONSTER_ARTEN.includes(k.art)) && (orte.length || komainu) ? '<label class="pz-feld pz-monsterziel" hidden><span data-monster-text>' + esc(T("partie.monsterZiel")) + '</span> <select data-monster-ziel>' + orte.map(p => opt(p, provName(p))).join("") +
      (komainu ? '<optgroup data-nur-komainu label="' + esc(T("partie.schreinGruppeKomainu")) + '">' + s.kami.map(k => opt("schrein:" + k, T("partie.schrein", kamiName(k)))).join("") + "</optgroup>" : "") + "</select></label>" : "";
    // Karten als Bilder (Daniel 12.10.2026): antippen = auswählen, ⤢ = groß ansehen; zu teure Karten blass
    return '<div class="pz-auslage"><label class="pz-kachel pz-keine"><input type="radio" name="pz-karte" value="" checked><span>' + esc(T("partie.keineKarte")) + "</span></label>" +
      s.auslage.map(k => { const preis = R.preisFuer(s, id, k.kosten, rabatt), teuer = preis > geld;
        return '<label class="pz-kachel' + (teuer ? " zu-teuer" : "") + '" title="' + esc(karteName(k.id)) + '"><input type="radio" name="pz-karte" value="' + esc(k.id) + '"' + (teuer ? " disabled" : "") + ">" +
          '<span class="pz-kartenbild" data-karte-bild="' + esc(k.id) + '"></span><span class="pz-preis">' + preis + " " + RS.ICON.M + "</span>" +
          '<button type="button" class="pz-lupe" data-gross="' + esc(k.id) + '" aria-label="' + esc(karteName(k.id)) + '">⤢</button></label>'; }).join("") + "</div>" + ziel;
  }
  function mandatForm(s, id, mandat, bonus) {
    const sp = s.spieler[id];
    if (mandat === "rekrutieren") {
      const libelle = R.istClan(s, id, "libelle"), festen = Object.keys(s.provinzen).filter(p => s.provinzen[p].festungen[id]);
      const orte = libelle ? Object.keys(s.provinzen) : festen;
      if (!festen.length) return '<p class="leise">' + esc(T("partie.keineFestung")) + "</p>";
      const monster = sp.vorrat.monster.map(m => "monster:" + m);
      const wahl = (attr) => opt("", T("partie.keine")) + TYPEN.map(t => opt(t, typName(t) + " (" + sp.vorrat[t] + ")", false, !sp.vorrat[t])).join("") +
        monster.map(m => opt(m, typName(m))).join("") + '<optgroup label="' + esc(T("partie.schreinGruppe")) + '">' +
        s.kami.map(k => opt("shinto@" + k, T("partie.zumSchrein", kamiName(k)), false, !sp.vorrat.shinto)).join("") + "</optgroup>" +
        monster.filter(m => m.split(":")[1].split("#")[0] === "komainu").map(m => '<optgroup label="' + esc(T("partie.schreinGruppeKomainu")) + '">' +
          s.kami.map(k => opt(m + "@" + k, T("partie.schrein", kamiName(k)))).join("") + "</optgroup>").join("");
      let html = '<p class="klein">' + esc(T("partie.rekrutieren")) + "</p>";
      if (libelle) { const n = R.festungenAufKarte(s, id);                           // Libelle (S. 26): jede Provinz, eine Figur je Festung
        for (let i = 0; i < n; i++) html += '<label class="pz-feld">' + esc(T("partie.figurNr", i + 1)) + ' <span class="pz-paar"><select data-rufen-ort>' + orte.map(p => opt(p, provName(p))).join("") +
          '</select><select data-rufen="">' + wahl() + "</select></span></label>"; }
      else festen.forEach(p => { for (let i = 0; i < s.provinzen[p].festungen[id]; i++) html += '<label class="pz-feld">' + esc(T("partie.festungIn", provName(p))) + ' <select data-rufen="' + p + '">' + wahl() + "</select></label>"; });
      if (bonus) html += '<label class="pz-feld pz-bonusfeld">' + esc(T(libelle ? "partie.bonusFigurLibelle" : "partie.bonusFigur")) + ' <select data-bonus>' + opt("", T("partie.keine")) +
        orte.map(p => TYPEN.map(t => opt(p + "|" + t, provName(p) + ": " + typName(t), false, !sp.vorrat[t])).join("") + monster.map(m => opt(p + "|" + m, provName(p) + ": " + typName(m))).join("") +
          s.kami.map(k => opt(p + "|shinto@" + k, provName(p) + ": " + T("partie.zumSchrein", kamiName(k)), false, !sp.vorrat.shinto)).join("") +
          monster.filter(m => m.split(":")[1].split("#")[0] === "komainu").map(m => s.kami.map(k => opt(p + "|" + m + "@" + k, provName(p) + ": " + typName(m) + " → " + T("partie.schrein", kamiName(k)))).join("")).join("")).join("") + "</select></label>";
      return html;
    }
    if (mandat === "marschieren") {
      const figs = eigeneFiguren(s, id), entwurf = plan(s);
      let html = '<p class="klein">' + esc(T(R.istClan(s, id, "libelle") ? "partie.marschierenLibelle" : "partie.marschieren")) + (R.istClan(s, id, "schildkroete") ? " " + esc(T("partie.marschierenKroete")) : "") + " " + esc(T("partie.planHinweis")) + "</p>";
      if (!figs.length) html += '<p class="leise">' + esc(T("partie.keineFiguren")) + "</p>";
      html += entwurf.length ? '<ol class="pz-plan">' + entwurf.map((m, i) => '<li style="--clan:' + farbe(id) + '"><span class="pb-fig">' + figurBild(m.typ) + "</span> " + esc(typName(m.typ)) + ": " +
        esc(provName(m.von)) + " → " + esc(provName(m.nach)) + ' <button type="button" class="knopf hell klein-knopf" data-plan-weg="' + i + '">✕</button></li>').join("") + "</ol>"
        : '<p class="leise">' + esc(T("partie.planLeer")) + "</p>";
      if (entwurf.length) html += '<button type="button" class="knopf hell klein-knopf" data-zug="plan-leeren">' + esc(T("partie.planLeeren")) + "</button>";
      if (bonus) { const preis = R.festungsPreis(s, id), kann = sp.muenzen >= preis && sp.festungen > 0;
        html += '<label class="pz-feld pz-bonusfeld">' + esc(T("partie.bonusFestung", muenzen(preis))) + ' <select data-festung' + (kann ? "" : " disabled") + ">" + opt("", T("partie.keine")) +
          Object.keys(s.provinzen).map(p => opt(p, provName(p))).join("") + "</select></label>"; }
      return html;
    }
    if (mandat === "ausbilden") return '<p class="klein">' + esc(T("partie.ausbilden")) + "</p>" + kartenWahl(s, id, bonus ? 1 : 0);
    if (mandat === "ernten") {
      let html = '<p class="klein">' + esc(T("partie.ernten")) + "</p>";
      if (bonus) { const gewinne = Object.keys(s.provinzen).filter(p => R.staerkster(s, R.staerke(s, { provinz: p })) === id);
        html += '<p class="klein">' + esc(T("partie.ernteBonus")) + " " + (gewinne.length ? gewinne.map(p => esc(provName(p)) + " (" + esc(belohnung(s.ernte[p])) + ")").join(", ") : esc(T("partie.ernteNichts"))) + "</p>"; }
      return html;
    }
    if (mandat === "verraten") {
      const ziele = [];                                          // Daimyo und „zählt als Daimyo" sind geschützt; Monster nur gegen eigenes Monster
      Object.keys(s.provinzen).forEach(p => Object.entries(s.provinzen[p].figuren).forEach(([g, f]) => {
        if (g === id) return;
        ["shinto", "bushi"].forEach(t => { if (f[t] > 0 && sp.vorrat[t] > 0) ziele.push([p + "|" + g + "|" + t, provName(p) + ": " + typName(t) + " – " + sname(g)]); });
        (f.monster || []).forEach(m => { const typ = "monster:" + m; if (!R.wieDaimyo(typ) && sp.vorrat.monster.length) ziele.push([p + "|" + g + "|" + typ, provName(p) + ": " + typName(typ) + " – " + sname(g)]); }); }));
      return '<p class="klein">' + esc(T("partie.verraten")) + "</p>" + [1, 2].map(i => '<label class="pz-feld">' + esc(T("partie.tausch", i)) + ' <select data-verrat="' + i + '">' +
        opt("", T("partie.keinTausch")) + ziele.map(([v, t]) => opt(v, t)).join("") + "</select></label>").join("");
    }
    return "";
  }
  function kamiForm(s, id, kami) {
    if (kami === "fujin") {
      const figs = eigeneFiguren(s, id), orte = [...new Set(figs.map(f => f.provinz + "|" + f.typ))], typen = TYPEN.concat([...new Set(figs.filter(f => istMonster(f.typ)).map(f => f.typ))]);
      return '<p class="klein">' + esc(T("partie.fujin")) + "</p>" + [1, 2].map(i => '<label class="pz-feld">' + esc(T("partie.bewegung", i)) +
        ' <select data-fujin-von="' + i + '">' + opt("", T("partie.keine")) + Object.keys(s.provinzen).map(p => typen.map(t => opt(p + "|" + t, provName(p) + ": " + typName(t), false, i === 1 && !orte.includes(p + "|" + t))).join("")).join("") +
        '</select> → <select data-fujin-nach="' + i + '"><option value=""></option></select></label>').join("");
    }
    if (kami === "raijin") return '<p class="klein">' + esc(T("partie.raijin")) + '</p><label class="pz-feld"><select data-raijin>' + opt("", T("partie.keine")) +
      Object.keys(s.provinzen).map(p => opt(p, provName(p))).join("") + "</select></label>";
    if (kami === "ryujin") return '<p class="klein">' + esc(T("partie.ryujin")) + "</p>" + kartenWahl(s, id, 0);
    return "";
  }
  function korrekturHtml(s) {
    const orte = Object.keys(s.provinzen).map(p => opt("p:" + p, provName(p))).join("") + s.kami.map(k => opt("s:" + k, T("partie.schrein", kamiName(k)))).join("");
    const provs = Object.keys(s.provinzen).map(p => opt(p, provName(p))).join("");
    const monster = [].concat(...s.sitz.map(id => R.figurenGesamt(s, id).monster.map(m => ["monster:" + m, typName("monster:" + m) + " (" + sname(id) + ")"])));
    const typen = (attr, ohneDaimyo) => '<select data-feld="' + attr + '">' + TYPEN.filter(t => !ohneDaimyo || t !== "daimyo").map(t => opt(t, typName(t), t === "bushi")).join("") +
      monster.filter(([m]) => !ohneDaimyo || !R.wieDaimyo(m)).map(([m, l]) => opt(m, l)).join("") + "</select>";
    return '<details class="pz-block pz-korr"' + (ui.korrOffen || s.profil === "mitzaehlen" ? " open" : "") + "><summary>" + esc(T("partie.korrekturen." + s.profil)) + "</summary>" +
      (s.profil === "mitzaehlen" ? "" : '<div class="pz-zeile"><b>' + esc(T("partie.korrWert")) + "</b> " + spielerAuswahl("kw-spieler", s.sitz[0]) +
        ' <select data-feld="kw-feld">' + ["muenzen", "sp", "ronin"].map(f => opt(f, T("tisch.z." + f))).join("") + opt("ehre", T("partie.ehre")) + "</select>" +
        '<button class="knopf hell" type="button" data-korr="wert" data-um="1">+1</button><button class="knopf hell" type="button" data-korr="wert" data-um="-1">−1</button></div>') +
      '<div class="pz-zeile"><b>' + esc(T("partie.korrFigur")) + "</b> " + spielerAuswahl("kf-spieler", s.sitz[0]) + ' <select data-feld="kf-ort">' + orte + "</select> " + typen("kf-typ") +
        '<button class="knopf hell" type="button" data-korr="figur" data-um="1">' + esc(T("partie.setzen")) + '</button><button class="knopf hell" type="button" data-korr="figur" data-um="-1">' + esc(T("partie.wegnehmen")) + "</button></div>" +
      '<div class="pz-zeile"><b>' + esc(T("partie.korrFestung")) + "</b> " + spielerAuswahl("kb-spieler", s.sitz[0]) + ' <select data-feld="kb-ort">' + provs + "</select>" +
        '<button class="knopf hell" type="button" data-korr="festung" data-um="1">' + esc(T("partie.setzen")) + '</button><button class="knopf hell" type="button" data-korr="festung" data-um="-1">' + esc(T("partie.wegnehmen")) + "</button></div>" +
      '<div class="pz-zeile"><b>' + esc(T("partie.korrGeisel")) + "</b> " + spielerAuswahl("kg-halter", s.sitz[0]) + " " + esc(T("partie.nimmt")) + " " + spielerAuswahl("kg-besitzer", s.sitz[1]) +
        ' <select data-feld="kg-ort">' + provs + "</select> " + typen("kg-typ", true) +
        '<button class="knopf hell" type="button" data-korr="geisel" data-um="1">' + esc(T("partie.nehmen")) + '</button><button class="knopf hell" type="button" data-korr="geisel" data-um="-1">' + esc(T("partie.zurueck")) + "</button></div>" +
      "</details>";
  }
  /* Krieg (S. 20–25): Kriegsfelder der Reihe nach; Schlacht mit offenen Münzen/Ronin, geheimen Geboten, Vorteilen, Entschädigung */
  function gebotGewinner(s, sch, v) {
    let best = null;
    sch.teilnehmer.forEach(id => { const n = (sch.gebote[id] || {})[v] || 0; if (n <= 0) return; const b = best ? sch.gebote[best][v] : -1;
      if (!best || n > b || (n === b && s.ehre.indexOf(id) < s.ehre.indexOf(best))) best = id; });
    return best;
  }
  function kriegHtml(s) {
    const k = s.krieg || { i: 0, fertig: true }, jz = R.JAHRESZEITEN[s.jahreszeit];
    let html = '<p class="klein"><b>' + esc(T("partie.kriegTitel")) + ':</b></p><ol class="pz-kriegsliste">' + s.kriegsprovinzen.map((p, i) => {
      const sieger = s.sitz.find(id => (s.kriegsmarker[id] || []).some(m => m.provinz === p && m.jahreszeit === jz));
      return '<li class="' + (i < k.i || k.fertig ? "durch" : i === k.i ? "jetzt" : "") + '">' + esc(provName(p)) +
        (sieger && (i < k.i || k.fertig) ? ' <span class="pz-glied" style="--clan:' + farbe(sieger) + '">' + esc(sname(sieger)) + "</span>" : "") + "</li>"; }).join("") + "</ol>";
    if (k.fertig) return html + "<p>" + esc(T("partie.kriegVorbei")) + '</p><button class="knopf" type="button" data-zug="weiter">' + esc(T("partie.aufraeumen")) + "</button>";
    const sch = k.schlacht; if (!sch) return html;
    const kr = R.staerke(s, { provinz: sch.provinz }), offen = sch.schritt !== "bieten";
    html += '<p class="pz-mandat">' + esc(T("partie.schlachtIn", provName(sch.provinz), sch.nummer)) + '</p><p class="leise klein">' + esc(T("partie.offenZeigen")) + "</p>";
    html += '<table class="pz-tabelle"><tr><th></th><th>' + esc(T("partie.staerke")) + "</th><th>" + RS.ICON.M + "</th><th>" + RS.ICON.R + "</th>" +
      (offen ? R.VORTEILE.map(v => "<th>" + esc(T("partie.vorteil." + v)) + "</th>").join("") : "<th></th>") + "</tr>" +
      sch.teilnehmer.map(id => '<tr style="--clan:' + farbe(id) + '"><td><span class="ehre-punkt"></span>' + esc(sname(id)) + "</td><td>" + ((kr[id] || 0) + (sch.ronin[id] || 0)) + "</td><td>" + s.spieler[id].muenzen + "</td><td>" + s.spieler[id].ronin + "</td>" +
        (offen ? R.VORTEILE.map(v => '<td class="' + (gebotGewinner(s, sch, v) === id ? "gewinnt" : "") + '">' + sch.gebote[id][v] + "</td>").join("")
          : "<td>" + esc(T(sch.gebote[id] ? "partie.hatGeboten" : "partie.bietetNoch")) + "</td>") + "</tr>").join("") + "</table>";
    if (sch.schritt === "bieten") {
      const nochOffen = sch.teilnehmer.filter(id => !sch.gebote[id]);
      if (ui.gebot && nochOffen.includes(ui.gebot) && darf(ui.gebot)) {
        const geld = s.spieler[ui.gebot].muenzen;
        html += '<div class="pz-gebot" data-geld="' + geld + '"><p class="klein">' + esc(T("partie.gebotHinweis")) + "</p>" + R.VORTEILE.map(v => '<label class="pz-feld">' + esc(T("partie.vorteil." + v)) +
          ' <input type="number" min="0" max="' + geld + '" value="0" data-gebot="' + v + '"></label>').join("") + '<p class="klein" data-summe>' + esc(T("partie.gebotSumme", 0, geld)) + "</p>" +
          '<button class="knopf" type="button" data-zug="gebot">' + esc(T("partie.gebotKnopf")) + "</button></div>";
      } else html += '<div class="pz-knoepfe">' + nochOffen.filter(darf).map(id => '<button class="knopf hell" type="button" data-gebot-oeffnen="' + id + '" style="--clan:' + farbe(id) + '">' + esc(T("partie.gebotAbgeben", sname(id))) + "</button>").join("") + "</div>" +
        (nochOffen.some(id => !darf(id)) ? '<p class="leise">' + esc(T("partie.warte", nochOffen.filter(id => !darf(id)).map(sname).join(", "))) + "</p>" : "");
      return html;
    }
    const wer = sch.wer; if (!wer) return html;
    if (!darf(wer)) return html + '<p class="leise">' + esc(T("partie.warte", sname(wer))) + "</p>";
    const jaNein = '<div class="pz-knoepfe"><button class="knopf" type="button" data-vorteil="ja">' + esc(T("partie.ja")) + '</button><button class="knopf hell" type="button" data-vorteil="nein">' + esc(T("partie.nein")) + "</button></div>";
    if (sch.schritt === "seppuku") return html + "<p>" + esc(T("partie.seppukuFrage", R.typenIn(s.provinzen[sch.provinz].figuren[wer]).length)) + "</p>" + jaNein;
    if (sch.schritt === "geisel") return html + "<p>" + esc(T("partie.geiselFrage")) + '</p><label class="pz-feld"><select data-geisel-ziel>' +
      R.geiselZiele(s, wer).map(g => opt(g.besitzer + "|" + g.typ, sname(g.besitzer) + ": " + typName(g.typ))).join("") + "</select></label>" + jaNein;
    if (sch.schritt === "ronin") return html + "<p>" + esc(T("partie.roninFrage", R.roninWert(s, wer))) + "</p>" + jaNein;
    if (sch.schritt === "entschaedigung") return html + "<p>" + esc(T("partie.restFrage", sch.rest)) + '</p><div class="pz-zeile">' +
      sch.teilnehmer.filter(id => id !== sch.sieger).map(id => '<label><input type="checkbox" data-rest="' + id + '"> ' + esc(sname(id)) + "</label>").join("") +
      '<button class="knopf" type="button" data-zug="rest">' + esc(T("partie.verteilen")) + "</button></div>";
    return html;
  }
  function wertungHtml(s) {
    const w = s.wertung; if (!w) return "";
    return "<h4>" + esc(T("partie.wertungTitel")) + '</h4><table class="pz-tabelle"><tr><th></th>' + ["vorher", "marker", "markerSp", "verschieden", "bonus", "gesamt"].map(k => "<th>" + esc(T("partie.w." + k)) + "</th>").join("") + "</tr>" +
      s.sitz.map(id => { const z = w.tabelle[id]; return '<tr style="--clan:' + farbe(id) + '" class="' + (w.sieger.includes(id) ? "sieger" : "") + '"><td><span class="ehre-punkt"></span>' + esc(sname(id)) + "</td><td>" + z.vorher + "</td><td>" + z.marker + "</td><td>+" + z.markerSp +
        "</td><td>" + z.verschieden + "</td><td>+" + z.bonus + "</td><td><b>" + z.gesamt + "</b></td></tr>"; }).join("") + "</table>" +
      '<p class="pz-sieg">' + esc(T("partie.sieg", w.sieger.map(sname).join(" + "))) + "</p>";
  }
  function rangliste(s) {
    const r = s.sitz.slice().sort((a, b) => s.spieler[b].sp - s.spieler[a].sp || s.ehre.indexOf(a) - s.ehre.indexOf(b));
    return "<h4>" + esc(T("partie.rangliste")) + '</h4><ol class="pz-rang">' + r.map(id => '<li style="--clan:' + farbe(id) + '"><span class="ehre-punkt"></span>' + esc(sname(id)) + " – " + s.spieler[id].sp + " SP</li>").join("") + "</ol>";
  }
  function frageHtml() {
    return ui.frage ? '<div class="pz-rueckfrage" role="alertdialog"><p>' + esc(ui.frage.text) + '</p><div class="pz-knoepfe"><button class="knopf" type="button" data-frage-ja>' +
      esc(T("partie.frageJa")) + '</button><button class="knopf hell" type="button" data-frage-nein>' + esc(T("partie.frageNein")) + "</button></div></div>" : "";
  }
  function fragen(text, z) { ui.frage = { text, zug: z }; ui.schluessel = ""; zeichnen(); }
  function zugFeldHtml() {
    const z = Z(), s = z.spiel;
    if (!s) return startHtml();
    let html = kopfHtml(s) + frageHtml();
    if (ende(s)) return html + (s.wertung ? wertungHtml(s) : '<p>' + esc(T("partie.ende")) + "</p>") + rangliste(s) + korrekturHtml(s);
    const ph = R.PHASEN[s.phase];
    html += ablaufHtml(s) + jetztHtml(s);
    if (s.profil === "mitzaehlen") return html + (ph === "tee" ? teeHtml(s) : "") + '<p class="klein">' + esc(T("partie.mitzaehlen")) + '</p><button class="knopf" type="button" data-zug="weiter">' + esc(T("partie.weiter")) + "</button>" + korrekturHtml(s);
    if (ph === "aufbau") html += "<p>" + esc(T("partie.aufbau", jzName(s.jahreszeit))) + '</p><button class="knopf" type="button" data-zug="weiter">' + esc(T("partie.aufbauKnopf", jzName(s.jahreszeit))) + "</button>";
    else if (ph === "tee") html += teeHtml(s) + gebenHtml(true) + '<button class="knopf" type="button" data-zug="weiter">' + esc(T("partie.teeEnde")) + "</button>";
    else if (ph === "politik") {
      const am = R.amZug(s);
      if (am.art === "mandat_waehlen") {
        html += '<p>' + esc(T("partie.stapel", sname(am.spieler))) + "</p>";
        if (!darf(am.spieler)) html += '<p class="leise">' + esc(T("partie.warte", sname(am.spieler))) + "</p>";
        else if (!ui.hand) html += wer(am.spieler) + '<button class="knopf" type="button" data-zug="hand">' + esc(imRaum() ? T("partie.handZeigenLive") : T("partie.handZeigen", sname(am.spieler))) + "</button>";
        else if (R.istClan(s, am.spieler, "lotus") && ui.lotus) html += '<p class="klein">' + esc(T("partie.lotusAnsage", mandatName(ui.lotus))) + '</p><div class="pz-hand">' +
          R.MANDATE.map(m => '<button type="button" class="pz-plaettchen m-' + m + '" data-ansage="' + m + '">' + esc(mandatName(m)) + "</button>").join("") + "</div>";
        else html += '<p class="klein">' + esc(T(R.istClan(s, am.spieler, "lotus") ? "partie.lotusWahl" : "partie.handWahl")) + '</p><div class="pz-hand">' + R.mandatHand(s).map(m =>
          '<button type="button" class="pz-plaettchen m-' + m + '" data-mandat="' + m + '">' + esc(mandatName(m)) + "</button>").join("") + "</div>";
      } else if (am.art === "mandat_ausfuehren") {
        html += '<p class="pz-mandat m-' + am.mandat + '">' + esc(T("partie.mandatJetzt", mandatName(am.mandat), sname(s.politik.offen.wer))) + "</p>" + reiheHtml(s);
        html += darf(am.spieler) ? wer(am.spieler) + '<div class="pz-form">' + mandatForm(s, am.spieler, am.mandat, am.bonus) + "</div>" + knoepfe("ausfuehren", am.mandat === "marschieren" ? "partie.bestaetigen" : null)
          : '<p class="leise">' + esc(T(am.mandat === "marschieren" ? "partie.planAndere" : "partie.warte", sname(am.spieler))) + "</p>";
      } else {
        html += '<p class="pz-mandat">' + esc(T("partie.kami", kamiName(am.kami), sname(am.spieler))) + "</p>";
        html += darf(am.spieler) ? wer(am.spieler) + '<div class="pz-form">' + kamiForm(s, am.spieler, am.kami) + "</div>" + knoepfe("kami")
          : '<p class="leise">' + esc(T("partie.warte", sname(am.spieler))) + "</p>";
      }
      html += gebenHtml();
    } else html += kriegHtml(s);
    return html + korrekturHtml(s);
  }

  /* ---------- Eingaben einsammeln ---------- */
  const wert = (feld, name) => { const e = feld.querySelector('[data-feld="' + name + '"]'); return e ? e.value : ""; };
  function mandatAktion(feld, mandat) {
    if (mandat === "rekrutieren") {
      const ruf = (provinz, w) => w.includes("@") ? { provinz, typ: w.split("@")[0], schrein: w.split("@")[1] } : { provinz, typ: w };
      const rufen = [...feld.querySelectorAll("[data-rufen]")].filter(e => e.value).map(e => { const ort = e.closest("label").querySelector("[data-rufen-ort]"); return ruf(ort ? ort.value : e.dataset.rufen, e.value); });
      const b = feld.querySelector("[data-bonus]");
      return b && b.value ? { rufen, bonus: ruf(b.value.split("|")[0], b.value.split("|")[1]) } : { rufen };
    }
    if (mandat === "marschieren") {
      const je = {};
      plan(S()).forEach(m => { const k = m.von + "|" + m.typ + "|" + m.nach; je[k] = (je[k] || 0) + 1; });
      const zuege = Object.entries(je).map(([k, anzahl]) => { const [von, typ, nach] = k.split("|"); return { von, typ, nach, anzahl }; });
      const f = feld.querySelector("[data-festung]");
      return f && f.value ? { zuege, festung: f.value } : { zuege };
    }
    if (mandat === "ausbilden") { const k = feld.querySelector('input[name="pz-karte"]:checked'); return k && k.value ? Object.assign({ karte: k.value }, monsterZielWert(feld, k.value)) : {}; }
    if (mandat === "verraten") return { tausch: [...feld.querySelectorAll("[data-verrat]")].filter(e => e.value).map(e => { const [provinz, gegner, typ] = e.value.split("|"); return { provinz, gegner, typ }; }) };
    return {};
  }
  function kamiAktion(feld, kami) {
    if (kami === "fujin") return { zuege: [1, 2].map(i => [feld.querySelector('[data-fujin-von="' + i + '"]'), feld.querySelector('[data-fujin-nach="' + i + '"]')])
      .filter(([v, n]) => v && n && v.value && n.value).map(([v, n]) => ({ von: v.value.split("|")[0], typ: v.value.split("|")[1], nach: n.value })) };
    if (kami === "raijin") { const e = feld.querySelector("[data-raijin]"); return e && e.value ? { provinz: e.value } : {}; }
    if (kami === "ryujin") { const k = feld.querySelector('input[name="pz-karte"]:checked'); return k && k.value ? Object.assign({ karte: k.value }, monsterZielWert(feld, k.value)) : {}; }
    return {};
  }

  /* Sitzordnung (Daniel 12.10.2026): Plätze im Uhrzeigersinn um einen Kreis, Pfeile in Spielrichtung, Bündnisse als goldene
     Linien, Wünsche in der Teezeremonie gestrichelt, „am Zug" als roter Ring, Stapel-Zeichen beim Startspieler */
  function ringHtml() {
    const z = Z(), s = z.spiel, ids = z.spieler.map(p => p.id), n = ids.length, RR = 74, cx = 110, cy = 100;
    const winkel = i => (-90 + i * 360 / n) * Math.PI / 180, pos = (i, r) => [cx + (r || RR) * Math.cos(winkel(i)), cy + (r || RR) * Math.sin(winkel(i))];
    const am = s ? R.amZug(s) : null, dran = id => !!am && (am.art === "gebot" ? am.offen.includes(id) : am.spieler === id), st = s ? startSpieler(s) : null;
    const f = x => x.toFixed(1);
    const schild = () => !am ? "" : am.art === "mandat_ausfuehren" ? T("partie.dran." + am.mandat) : am.art === "mandat_waehlen" ? T("partie.dran.waehlen")
      : am.art === "gebot" ? T("partie.dran.gebot") : am.art === "entschaedigung" ? T("partie.dran.entschaedigung") : am.art === "kriegsvorteil" ? T("partie.dran.vorteil")
      : am.art === "kami_ausfuehren" ? T("partie.dran.kami", kamiName(am.kami)) : "";
    let svg = '<svg viewBox="0 0 220 228" class="ring" role="img" aria-label="' + esc(T("partie.sitzordnung")) + '"><defs><marker id="ring-pfeil" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>';
    if (n > 1) for (let i = 0; i < n; i++) {                   // Bogen von Platz i zu Platz i+1, im Uhrzeigersinn
      const ab = (-90 + i * 360 / n + 17) * Math.PI / 180, an = (-90 + (i + 1) * 360 / n - 17) * Math.PI / 180;
      svg += '<path class="ring-bogen" d="M' + f(cx + RR * Math.cos(ab)) + " " + f(cy + RR * Math.sin(ab)) + " A" + RR + " " + RR + " 0 0 1 " + f(cx + RR * Math.cos(an)) + " " + f(cy + RR * Math.sin(an)) + '" marker-end="url(#ring-pfeil)"/>';
    }
    if (s) {
      if (R.PHASEN[s.phase] === "tee") Object.entries(s.wuensche || {}).forEach(([a, b]) => { if (s.buendnisse.some(x => x.includes(a) && x.includes(b))) return;
        const [x1, y1] = pos(ids.indexOf(a)), [x2, y2] = pos(ids.indexOf(b)); svg += '<line class="ring-wunsch" x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '" style="--clan:' + farbe(a) + '"/>'; });
      s.buendnisse.forEach(([a, b]) => { const [x1, y1] = pos(ids.indexOf(a)), [x2, y2] = pos(ids.indexOf(b)); svg += '<line class="ring-bund" x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '"/>'; });
    }
    ids.forEach((id, i) => {
      const [x, y] = pos(i), c = clanVon(id), name = sname(id);
      svg += '<g class="ring-platz' + (dran(id) ? " dran" : "") + '" style="--clan:' + farbe(id) + '"><title>' + esc(T("partie.platzNr", i + 1) + ": " + name + (c ? " (" + RS.clanName(c) + ")" : "")) + "</title>" +
        '<clipPath id="ring-k' + i + '"><circle cx="' + f(x) + '" cy="' + f(y) + '" r="16"/></clipPath><circle class="ring-grund" cx="' + f(x) + '" cy="' + f(y) + '" r="19"/>' +
        (c ? '<image href="' + esc(RS.clanBild(c)) + '" x="' + f(x - 16) + '" y="' + f(y - 16) + '" width="32" height="32" clip-path="url(#ring-k' + i + ')" preserveAspectRatio="xMidYMid slice"/>' : "") +
        '<text class="ring-nr" x="' + f(x - 15) + '" y="' + f(y - 12) + '">' + (i + 1) + "</text>" +
        '<text class="ring-name" x="' + f(x) + '" y="' + f(y + 31) + '" text-anchor="middle">' + esc(name.length > 11 ? name.slice(0, 10) + "…" : name) + "</text>" +
        (dran(id) && schild() ? '<text class="ring-schild" x="' + f(x) + '" y="' + f(y + 44) + '" text-anchor="middle">' + esc(schild()) + "</text>" : "") +
        (st && st.id === id ? '<g transform="translate(' + f(x + 9) + " " + f(y - 22) + ') scale(1.4)" class="ring-stapel">' + STAPEL.replace("<svg", "<svg width=\"10\" height=\"10\"") + "</g>" : "") + "</g>";
    });
    return svg + "</svg>";
  }

  /* ---------- Zeichnen und Bedienung ---------- */
  function zeichnen() {
    if (!api) return;
    const z = Z(), s = z.spiel;
    document.querySelectorAll("[data-partie-brett]").forEach(e => (e.innerHTML = brettHtml()));
    const ring = document.getElementById("tisch-ring"); if (ring) ring.innerHTML = ringHtml();
    const feld = document.getElementById("tisch-zug");
    // Nur neu aufbauen, wenn sich etwas Spielrelevantes geändert hat – sonst gehen halb ausgefüllte Eingaben verloren
    const schluessel = JSON.stringify([s ? s.zug : -1, s ? null : [z.profil, z.kami, !!z.set, z.spieler.map(p => [p.clan, p.name])], z.spieler.map(p => [p.name, p.art, p.besitzer || ""]), imRaum(),
      meinPlatz(), ui.hand, ui.gebot, ui.lotus, ui.frage && ui.frage.text, RS.sprache, RS.alleClans().length, z.entwurf || null]);
    if (schluessel !== ui.schluessel) { ui.schluessel = schluessel; feld.innerHTML = zugFeldHtml(); kartenBilder(feld); }
    goldPruefen();
  }
  function zug(z) { const ok = api.zug(z); if (ok) { ui.hand = false; ui.gebot = null; ui.wahl = null; ui.lotus = null; ui.frage = null; } return ok; }
  /* Platzhalter [data-karte-bild] durch das echte Kartenbild ersetzen (RS.bildElement: deutsch neu gesetzt, sonst Scan) */
  function kartenBilder(wurzel) {
    wurzel.querySelectorAll("[data-karte-bild]").forEach(e => { const k = RS.karte(e.dataset.karteBild); if (k && !e.firstChild) e.appendChild(RS.bildElement(k, true)); });
  }
  /* Gold fließt: beim Ereignis „Jahreszeit beginnt" (auch bei Mitspielern im Live-Raum, wenn es jünger als 10 s ist) fliegen
     Münzen vom Münzbeutel auf dem Brett zu den Plätzen; der Zähler zählt mit. Nur Anzeige, ändert nichts am Stand. */
  function goldSchluessel() { const e = Z().protokoll.find(p => p.e && p.e.art === "jahreszeit"); return e ? e.t + ":" + e.e.jahreszeit : ""; }
  function goldPruefen() {
    const schl = goldSchluessel(); if (!schl || schl === ui.gold) return;
    ui.gold = schl;
    if (Date.now() - Number(schl.split(":")[0]) > 10000 || !S()) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const s = S(), brett = document.querySelector(".tisch-brett [data-partie-brett]"), q = brett && brett.getBoundingClientRect();
    const sichtbar = q && q.bottom > 0 && q.top < window.innerHeight;
    const sx = sichtbar ? q.left + q.width * POS.gold[0] / BREIT : window.innerWidth / 2, sy = sichtbar ? q.top + q.height * POS.gold[1] / HOCH : window.innerHeight / 2;
    s.sitz.forEach((id, si) => {
      const ziel = document.querySelector('.platz[data-spieler="' + id + '"] .zaehler'), n = s.spieler[id].muenzen;
      if (!ziel || !n) return;
      const zahl = ziel.querySelector(".zaehler-wert"), r = ziel.getBoundingClientRect(), stueck = Math.min(n, 8);
      let da = 0; zahl.textContent = "0";
      for (let i = 0; i < stueck; i++) {
        const m = document.createElement("img"); m.src = "bilder/teile/muenze.png"; m.alt = ""; m.className = "gold-flug";
        m.style.left = sx + "px"; m.style.top = sy + "px"; document.body.appendChild(m);
        const warte = si * 220 + i * 80;
        setTimeout(() => { m.style.opacity = "1"; m.style.transform = "translate(" + (r.left + 16 - sx) + "px," + (r.top + r.height / 2 - sy) + "px) scale(.75)"; }, warte + 30);
        setTimeout(() => {
          m.remove(); da++; zahl.textContent = String(Math.round(n * da / stueck));
          if (da === stueck) { const b = document.createElement("span"); b.className = "gold-plus"; b.textContent = "+" + n; ziel.appendChild(b); setTimeout(() => b.remove(), 1400); }
        }, warte + 760);
      }
    });
  }
  function binden() {
    const feld = document.getElementById("tisch-zug");
    feld.addEventListener("click", ev => {
      const b = ev.target.closest("button"); if (!b || b.disabled) return;
      if (b.dataset.gross) { ev.preventDefault(); return RS.grossAnsicht(b.dataset.gross); }
      if (b.dataset.planWeg != null) return planSetzen(plan(S()).filter((m, i) => i !== Number(b.dataset.planWeg)));
      if (b.dataset.zug === "plan-leeren") { ui.wahl = null; return planSetzen([]); }
      const s = S(), am = s && R.amZug(s);
      if (b.dataset.zug === "start") return api.starten();
      if (b.dataset.zug === "weiter") return zug({ art: "phase_weiter" });
      if (b.dataset.zug === "hand") { ui.hand = true; ui.schluessel = ""; return zeichnen(); }
      if (b.dataset.platzWahl) return api.platz(b.dataset.platzWahl);
      if (b.hasAttribute("data-platz-frei")) return api.platz(null);
      if (b.hasAttribute("data-frage-ja")) { const z = ui.frage && ui.frage.zug; ui.frage = null; ui.schluessel = ""; return z ? zug(z) : zeichnen(); }
      if (b.hasAttribute("data-frage-nein")) { ui.frage = null; ui.schluessel = ""; return zeichnen(); }
      if (b.dataset.mandat && R.istClan(s, am.spieler, "lotus")) { ui.lotus = b.dataset.mandat; ui.schluessel = ""; return zeichnen(); }   // Lotus: erst verdeckt hinlegen
      if (b.dataset.mandat) return fragen(T("partie.frageMandat", mandatName(b.dataset.mandat)), { art: "mandat_waehlen", spieler: am.spieler, mandat: b.dataset.mandat });
      if (b.dataset.ansage) return fragen(T("partie.frageMandat", mandatName(b.dataset.ansage)), { art: "mandat_waehlen", spieler: am.spieler, mandat: b.dataset.ansage, plaettchen: ui.lotus });
      if (b.dataset.zug === "ausfuehren") {
        const aktion = mandatAktion(feld, am.mandat), z = { art: "mandat_ausfuehren", spieler: am.spieler, aktion };   // Entwurf räumt tisch.js im selben Schritt weg
        if (am.mandat === "marschieren") {                    // Flo: Warnung bei Festungskauf und bei leerem Plan
          const texte = [];
          if (aktion.festung) texte.push(T("partie.frageFestung", provName(aktion.festung), muenzen(R.festungsPreis(s, am.spieler))));
          if (!(aktion.zuege || []).length) texte.push(T("partie.frageNichtsGeplant"));
          if (texte.length) return fragen(texte.join(" "), z);
        }
        return zug(z);
      }
      if (b.dataset.zug === "verzichten" && am && am.mandat === "marschieren") return fragen(T("partie.frageNichtMarschieren"), { art: am.art, spieler: am.spieler, aktion: {} });
      if (b.dataset.zug === "kami") return zug({ art: "kami_ausfuehren", spieler: am.spieler, aktion: kamiAktion(feld, am.kami) });
      if (b.dataset.zug === "verzichten") return zug({ art: am.art, spieler: am.spieler, aktion: {} });
      if (b.dataset.gebotOeffnen) { ui.gebot = b.dataset.gebotOeffnen; ui.schluessel = ""; return zeichnen(); }
      if (b.dataset.zug === "gebot") { const g = {}; feld.querySelectorAll("[data-gebot]").forEach(e => (g[e.dataset.gebot] = Math.max(0, Math.floor(Number(e.value) || 0)))); return zug({ art: "gebot", spieler: ui.gebot, gebote: g }); }
      if (b.dataset.vorteil) { const e = feld.querySelector("[data-geisel-ziel]"), ziel = e && e.value ? { besitzer: e.value.split("|")[0], typ: e.value.split("|")[1] } : undefined;
        return zug({ art: "kriegsvorteil", spieler: am.spieler, ja: b.dataset.vorteil === "ja", ziel }); }
      if (b.dataset.zug === "rest") return zug({ art: "entschaedigung", spieler: am.spieler, extra: [...feld.querySelectorAll("[data-rest]:checked")].map(e => e.dataset.rest) });
      if (b.dataset.zug === "geben") return zug({ art: "geben", von: wert(feld, "geben-von"), an: wert(feld, "geben-an"), muenzen: Number(wert(feld, "geben-m")) || 0, ronin: Number(wert(feld, "geben-r")) || 0 });
      const um = Number(b.dataset.um);
      if (b.dataset.korr === "figur") { const ort = wert(feld, "kf-ort");
        return zug({ art: "figur_korrektur", spieler: wert(feld, "kf-spieler"), typ: wert(feld, "kf-typ"), um, provinz: ort.startsWith("p:") ? ort.slice(2) : undefined, schrein: ort.startsWith("s:") ? ort.slice(2) : undefined }); }
      if (b.dataset.korr === "wert") return zug({ art: "korrektur", spieler: wert(feld, "kw-spieler"), feld: wert(feld, "kw-feld"), um });
      if (b.dataset.korr === "festung") return zug({ art: "festung_korrektur", spieler: wert(feld, "kb-spieler"), provinz: wert(feld, "kb-ort"), um });
      if (b.dataset.korr === "geisel") return zug({ art: "geisel_korrektur", halter: wert(feld, "kg-halter"), besitzer: wert(feld, "kg-besitzer"), provinz: wert(feld, "kg-ort"), typ: wert(feld, "kg-typ"), um });
    });
    feld.addEventListener("change", ev => {
      const e = ev.target;
      if (e.name === "pz-profil") return api.setzen("profil", e.value);
      if (e.name === "pz-karte") {                              // Flo: klar machen, wohin das Monster kommt
        const box = feld.querySelector(".pz-monsterziel"), k = e.value && RS.karte(e.value), monster = !!k && R.MONSTER_ARTEN.includes(k.art);
        if (box) { box.hidden = !monster; if (monster) box.querySelector("[data-monster-text]").textContent = T("partie.monsterKommtNach", RS.name(k));
          const g = box.querySelector("[data-nur-komainu]"), sel = box.querySelector("[data-monster-ziel]");
          if (g) { g.hidden = g.disabled = !k || k.id !== "komainu"; if (g.disabled && sel.value.startsWith("schrein:")) sel.selectedIndex = 0; } }
      }
      if (e.dataset.wunsch) return zug({ art: "buendnis_wunsch", spieler: e.dataset.wunsch, partner: e.value || null });
      if (e.dataset.verrat) {                                   // Verrat: 2 Figuren von 2 VERSCHIEDENEN Spielern (S. 18) – im anderen Feld sperren
        const felder = [...feld.querySelectorAll("[data-verrat]")];
        felder.forEach(f => { const anderer = felder.find(x => x !== f), g = anderer && anderer.value ? anderer.value.split("|")[1] : null;
          [...f.options].forEach(o => { o.disabled = !!o.value && o.value.split("|")[1] === g; }); if (f.selectedOptions[0] && f.selectedOptions[0].disabled) f.value = ""; });
      }
      if (e.dataset.feld === "mein-platz") { RS.speicher.schreiben("tisch.meinPlatz", e.value); ui.hand = false; return zeichnen(); }
      if (e.dataset.fujinVon) {                                 // Ziele = Nachbarn der gewählten Provinz
        const ziel = feld.querySelector('[data-fujin-nach="' + e.dataset.fujinVon + '"]'), p = e.value.split("|")[0];
        const sp = S(), am = R.amZug(sp);
        ziel.innerHTML = !p ? '<option value=""></option>' : (am && R.istClan(sp, am.spieler, "libelle") ? Object.keys(sp.provinzen).filter(v => v !== p).map(v => [v, provName(v)]) : nachbarn(sp, p)).map(([v, t]) => opt(v, t)).join("");
      }
    });
    // Brett (klein und groß): Figur wählen -> Ziel anklicken -> Entwurf; ✕ nimmt einen Pfeil zurück
    document.addEventListener("click", ev => {
      const b = ev.target.closest("[data-partie-brett] button"); if (!b || b.disabled) return;
      const s = S(); if (!planAktiv(s)) return;
      if (b.dataset.fig) { const [von, typ] = b.dataset.fig.split("|"); ui.wahl = ui.wahl && ui.wahl.von === von && ui.wahl.typ === typ ? null : { von, typ }; return zeichnen(); }
      if (b.dataset.ziel && ui.wahl) { const w = ui.wahl; ui.wahl = null; return planSetzen(plan(s).concat([{ von: w.von, typ: w.typ, nach: b.dataset.ziel }])); }
      if (b.dataset.planWeg != null) return planSetzen(plan(s).filter((m, i) => i !== Number(b.dataset.planWeg)));
    });
    document.addEventListener("keydown", ev => { if (ev.key === "Escape" && ui.wahl) { ui.wahl = null; zeichnen(); } });
    feld.addEventListener("input", ev => {                      // Gebot: Summe mitrechnen, nicht über die eigenen Münzen
      if (!ev.target.dataset.gebot) return;
      const box = ev.target.closest(".pz-gebot"), geld = Number(box.dataset.geld), summe = [...box.querySelectorAll("[data-gebot]")].reduce((n, e) => n + Math.max(0, Number(e.value) || 0), 0);
      box.querySelector("[data-summe]").textContent = T("partie.gebotSumme", summe, geld);
      box.querySelector("[data-zug=gebot]").disabled = summe > geld;
    });
    feld.addEventListener("toggle", ev => { if (ev.target.classList && ev.target.classList.contains("pz-korr")) ui.korrOffen = ev.target.open; }, true);
  }

  RS.partie = {
    start(a) { api = a; binden(); ui.gold = goldSchluessel(); },   // beim Laden kein Gold-Flug für alte Ereignisse
    zeichnen, ereignisText, startPruefung, startSpieler, figurBild, kartenBilder, STILL,
    neuZeichnen() { ui.schluessel = ""; zeichnen(); }
  };
})(window.RS);
