/* Grundbausteine: Sprache (Deutsch/Englisch für ALLES), Beschriftungen, Symbole, Speicher,
   Hinweis-Leiste, eigene Karten, Kartenbilder je Sprache.
   Klassische Skripte (keine Module), damit index.html auch per Doppelklick läuft. */
window.RS = window.RS || {};
(function (RS) {
  "use strict";
  const D = window.RS_DATEN;
  RS.D = D;
  D.clans = D.clans.concat(window.RS_GRUPPEN_CLANS || []);   // Clans der Spielgruppe (daten/gruppen-clans.js, 18.10.2026)

  /* ---------- Speicher im Browser (kann fehlen: privates Fenster, gesperrt) ---------- */
  RS.speicher = {
    lesen(schluessel, standard) {
      try { const w = localStorage.getItem("rs." + schluessel); return w == null ? standard : JSON.parse(w); }
      catch (e) { return standard; }
    },
    schreiben(schluessel, wert) {
      try { localStorage.setItem("rs." + schluessel, JSON.stringify(wert)); return true; }
      catch (e) { RS.toast(RS.t("toast.speichernFehler")); return false; }
    }
  };

  /* ---------- Sprache ---------- */
  RS.sprache = RS.speicher.lesen("sprache", "de") === "en" ? "en" : "de";

  RS.TEXTE = {
    de: {
      "marke.unter": "Kartenwerk", "nav.karten": "Karten", "nav.clans": "Clans", "nav.tierlist": "Tierlist",
      "nav.sets": "Set-Maker", "nav.maker": "Card Maker", "thema.titel": "Hell / Dunkel umschalten", "sprache.titel": "Sprache: Deutsch / English",
      "fuss": "Inoffizielles Fanprojekt für eine private Spielgruppe · Rising Sun © CMON / Tycoon Games · Daten: Stand {0} · Deutsche Kartentexte: eigene Übersetzung",
      "toast.speichernFehler": "Speichern im Browser nicht möglich – „Datei speichern“ nutzen.",
      "rueckgaengig": "Rückgängig", "schliessen": "Schließen", "keine": "keine",
      "karten.sortieren": "Sortieren", "sort.art": "nach Kartenart", "sort.kosten": "nach Kosten", "sort.name": "nach Name", "sort.set": "nach Set",
      "filter.knopf": "Filter", "karten.zahl": "{0} Karten", "karten.stueck": "({0} Stück im Spiel · {1} insgesamt)",
      "karten.leer": "Keine Karte passt zu diesen Filtern.", "badge.sets": "in {0} Sets", "badge.boxen": "in {0} Boxen",
      "gross.kosten": "Kosten", "badge.bearbeitet": "bearbeitet", "korrektur.speichern": "Für alle speichern", "korrektur.keinSchluessel": "Speichern für alle geht noch nicht: Der Schreibschlüssel fehlt.", "korrektur.fehler": "Speichern bei GitHub hat nicht geklappt (Fehler {0}).", "korrektur.original": "Original wiederhergestellt – für alle.", "korrektur.titel": "Für alle bearbeiten: {0}", "korrektur.bearbeitetAm": "bearbeitet am {0}", "korrektur.hinweis": "Was du hier speicherst, sehen alle in der Gruppe – wer die Seite offen hat, sofort.", "korrektur.neu": "Neu für alle bearbeitet: {0}", "korrektur.zurueck": "Original wiederherstellen", "korrektur.nurOnline": "Für alle bearbeiten geht nur auf der Online-Seite.", "korrektur.gespeichert": "„{0}“ für alle gespeichert.", "korrektur.rechtsklick": "Rechtsklick auf die Karte zum Bearbeiten", "gross.bringt": "Bringt", "gross.wann": "Wann", "gross.vorkommen": "Vorkommen", "gross.quelle": "Quelle",
      "gross.uebersetzung": "Deutscher Text: eigene Übersetzung", "aria.stueck": "{0} Stück",
      "filter.suche": "Suchen: Name, Text, Effekt …", "vorlage.grund": "Nur Grundspiel", "vorlage.dynasty": "+ Dynasty Invasion", "vorlage.alles": "Alles",
      "gruppe.kosten": "Kosten", "gruppe.art": "Kartenart", "gruppe.bringt": "Bringt", "gruppe.wann": "Wann wirkt sie", "gruppe.set": "Kartenset",
      "gruppe.box": "Box", "gruppe.jahreszeit": "Jahreszeit", "filter.aktiv": "Aktive Filter:", "filter.ergebnis": "{0} von {1} Karten",
      "filter.leeren": "Alle Filter löschen", "filter.erklaerung": "In einer Gruppe reicht eine Auswahl. Die Zahl zeigt, wie viele Karten mit den übrigen Filtern übrig bleiben.",
      "filter.entfernen": "Filter entfernen",
      "modus.karten": "Karten", "modus.clans": "Clans", "modus.clanKarten": "Karten je Clan", "modus.clanWahl": "Clan",
      "tier.titelPh": "Name der Tierlist", "tier.teilen": "Teilen", "tier.laden": "Code laden", "tier.bild": "Als Bild", "tier.stufe": "+ Stufe",
      "tier.leeren": "Alles zurücksetzen", "tier.stufeNeu": "Stufe hinzufügen", "tier.karteWaehlen": "Karte antippen – hier stehen dann Bild, Effekt und Angaben.", "tier.hinweis": "Ziehen mit Maus oder Finger. Antippen zeigt rechts die Details.",
      "tier.hinweisClan": "Welche Karten passen zu diesem Clan, welche beißen sich? Nur Karten, die der Clan kaufen darf.",
      "pool.titel": "Noch nicht eingeordnet", "pool.ausgefiltert": "({0} ausgefiltert)", "stufe.farbe": "Farbe der Stufe", "stufe.hoch": "Nach oben",
      "stufe.runter": "Nach unten", "stufe.weg": "Stufe entfernen", "stufe.neu": "Neu",
      "toast.stufeWeg": "Stufe „{0}“ entfernt, Karten zurück in den Stapel.", "toast.alleZurueck": "Alle Karten zurück in den Stapel.",
      "code.teilenTitel": "Teilen", "suche.ph": "Karten, Clans, Effekte suchen …", "suche.karten": "Karten", "suche.clans": "Clans", "suche.clan": "Clan", "suche.leer": "Nichts gefunden.", "code.linkText": "Diesen Link in Discord posten. Wer ihn anklickt, sieht genau diese Tierlist im Browser – beim ersten Mal mit dem Gruppen-Kennwort{0}.", "code.teilenText": "Diesen Code in den Chat kopieren. Wer ihn bei sich unter „Code laden“ einfügt, sieht genau das{0}.",
      "code.eigeneMit": " – samt {0} eigener Karte(n), ohne hochgeladene Bilder", "code.ladenTitel": "Code laden",
      "code.ladenText": "Einen Kartenwerk-Code (fängt mit RS1. an) einfügen – Tierlist oder Set.", "code.kopieren": "Kopieren", "code.laden": "Laden",
      "toast.kopiert": "Code kopiert.", "toast.markiert": "Code markiert – Strg+C drücken, falls nicht kopiert.", "toast.tierGeladen": "Tierlist geladen",
      "toast.eigeneUebernommen": ", {0} eigene Karte(n) übernommen", "toast.unbekannt": ", {0} unbekannte übersprungen",
      "toast.bildBau": "Bild wird gebaut …", "bild.titelTier": "Rising Sun Tierlist – {0}", "bild.fuss": "Rising Sun Kartenwerk · inoffiziell · {0}",
      "err.keinCode": "Das ist kein Kartenwerk-Code.", "err.kaputt": "Der Code ist kaputt oder unvollständig – bitte ganz kopieren.",
      "err.packen": "Dieser Browser kann gepackte Codes nicht lesen.", "err.keineTierlist": "Der Code enthält keine Tierlist.",
      "err.bilddaten": "Bilddaten fehlen: {0}",
      "clans.faehigkeit": "Fähigkeit", "clans.motto": "Motto", "clans.dynastie": "Dynastie-Clan", "clans.box": "Box", "clans.quelle": "Quelle",
      "clans.synergie": "Karten-Tierlist für diesen Clan", "clans.top": "Beste Karten (oberste Stufe)", "clans.anti": "Anti-Synergie (unterste Stufe)",
      "clans.nochNichts": "Noch nichts eingeordnet.", "clans.regelDynastie": "Kauft keine normalen Monster, dafür Glücksgötter.",
      "clans.regelNormal": "Kann keine Glücksgötter kaufen.", "clans.filter.alle": "Alle", "tier.clanSuche": "Clan suchen …", "tier.clanWaehlen": "Clan antippen – hier steht dann, was er kann.", "tier.kartenSuche": "Karten-Suche", "tier.kartenSuchePh": "Name, Text, Effekt …", "tier.kartenTreffer": "{0} Karten – antippen zeigt sie groß", "clans.vorlage": "Vorlage (bestehenden Clan kopieren)", "clans.vorlageLeer": "– leer –", "clans.feldGrund": "Hintergrund-Bild", "clans.grundWeg": "Hintergrund entfernen", "clans.alsVorlage": "Im Clan Maker kopieren", "clans.filter.basis": "Original-Clans", "clans.filter.gruppe": "Clans der Gruppe", "clans.filter.eigen": "Eigene", "clans.hinweis": "Karten sind nicht clan-gebunden. Welche Karte zu welchem Clan passt, legt ihr in der Tierlist „Karten je Clan“ fest.",
      "maker.titel": "Card Maker", "maker.vorlage": "Vorlage", "maker.leer": "– leer anfangen –", "maker.texteIn": "Texte bearbeiten auf",
      "maker.name": "Name", "maker.art": "Kartenart", "maker.jahreszeit": "Jahreszeit", "maker.kosten": "Kosten", "maker.ueberschrift": "Überschrift",
      "maker.ueberschriftBsp": "(z. B. SPIELENDE)", "maker.text": "Kartentext", "maker.einfuegen": "Einfügen:", "maker.bild": "Bild", "maker.kanji": "oder Kanji",
      "maker.einschraenkung": "Einschränkung", "maker.einschraenkungPh": "Nur Dynastie-Clans", "maker.bringt": "Bringt", "maker.wann": "Wann",
      "maker.speichern": "Als eigene Karte speichern", "maker.aendern": "Änderungen speichern", "maker.png": "Als Bild speichern", "maker.neu": "Neu",
      "maker.symSP": "Siegpunkt", "maker.symM": "Münze", "maker.symR": "Ronin", "maker.symFett": "Fett",
      "maker.hinweisSprache": "Leer gelassene Sprache übernimmt die andere.",
      "maker.kostenMehr": "oder genau", "maker.ohneVorlage": "– eigener Hintergrund (Bild oder Kanji) –",
      "nav.tisch": "Spieltisch", "live.titelTisch": "Live-Spieltisch",
      "clans.neu": "+ Eigenen Clan anlegen", "clans.eigenTitel": "Eigener Clan", "clans.eigenerClan": "Eigener Clan",
      "clans.bearbeiten": "Bearbeiten", "clans.loeschen": "Löschen", "clans.geloescht": "Clan „{0}“ gelöscht.",
      "clans.gespeichert": "Clan „{0}“ gespeichert.", "clans.feldName": "Name", "clans.feldMotto": "Motto",
      "clans.feldFaehName": "Fähigkeit – Name", "clans.feldFaeh": "Fähigkeit", "clans.feldFarbe": "Farbe",
      "clans.feldBild": "Wappen / Bild (sonst Anfangsbuchstabe)", "clans.feldDynastie": "Dynastie-Clan (kauft Glücksgötter statt normaler Monster)",
      "clans.nameFehlt": "Bitte einen Namen eingeben.", "clans.bildWeg": "Bild entfernen", "tisch.mitGruppe": "mit Clans der Gruppe", "tisch.mitEigenen": "mit eigenen Clans",
      "tisch.brettGross": "Brett groß anzeigen", "tisch.brettQuelle": "Brett: Foto des Grundspiel-Bretts, entzerrt. Ernte-Belohnungen, Landgrenzen und Seewege abgelesen und je Ausschnitt geprüft.",
      "tisch.nochKeinePartie": "Noch keine Partie", "tisch.phase.aufbau": "Vorbereitung",
      "clans.startTitel": "Startwerte für Partien", "clans.feldHeimat": "Heimat-Provinz", "clans.feldRang": "Start-Ehrenrang (1 = höchste Ehre)", "clans.feldEinkommen": "Einkommen je Jahreszeit",
      "tisch.startWerte": "Heimat {0} · Einkommen {1} · Start-Ehre {2}", "tisch.ehreOrdnen": "Nach Start-Ehrenrang ordnen",
      "tisch.logEhreOrdnen": "Ehrenleiste nach Start-Ehrenrang geordnet",
      "tisch.aufbau": "Spielaufbau", "tisch.schreine": "Schreine (4 von 7, ausgewertet von links nach rechts)",
      "tisch.schreineLosen": "Schreine auslosen", "tisch.schreinN": "Schrein {0}", "tisch.schreinWaehlen": "– Kami wählen –", "tisch.schreinZiehen": "Zum Umsortieren ziehen",
      "tisch.schreinLinks": "Schrein nach links", "tisch.schreinRechts": "Schrein nach rechts", "tisch.logSchreinSchieben": "Schrein {0} auf Platz {1} verschoben",
      "tisch.kami.amaterasu": "an die Spitze der Ehrenleiste", "tisch.kami.fujin": "bis zu 2 Bewegungen",
      "tisch.kami.raijin": "1 Bushi in eine beliebige Provinz", "tisch.kami.ryujin": "1 Jahreszeitkarte zum vollen Preis kaufen",
      "tisch.kami.hachiman": "2 Ronin", "tisch.kami.susanoo": "1 Siegpunkt je eigener Festung auf dem Brett", "tisch.kami.tsukuyomi": "2 Münzen",
      "tisch.set": "Kartenset", "tisch.setWaehlen": "– Kartenset wählen –", "tisch.setOffiziell": "Offizielle Sets",
      "tisch.setEigene": "Eigene Sets (Set-Maker)", "tisch.setZufall": "Zufälliges Set (laut Regelheft)", "tisch.setMitGrund": "Grundkarten + {0}", "tisch.setEigen": "Eigenes Set",
      "tisch.setOhneName": "Eigenes Set {0}", "tisch.setOeffnen": "Set-Maker öffnen",
      "tisch.setLeer": "Noch kein Kartenset gewählt.", "tisch.logSchrein": "Schrein {0}: {1}", "tisch.logSchreine": "Schreine gelost: {0}",
      "tisch.logSet": "Kartenset: {0}",
      "tisch.titel": "Spieltisch", "tisch.spielerzahl": "Spieler", "tisch.offiziell": "offiziell (Grundspiel)",
      "tisch.mitDI": "offiziell mit Dynasty Invasion", "tisch.fan": "Fan-Variante, nicht offiziell",
      "tisch.mitDynasty": "mit Dynasty Invasion", "tisch.mitDaimyo": "mit Daimyo-Box (Fuchs)",
      "tisch.clansWuerfeln": "Clans auswürfeln", "tisch.neu": "Neues Spiel", "tisch.neuToast": "Neues Spiel begonnen.",
      "tisch.hinweis": "Erst den Aufbau wählen (Plätze, Clans, Schreine, Kartenset), dann „Partie starten“ – nach Regeln am Bildschirm oder nur mitzählen am echten Brett. Mit „Live“ zusammen mit deinen Freunden. Umschalt + Klick auf + / − zählt in Fünfern.",
      "tisch.spielerN": "Spieler {0}", "tisch.ich": "Ich", "tisch.name": "Name", "tisch.clan": "Clan", "tisch.art": "Mensch oder KI",
      "tisch.stufe": "KI-Stufe", "tisch.clanWaehlen": "– Clan wählen –", "tisch.art.mensch": "Mensch", "tisch.art.ki": "KI",
      "tisch.ki.leicht": "leicht", "tisch.ki.mittel": "mittel", "tisch.ki.schwer": "schwer", "tisch.ki.experte": "Experte",
      "tisch.ki.grossmeister": "Großmeister", "tisch.kiSpaeter": "spielt ab Stufe 3 selbst", "tisch.ehrePlatz": "Ehre: Platz {0}",
      "tisch.zeit": "Jahreszeit", "tisch.jz.fruehling": "Frühling", "tisch.jz.sommer": "Sommer", "tisch.jz.herbst": "Herbst",
      "tisch.jz.ende": "Spielende", "tisch.endwertung": "Endwertung", "tisch.phase.tee": "Teezeremonie",
      "tisch.phase.politik": "Politische Phase", "tisch.phase.krieg": "Kriegsphase", "tisch.weiter": "Nächste Phase",
      "tisch.ehre": "Ehrenleiste", "tisch.ehreHoch": "Ehre hoch", "tisch.ehreRunter": "Ehre runter", "tisch.wuerfel": "Würfel",
      "tisch.wuerfeln": "Würfeln", "tisch.gewuerfelt": "{0} würfelt {1}", "tisch.brett": "Spielbrett",
      "tisch.brettFehlt": "Das Brett kommt dazu, sobald die Fotos von Brett, Clan-Schirmen und Mandat-Plättchen da sind – Nachbarschaften und Belohnungen werden abgelesen, nicht geraten.",
      "tisch.protokoll": "Protokoll", "tisch.protokollLeer": "Noch nichts passiert.",
      "tisch.z.muenzen": "Münzen", "tisch.z.sp": "Siegpunkte", "tisch.z.ronin": "Ronin",
      "tisch.zuWenigClans": "Nur {0} Clans gewählt, aber {1} Spieler – Erweiterungen dazunehmen oder Spielerzahl senken.",
      "tisch.logWurf": "würfelt {0}", "tisch.logClans": "Clans ausgewürfelt", "tisch.logZahl": "{0} Spieler",
      "tisch.logZaehler": "{0} {1} {2}", "tisch.logClan": "{0} spielt {1}", "tisch.logArt": "{0} ist {1}",
      "tisch.logEhre": "{0} auf Ehrenplatz {1}", "tisch.logNeu": "neues Spiel",
      "live.knopf": "Live", "live.knopfAn": "● Live · {0}", "live.titel": "Live-Tierliste", "live.name": "Dein Name",
      "live.namePh": "z. B. Daniel", "live.erklaerung": "Gemeinsam einordnen: Raum öffnen und den Link an deine Freunde schicken – jede Verschiebung sehen alle sofort, und alle dürfen Karten einordnen.",
      "live.neu": "Neuen Raum öffnen", "live.codePh": "Raum-Code", "live.beitreten": "Beitreten", "live.raum": "Raum",
      "live.kopieren": "Link kopieren", "live.kopiert": "Link kopiert.", "live.dabei": "Dabei", "live.du": "(du)",
      "live.verlassenKnopf": "Raum verlassen", "live.verlassen": "Raum verlassen.", "live.eigeneZurueck": "Eigene Liste zurück",
      "live.warte": "Verbinde … warte auf die anderen.", "live.verbunden": "Verbunden mit {0} Person(en).",
      "live.nochNiemand": "Noch niemand da – schick den Link an deine Freunde.",
      "live.keineVerbindung": "Noch keine Verbindung. Stimmt der Code? Manche Netze (Firma, Schule) blockieren direkte Verbindungen – dann hilft der Teilen-Code.",
      "live.fehler": "Verbindung zum Raum fehlgeschlagen.", "live.ladeFehler": "Der Live-Baustein konnte nicht geladen werden.",
      "live.codeFehlt": "Bitte einen Raum-Code eingeben.", "live.gast": "Gast",
      "live.fassungNeuer": "{0} hat eine neuere Fassung (Nr. {1} vom {2}, deine: Nr. {3}). So aktualisierst du: GitHub Desktop öffnen → „Fetch origin“ → „Pull origin“, dann diese Seite neu laden (F5).",
      "live.fassungAelter": "{0} hat eine ältere Fassung (Nr. {1}, deine: Nr. {2}) – {0} sollte aktualisieren: GitHub Desktop → „Fetch origin“ → „Pull origin“, dann neu laden.",
      "live.fassungOhne": "{0} hat eine ältere Fassung (noch ohne Nummer) – {0} sollte aktualisieren: GitHub Desktop → „Fetch origin“ → „Pull origin“, dann neu laden.",
      "live.fassungAnders": "{0} und du habt verschiedene Stände mit derselben Nummer {1} – am besten beide aktualisieren (GitHub Desktop → „Pull origin“, dann neu laden).",
      "live.fassungAnleitung": "Anleitung", "fuss.fassung": "Fassung Nr. {0} vom {1}", "live.knopfVerbinde": "● Live · verbinde …",
      "live.sperreWarte": "Moment – der Stand der anderen kommt gerade an. Danach geht es weiter.",
      "live.sperreAussen": "Du bist nicht im Live-Raum – die anderen würden diesen Zug nicht sehen. Erst beitreten.",
      "live.datenschutz": "Die Liste geht direkt und verschlüsselt von Browser zu Browser. Zum Finden der anderen werden öffentliche Nostr-Vermittler benutzt; sie sehen die Liste nicht. Hochgeladene Bilder eigener Karten werden nicht übertragen.",
      "maker.schrift": "Schrift", "maker.schriftFarbe": "Farbe", "maker.schatten": "Schatten", "maker.schattenFarbe": "Schattenfarbe",
      "maker.schattenLeuchten": "Leuchten", "maker.schattenSchlag": "Schlagschatten", "maker.schattenKein": "Kein",
      "maker.schriftStandard": "Wie im Original",
      "maker.ebenen": "Ebenen", "maker.ebenenLeer": "Noch keine Ebenen – Bild hochladen oder einen Teil einer Karte wählen.",
      "maker.ebenenHinweis": "Ebene anklicken (in der Liste oder in der Vorschau). Ziehen = verschieben, Mausrad = Größe, Umschalt + Mausrad = drehen.",
      "maker.ebeneBild": "+ Bild hochladen", "maker.ebeneKarte": "+ aus einer Karte …", "maker.teil.figur": "Figur",
      "maker.teil.hintergrund": "Hintergrund", "maker.teil.ganz": "ganze Karte", "maker.ebeneBildName": "Eigenes Bild",
      "maker.ebeneGroesse": "Größe", "maker.ebeneDrehung": "Drehung", "maker.ebeneX": "Links / rechts", "maker.ebeneY": "Hoch / runter",
      "maker.ebeneFuellend": "Füllend", "maker.ebeneOriginal": "Zurücksetzen", "maker.ebeneEntfernen": "Entfernen",
      "maker.ebeneWeg": "Ebene „{0}“ entfernt.", "maker.ebeneSicht": "Ein- / ausblenden", "maker.ebeneHoch": "Nach vorne",
      "maker.ebeneRunter": "Nach hinten",
      "maker.artEigen": "Eigene Art …", "maker.artName": "Name der Art", "maker.rahmenWie": "Rahmen wie",
      "maker.rahmenVorlage": "Rahmen der Vorlage", "maker.jzEigen": "Eigene Jahreszeit …", "maker.jzName": "Name der Jahreszeit",
      "maker.hintergrund": "Hintergrundbild", "maker.hintergrundWeg": "Hintergrundbild entfernen",
      "maker.figur": "Figur / Monster (PNG mit durchsichtigem Hintergrund)", "maker.figurGroesse": "Größe",
      "maker.figurX": "Links / rechts", "maker.figurY": "Hoch / runter", "maker.figurWeg": "Figur entfernen",
      "maker.figurHinweis": "Tipp: Die Figur lässt sich in der Vorschau auch mit der Maus oder dem Finger verschieben.",
      "maker.vorlageHinweis": "Vorlage = zwei Ebenen: Hintergrund und Figur der echten Karte – austauschbar, verschieb- und drehbar. Art, Jahreszeit, Kosten und Texte sind frei änderbar.",
      "eigene.titel": "Eigene Karten", "eigene.export": "Datei speichern", "eigene.import": "Datei laden",
      "eigene.leer": "Noch keine eigenen Karten. Gestalte oben eine und speichere sie.", "eigene.bearbeiten": "Bearbeiten: „{0}“", "eigene.loeschen": "Löschen",
      "toast.nameFehlt": "Bitte einen Namen eingeben.", "toast.gespeichert": "„{0}“ gespeichert – erscheint jetzt in Kartenliste, Tierlist und Set-Maker.",
      "toast.geloescht": "„{0}“ gelöscht.", "toast.vorlage": "Vorlage übernommen – Bild bitte selbst hochladen oder Kanji eintragen.",
      "toast.eigeneGeladen": "{0} eigene Karte(n) geladen.", "toast.keineEigenen": "Die Datei enthält keine eigenen Karten.",
      "err.bildLesen": "Bild konnte nicht gelesen werden.", "err.keinBild": "Das ist kein lesbares Bild.",
      "maker.beispielName": "Pfad der Gruppe", "maker.beispielText": "Wenn du diese Karte kaufst, erhältst du {M} und {SP}.",
      "sets.titel": "Set-Maker", "sets.namePh": "Name des Sets", "sets.vorlage": "Offizielles Set laden", "sets.vorlageLeer": "– Vorlage wählen –",
      "sets.jeJahreszeit": "Karten je Jahreszeit", "sets.neu": "Neu", "sets.speichern": "Speichern", "sets.teilen": "Teilen", "sets.laden": "Code laden",
      "sets.bild": "Als Bild", "sets.zufall": "Zufall", "sets.hinweis": "Jahreszeit oben anklicken, dann Karten unten antippen. Karte im Set antippen = wieder heraus.",
      "sets.leerPlatz": "frei", "sets.pool": "Karten zum Hinzufügen", "sets.auswertung": "Auswertung", "sets.kostenSumme": "Kosten gesamt",
      "sets.kostenSchnitt": "Ø Kosten", "sets.arten": "Kartenarten", "sets.bringt": "Bringt (Anzahl Karten)", "sets.doppelt": "doppelt",
      "sets.gespeichert": "Gespeicherte Sets", "sets.keine": "Noch keine Sets gespeichert.", "toast.setGespeichert": "Set „{0}“ gespeichert.",
      "toast.setVoll": "{0} ist voll – erst eine Karte herausnehmen oder „Karten je Jahreszeit“ erhöhen.", "toast.setGeladen": "Set geladen",
      "toast.setGeloescht": "Set „{0}“ gelöscht.", "sets.ohneName": "Unbenanntes Set", "sets.offiziellHinweis": "Offizielle Sets haben 5 Karten je Jahreszeit (Grundkarten: 7).",
      "bild.titelSet": "Rising Sun Set – {0}", "sets.loeschen": "Löschen", "sets.oeffnen": "Öffnen", "sets.zufallFertig": "Zufallsset aus den gefilterten Karten erstellt.",
      "sets.zuWenig": "Zu wenige Karten in den Filtern für ein Zufallsset.",
      "sets.anzahl": "{0} Stück", "sets.weniger": "Eine weniger", "sets.mehr": "Eine mehr", "sets.alleWeg": "Ganz entfernen",
      "sets.entfernt": "„{0}“ aus der Jahreszeit entfernt.",
      "sets.hinweis2": "Jahreszeit oben anklicken, dann Karten unten antippen. Gleiche Karten stapeln sich: − / + ändert die Anzahl, ✕ nimmt sie ganz heraus. Kami sind keine Jahreszeitkarten und fehlen hier."
    },
    en: {
      "marke.unter": "Card Codex", "nav.karten": "Cards", "nav.clans": "Clans", "nav.tierlist": "Tier list",
      "nav.sets": "Set Maker", "nav.maker": "Card Maker", "thema.titel": "Toggle light / dark", "sprache.titel": "Language: Deutsch / English",
      "fuss": "Unofficial fan project for a private gaming group · Rising Sun © CMON / Tycoon Games · Data as of {0}",
      "toast.speichernFehler": "Cannot save in this browser – use “Save file”.",
      "rueckgaengig": "Undo", "schliessen": "Close", "keine": "none",
      "karten.sortieren": "Sort", "sort.art": "by card type", "sort.kosten": "by cost", "sort.name": "by name", "sort.set": "by set",
      "filter.knopf": "Filters", "karten.zahl": "{0} cards", "karten.stueck": "({0} copies in play · {1} total)",
      "karten.leer": "No card matches these filters.", "badge.sets": "in {0} sets", "badge.boxen": "in {0} boxes",
      "gross.kosten": "Cost", "badge.bearbeitet": "edited", "korrektur.speichern": "Save for everyone", "korrektur.keinSchluessel": "Saving for everyone is not set up yet: the write key is missing.", "korrektur.fehler": "Saving to GitHub failed (error {0}).", "korrektur.original": "Original restored – for everyone.", "korrektur.titel": "Edit for everyone: {0}", "korrektur.bearbeitetAm": "edited on {0}", "korrektur.hinweis": "What you save here, everyone in the group sees – right away if they have the page open.", "korrektur.neu": "Edited for everyone: {0}", "korrektur.zurueck": "Restore original", "korrektur.nurOnline": "Editing for everyone only works on the online site.", "korrektur.gespeichert": "“{0}” saved for everyone.", "korrektur.rechtsklick": "right-click the card to edit", "gross.bringt": "Gives", "gross.wann": "When", "gross.vorkommen": "Found in", "gross.quelle": "Source",
      "gross.uebersetzung": "", "aria.stueck": "{0} copies",
      "filter.suche": "Search: name, text, effect …", "vorlage.grund": "Base game only", "vorlage.dynasty": "+ Dynasty Invasion", "vorlage.alles": "Everything",
      "gruppe.kosten": "Cost", "gruppe.art": "Card type", "gruppe.bringt": "Gives", "gruppe.wann": "When it works", "gruppe.set": "Card set",
      "gruppe.box": "Box", "gruppe.jahreszeit": "Season", "filter.aktiv": "Active filters:", "filter.ergebnis": "{0} of {1} cards",
      "filter.leeren": "Clear all filters", "filter.erklaerung": "Within a group any one choice is enough. The number shows how many cards remain with the other filters.",
      "filter.entfernen": "Remove filter",
      "modus.karten": "Cards", "modus.clans": "Clans", "modus.clanKarten": "Cards per clan", "modus.clanWahl": "Clan",
      "tier.titelPh": "Tier list name", "tier.teilen": "Share", "tier.laden": "Load code", "tier.bild": "As image", "tier.stufe": "+ Tier",
      "tier.leeren": "Reset all", "tier.stufeNeu": "Add tier", "tier.karteWaehlen": "Tap a card – its picture, effect and details appear here.", "tier.hinweis": "Drag with mouse or finger. Tap a card to see its details.",
      "tier.hinweisClan": "Which cards suit this clan, which clash? Only cards this clan may buy.",
      "pool.titel": "Not ranked yet", "pool.ausgefiltert": "({0} filtered out)", "stufe.farbe": "Tier colour", "stufe.hoch": "Move up",
      "stufe.runter": "Move down", "stufe.weg": "Remove tier", "stufe.neu": "New",
      "toast.stufeWeg": "Tier “{0}” removed, cards back in the pile.", "toast.alleZurueck": "All cards back in the pile.",
      "code.teilenTitel": "Share", "suche.ph": "Search cards, clans, effects …", "suche.karten": "Cards", "suche.clans": "Clans", "suche.clan": "Clan", "suche.leer": "Nothing found.", "code.linkText": "Post this link in Discord. Anyone who clicks it sees exactly this tier list in the browser – the first time with the group password{0}.", "code.teilenText": "Copy this code into the chat. Anyone who pastes it under “Load code” sees exactly this{0}.",
      "code.eigeneMit": " – including {0} custom card(s), without uploaded images", "code.ladenTitel": "Load code",
      "code.ladenText": "Paste a Card Codex code (starts with RS1.) – tier list or set.", "code.kopieren": "Copy", "code.laden": "Load",
      "toast.kopiert": "Code copied.", "toast.markiert": "Code selected – press Ctrl+C if it was not copied.", "toast.tierGeladen": "Tier list loaded",
      "toast.eigeneUebernommen": ", {0} custom card(s) added", "toast.unbekannt": ", {0} unknown skipped",
      "toast.bildBau": "Building image …", "bild.titelTier": "Rising Sun tier list – {0}", "bild.fuss": "Rising Sun Card Codex · unofficial · {0}",
      "err.keinCode": "This is not a Card Codex code.", "err.kaputt": "The code is broken or incomplete – please copy all of it.",
      "err.packen": "This browser cannot read packed codes.", "err.keineTierlist": "The code does not contain a tier list.",
      "err.bilddaten": "Image data missing: {0}",
      "clans.faehigkeit": "Ability", "clans.motto": "Motto", "clans.dynastie": "Dynasty clan", "clans.box": "Box", "clans.quelle": "Source",
      "clans.synergie": "Card tier list for this clan", "clans.top": "Best cards (top tier)", "clans.anti": "Anti-synergy (bottom tier)",
      "clans.nochNichts": "Nothing ranked yet.", "clans.regelDynastie": "Buys no regular monsters, uses Lucky Gods instead.",
      "clans.regelNormal": "Cannot buy Lucky Gods.", "clans.filter.alle": "All", "tier.clanSuche": "Search clans …", "tier.clanWaehlen": "Tap a clan – its ability shows here.", "tier.kartenSuche": "Card search", "tier.kartenSuchePh": "Name, text, effect …", "tier.kartenTreffer": "{0} cards – tap to enlarge", "clans.vorlage": "Template (copy an existing clan)", "clans.vorlageLeer": "– empty –", "clans.feldGrund": "Background image", "clans.grundWeg": "Remove background", "clans.alsVorlage": "Copy in clan maker", "clans.filter.basis": "Base clans", "clans.filter.gruppe": "Group clans", "clans.filter.eigen": "Own", "clans.hinweis": "Cards are not tied to clans. Decide which card suits which clan in the tier list “Cards per clan”.",
      "maker.titel": "Card Maker", "maker.vorlage": "Template", "maker.leer": "– start empty –", "maker.texteIn": "Edit texts in",
      "maker.name": "Name", "maker.art": "Card type", "maker.jahreszeit": "Season", "maker.kosten": "Cost", "maker.ueberschrift": "Heading",
      "maker.ueberschriftBsp": "(e.g. END OF THE GAME)", "maker.text": "Card text", "maker.einfuegen": "Insert:", "maker.bild": "Image", "maker.kanji": "or kanji",
      "maker.einschraenkung": "Restriction", "maker.einschraenkungPh": "Dynasty Clans only", "maker.bringt": "Gives", "maker.wann": "When",
      "maker.speichern": "Save as custom card", "maker.aendern": "Save changes", "maker.png": "Save as image", "maker.neu": "New",
      "maker.symSP": "Victory point", "maker.symM": "Coin", "maker.symR": "Ronin", "maker.symFett": "Bold",
      "maker.hinweisSprache": "A language left empty uses the other one.",
      "maker.kostenMehr": "or exactly", "maker.ohneVorlage": "– own background (image or kanji) –",
      "nav.tisch": "Game table", "live.titelTisch": "Live game table",
      "clans.neu": "+ Create own clan", "clans.eigenTitel": "Own clan", "clans.eigenerClan": "Own clan",
      "clans.bearbeiten": "Edit", "clans.loeschen": "Delete", "clans.geloescht": "Clan “{0}” deleted.",
      "clans.gespeichert": "Clan “{0}” saved.", "clans.feldName": "Name", "clans.feldMotto": "Motto",
      "clans.feldFaehName": "Ability – name", "clans.feldFaeh": "Ability", "clans.feldFarbe": "Colour",
      "clans.feldBild": "Crest / image (otherwise first letter)", "clans.feldDynastie": "Dynasty clan (buys Lucky Gods instead of normal monsters)",
      "clans.nameFehlt": "Please enter a name.", "clans.bildWeg": "Remove image", "tisch.mitGruppe": "with group clans", "tisch.mitEigenen": "with own clans",
      "tisch.brettGross": "Show board large", "tisch.brettQuelle": "Board: photo of the base game board, rectified. Harvest rewards, land borders and sea routes read off and checked section by section.",
      "tisch.nochKeinePartie": "No game yet", "tisch.phase.aufbau": "Seasonal setup",
      "clans.startTitel": "Starting values for games", "clans.feldHeimat": "Home province", "clans.feldRang": "Starting honor rank (1 = highest honor)", "clans.feldEinkommen": "Income per season",
      "tisch.startWerte": "Home {0} · income {1} · starting honor {2}", "tisch.ehreOrdnen": "Order by starting honor rank",
      "tisch.logEhreOrdnen": "Honor track ordered by starting honor rank",
      "tisch.aufbau": "Setup", "tisch.schreine": "Shrines (4 of 7, resolved left to right)",
      "tisch.schreineLosen": "Draw shrines", "tisch.schreinN": "Shrine {0}", "tisch.schreinWaehlen": "– choose Kami –", "tisch.schreinZiehen": "Drag to reorder",
      "tisch.schreinLinks": "Move shrine left", "tisch.schreinRechts": "Move shrine right", "tisch.logSchreinSchieben": "Shrine {0} moved to position {1}",
      "tisch.kami.amaterasu": "to the top of the Honor track", "tisch.kami.fujin": "up to 2 moves",
      "tisch.kami.raijin": "1 Bushi to any Province", "tisch.kami.ryujin": "buy 1 season card at full price",
      "tisch.kami.hachiman": "2 Ronin", "tisch.kami.susanoo": "1 VP per own Stronghold on the board", "tisch.kami.tsukuyomi": "2 coins",
      "tisch.set": "Card set", "tisch.setWaehlen": "– choose a card set –", "tisch.setOffiziell": "Official sets",
      "tisch.setEigene": "Own sets (Set Maker)", "tisch.setZufall": "Random set (as in the rulebook)", "tisch.setMitGrund": "Core cards + {0}", "tisch.setEigen": "Own set",
      "tisch.setOhneName": "Own set {0}", "tisch.setOeffnen": "Open Set Maker",
      "tisch.setLeer": "No card set chosen yet.", "tisch.logSchrein": "Shrine {0}: {1}", "tisch.logSchreine": "Shrines drawn: {0}",
      "tisch.logSet": "Card set: {0}",
      "tisch.titel": "Game table", "tisch.spielerzahl": "Players", "tisch.offiziell": "official (base game)",
      "tisch.mitDI": "official with Dynasty Invasion", "tisch.fan": "fan variant, not official",
      "tisch.mitDynasty": "with Dynasty Invasion", "tisch.mitDaimyo": "with Daimyo Box (Fox)",
      "tisch.clansWuerfeln": "Roll clans", "tisch.neu": "New game", "tisch.neuToast": "New game started.",
      "tisch.hinweis": "First choose the setup (seats, clans, shrines, card set), then “Start game” – by the rules on screen or tracking only at the real board. With “Live” together with your friends. Shift + click on + / − counts in fives.",
      "tisch.spielerN": "Player {0}", "tisch.ich": "Me", "tisch.name": "Name", "tisch.clan": "Clan", "tisch.art": "Human or AI",
      "tisch.stufe": "AI level", "tisch.clanWaehlen": "– choose clan –", "tisch.art.mensch": "Human", "tisch.art.ki": "AI",
      "tisch.ki.leicht": "easy", "tisch.ki.mittel": "medium", "tisch.ki.schwer": "hard", "tisch.ki.experte": "expert",
      "tisch.ki.grossmeister": "grandmaster", "tisch.kiSpaeter": "plays by itself from stage 3", "tisch.ehrePlatz": "Honor: rank {0}",
      "tisch.zeit": "Season", "tisch.jz.fruehling": "Spring", "tisch.jz.sommer": "Summer", "tisch.jz.herbst": "Autumn",
      "tisch.jz.ende": "Game end", "tisch.endwertung": "Final scoring", "tisch.phase.tee": "Tea Ceremony",
      "tisch.phase.politik": "Political Phase", "tisch.phase.krieg": "War Phase", "tisch.weiter": "Next phase",
      "tisch.ehre": "Honor track", "tisch.ehreHoch": "Honor up", "tisch.ehreRunter": "Honor down", "tisch.wuerfel": "Dice",
      "tisch.wuerfeln": "Roll", "tisch.gewuerfelt": "{0} rolls {1}", "tisch.brett": "Game board",
      "tisch.brettFehlt": "The board will be added once the photos of board, clan screens and mandate tiles are here – adjacency and rewards are read off, not guessed.",
      "tisch.protokoll": "Log", "tisch.protokollLeer": "Nothing happened yet.",
      "tisch.z.muenzen": "coins", "tisch.z.sp": "victory points", "tisch.z.ronin": "Ronin",
      "tisch.zuWenigClans": "Only {0} clans selected but {1} players – add expansions or lower the player count.",
      "tisch.logWurf": "rolls {0}", "tisch.logClans": "rolled clans", "tisch.logZahl": "{0} players",
      "tisch.logZaehler": "{0} {1} {2}", "tisch.logClan": "{0} plays {1}", "tisch.logArt": "{0} is {1}",
      "tisch.logEhre": "{0} to honor rank {1}", "tisch.logNeu": "new game",
      "live.knopf": "Live", "live.knopfAn": "● Live · {0}", "live.titel": "Live tier list", "live.name": "Your name",
      "live.namePh": "e.g. Daniel", "live.erklaerung": "Rank together: open a room and send the link to your friends – everyone sees every move instantly, and everyone can place cards.",
      "live.neu": "Open a new room", "live.codePh": "Room code", "live.beitreten": "Join", "live.raum": "Room",
      "live.kopieren": "Copy link", "live.kopiert": "Link copied.", "live.dabei": "Here", "live.du": "(you)",
      "live.verlassenKnopf": "Leave room", "live.verlassen": "Left the room.", "live.eigeneZurueck": "Restore my list",
      "live.warte": "Connecting … waiting for the others.", "live.verbunden": "Connected with {0} person(s).",
      "live.nochNiemand": "Nobody here yet – send the link to your friends.",
      "live.keineVerbindung": "No connection yet. Is the code right? Some networks (office, school) block direct connections – use the share code then.",
      "live.fehler": "Could not connect to the room.", "live.ladeFehler": "The live module could not be loaded.",
      "live.codeFehlt": "Please enter a room code.", "live.gast": "Guest",
      "live.fassungNeuer": "{0} has a newer version (no. {1} from {2}, yours: no. {3}). To update: open GitHub Desktop → “Fetch origin” → “Pull origin”, then reload this page (F5).",
      "live.fassungAelter": "{0} has an older version (no. {1}, yours: no. {2}) – {0} should update: GitHub Desktop → “Fetch origin” → “Pull origin”, then reload.",
      "live.fassungOhne": "{0} has an older version (without a number yet) – {0} should update: GitHub Desktop → “Fetch origin” → “Pull origin”, then reload.",
      "live.fassungAnders": "{0} and you have different builds with the same number {1} – best both update (GitHub Desktop → “Pull origin”, then reload).",
      "live.fassungAnleitung": "Guide", "fuss.fassung": "Version no. {0} from {1}", "live.knopfVerbinde": "● Live · connecting …",
      "live.sperreWarte": "One moment – the others' state is arriving. Then you can go on.",
      "live.sperreAussen": "You are not in the live room – the others would not see this move. Join first.",
      "live.datenschutz": "The list travels directly and encrypted from browser to browser. Public Nostr relays are used to find each other; they cannot see the list. Uploaded images of custom cards are not sent.",
      "maker.schrift": "Lettering", "maker.schriftFarbe": "Colour", "maker.schatten": "Shadow", "maker.schattenFarbe": "Shadow colour",
      "maker.schattenLeuchten": "Glow", "maker.schattenSchlag": "Drop shadow", "maker.schattenKein": "None",
      "maker.schriftStandard": "Like the original",
      "maker.ebenen": "Layers", "maker.ebenenLeer": "No layers yet – upload an image or pick a part of a card.",
      "maker.ebenenHinweis": "Click a layer (in the list or the preview). Drag = move, mouse wheel = size, Shift + wheel = rotate.",
      "maker.ebeneBild": "+ Upload image", "maker.ebeneKarte": "+ from a card …", "maker.teil.figur": "Figure",
      "maker.teil.hintergrund": "Background", "maker.teil.ganz": "whole card", "maker.ebeneBildName": "Own image",
      "maker.ebeneGroesse": "Size", "maker.ebeneDrehung": "Rotation", "maker.ebeneX": "Left / right", "maker.ebeneY": "Up / down",
      "maker.ebeneFuellend": "Fill card", "maker.ebeneOriginal": "Reset", "maker.ebeneEntfernen": "Remove",
      "maker.ebeneWeg": "Layer “{0}” removed.", "maker.ebeneSicht": "Show / hide", "maker.ebeneHoch": "Bring forward",
      "maker.ebeneRunter": "Send backward",
      "maker.artEigen": "Custom type …", "maker.artName": "Type name", "maker.rahmenWie": "Frame like",
      "maker.rahmenVorlage": "Template frame", "maker.jzEigen": "Custom season …", "maker.jzName": "Season name",
      "maker.hintergrund": "Background image", "maker.hintergrundWeg": "Remove background image",
      "maker.figur": "Figure / monster (PNG with transparent background)", "maker.figurGroesse": "Size",
      "maker.figurX": "Left / right", "maker.figurY": "Up / down", "maker.figurWeg": "Remove figure",
      "maker.figurHinweis": "Tip: you can also drag the figure in the preview with mouse or finger.",
      "maker.vorlageHinweis": "Template = two layers: background and figure of the real card – swap, move and rotate them. Type, season, cost and texts can be changed freely.",
      "eigene.titel": "Custom cards", "eigene.export": "Save file", "eigene.import": "Load file",
      "eigene.leer": "No custom cards yet. Design one above and save it.", "eigene.bearbeiten": "Editing: “{0}”", "eigene.loeschen": "Delete",
      "toast.nameFehlt": "Please enter a name.", "toast.gespeichert": "“{0}” saved – now shown in card list, tier list and set maker.",
      "toast.geloescht": "“{0}” deleted.", "toast.vorlage": "Template applied – please upload your own image or enter a kanji.",
      "toast.eigeneGeladen": "{0} custom card(s) loaded.", "toast.keineEigenen": "The file contains no custom cards.",
      "err.bildLesen": "Could not read the image.", "err.keinBild": "This is not a readable image.",
      "maker.beispielName": "Path of the Group", "maker.beispielText": "When you buy this card, gain {M} and {SP}.",
      "sets.titel": "Set Maker", "sets.namePh": "Set name", "sets.vorlage": "Load official set", "sets.vorlageLeer": "– choose template –",
      "sets.jeJahreszeit": "Cards per season", "sets.neu": "New", "sets.speichern": "Save", "sets.teilen": "Share", "sets.laden": "Load code",
      "sets.bild": "As image", "sets.zufall": "Random", "sets.hinweis": "Click a season above, then tap cards below. Tap a card in the set to remove it.",
      "sets.leerPlatz": "free", "sets.pool": "Cards to add", "sets.auswertung": "Analysis", "sets.kostenSumme": "Total cost",
      "sets.kostenSchnitt": "Avg. cost", "sets.arten": "Card types", "sets.bringt": "Gives (number of cards)", "sets.doppelt": "duplicate",
      "sets.gespeichert": "Saved sets", "sets.keine": "No sets saved yet.", "toast.setGespeichert": "Set “{0}” saved.",
      "toast.setVoll": "{0} is full – remove a card first or raise “cards per season”.", "toast.setGeladen": "Set loaded",
      "toast.setGeloescht": "Set “{0}” deleted.", "sets.ohneName": "Untitled set", "sets.offiziellHinweis": "Official sets have 5 cards per season (core cards: 7).",
      "bild.titelSet": "Rising Sun set – {0}", "sets.loeschen": "Delete", "sets.oeffnen": "Open", "sets.zufallFertig": "Random set created from the filtered cards.",
      "sets.zuWenig": "Not enough cards in the filters for a random set.",
      "sets.anzahl": "{0} copies", "sets.weniger": "One less", "sets.mehr": "One more", "sets.alleWeg": "Remove completely",
      "sets.entfernt": "“{0}” removed from the season.",
      "sets.hinweis2": "Click a season above, then tap cards below. Identical cards stack: − / + changes the count, ✕ removes them. Kami are not season cards and are not listed here."
    }
  };
  RS.t = function (schluessel) {
    let s = RS.TEXTE[RS.sprache][schluessel];
    if (s == null) s = RS.TEXTE.de[schluessel];
    if (s == null) s = schluessel;
    for (let i = 1; i < arguments.length; i++) s = s.split("{" + (i - 1) + "}").join(arguments[i]);
    return s;
  };

  RS.LABELS = {
    de: {
      art: { monster: "Monster", gluecksgott: "Glücksgott", kami: "Kami", tugend: "Tugend", verbesserung: "Verbesserung",
        "kriegs-upgrade": "Kriegs-Upgrade", "winter-upgrade": "Winter-Upgrade", eigen: "Eigene Karte" },
      artKarte: { monster: "MONSTER", gluecksgott: "MONSTER (GLÜCKSGOTT)", kami: "KAMI", tugend: "TUGEND", verbesserung: "VERBESSERUNG",
        "kriegs-upgrade": "KRIEGS-UPGRADE", "winter-upgrade": "WINTER-UPGRADE", eigen: "EIGENE KARTE" },
      bringt: { siegpunkte: "Siegpunkte", muenzen: "Münzen", ronin: "Ronin", ehre: "Ehre", "ehre-minus": "Ehre verlieren",
        staerke: "Stärke", toeten: "Töten", figuren: "Figuren", bewegen: "Bewegen", festung: "Festung", geiseln: "Geiseln",
        verrat: "Verrat", shinto: "Shinto", buendnis: "Bündnis", schutz: "Schutz", "ernte-belohnung": "Ernte-Belohnung",
        "festung-zerstoeren": "Festungen zerstören" },
      wann: { dauerhaft: "Dauerhaft", spielende: "Spielende", "kriegsphase-start": "Kriegsbeginn", kriegsphase: "Im Krieg",
        "beim-beschwoeren": "Beim Beschwören", rekrutieren: "Rekrutieren", ernte: "Ernte", marschieren: "Marschieren",
        "kami-zug": "Kami-Zug", "beim-betreten": "Betritt Provinz", "beim-toeten": "Beim Töten / Sterben",
        "jahreszeit-start": "Jahreszeitbeginn", "beim-kartenkauf": "Beim Kartenkauf", "beim-bezahlen": "Beim Bezahlen",
        mandat: "Mandat", "beim-geiselnehmen": "Geiselnahme", "beim-verrat": "Beim Verrat" },
      jahreszeit: { fruehling: "Frühling", sommer: "Sommer", herbst: "Herbst", eigen: "Eigene" },
      set: { grund: "Grundkarten", torbogen: "Torbogen", reiter: "Reiter", teekanne: "Teekanne", dynasty: "Dynastie", mountain: "Berg", ohne: "ohne Set" },
      box: { "grundspiel-1": "Grundspiel", "dynasty-invasion": "Dynasty Invasion", "kami-unbound": "Kami Unbound", "monster-pack": "Monster Pack",
        "daimyo-box": "Daimyo Box (Kickstarter)", "promo-1": "Promo 1", tower: "Tower-Set", eigen: "Eigene Karten", gruppe: "Clans der Gruppe (Hausregel)" },
      einschraenkung: { dynastie: "Nur Dynastie-Clans" }
    },
    en: {
      art: { monster: "Monster", gluecksgott: "Lucky God", kami: "Kami", tugend: "Virtue", verbesserung: "Enhancement",
        "kriegs-upgrade": "War Upgrade", "winter-upgrade": "Winter Upgrade", eigen: "Custom card" },
      artKarte: { monster: "MONSTER", gluecksgott: "MONSTER (LUCKY GOD)", kami: "KAMI", tugend: "VIRTUE", verbesserung: "ENHANCEMENT",
        "kriegs-upgrade": "WAR UPGRADE", "winter-upgrade": "WINTER UPGRADE", eigen: "CUSTOM" },
      bringt: { siegpunkte: "Victory points", muenzen: "Coins", ronin: "Ronin", ehre: "Honor", "ehre-minus": "Lose honor",
        staerke: "Force", toeten: "Kill", figuren: "Figures", bewegen: "Move", festung: "Stronghold", geiseln: "Hostages",
        verrat: "Betray", shinto: "Shinto", buendnis: "Alliance", schutz: "Protection", "ernte-belohnung": "Harvest reward",
        "festung-zerstoeren": "Destroy strongholds" },
      wann: { dauerhaft: "Permanent", spielende: "End of game", "kriegsphase-start": "Start of war", kriegsphase: "During war",
        "beim-beschwoeren": "On summon", rekrutieren: "Recruit", ernte: "Harvest", marschieren: "Marshal",
        "kami-zug": "Kami turn", "beim-betreten": "Enters a province", "beim-toeten": "On kill / death",
        "jahreszeit-start": "Start of season", "beim-kartenkauf": "On buying a card", "beim-bezahlen": "On spending",
        mandat: "Mandate", "beim-geiselnehmen": "Taking hostages", "beim-verrat": "On betray" },
      jahreszeit: { fruehling: "Spring", sommer: "Summer", herbst: "Autumn", eigen: "Custom" },
      set: { grund: "Core cards", torbogen: "Archway", reiter: "Horseman", teekanne: "Teapot", dynasty: "Dynasty", mountain: "Mountain", ohne: "no set" },
      box: { "grundspiel-1": "Base game", "dynasty-invasion": "Dynasty Invasion", "kami-unbound": "Kami Unbound", "monster-pack": "Monster Pack",
        "daimyo-box": "Daimyo Box (Kickstarter)", "promo-1": "Promo 1", tower: "Tower set", eigen: "Custom cards" , gruppe: "Group clans (house rules)" },
      einschraenkung: { dynastie: "Dynasty Clans only" }
    }
  };
  RS.L = function (gruppe, wert) {
    const a = (RS.LABELS[RS.sprache][gruppe] || {})[wert];
    if (a != null) return a;
    const b = (RS.LABELS.de[gruppe] || {})[wert];
    return b != null ? b : wert;
  };
  RS.boxName = id => RS.L("box", id);
  RS.setName = id => RS.L("set", id || "ohne");

  /* Name, Text, Überschrift einer Karte in der aktuellen Sprache (fällt auf Englisch zurück) */
  RS.name = k => (RS.sprache === "de" && k.name.de) ? k.name.de : k.name.en || k.name.de;
  RS.text = k => (RS.sprache === "de" && k.text.de) ? k.text.de : k.text.en || k.text.de || "";
  RS.ueberschrift = k => (RS.sprache === "de" && k.ueberschrift_de) ? k.ueberschrift_de : (k.ueberschrift || k.ueberschrift_de || null);
  RS.clanName = c => (RS.sprache === "de" ? c.name_de || c.name_en : c.name_en || c.name_de) || "";
  RS.clanFaehigkeit = c => (RS.sprache === "de" ? c.faehigkeit_de || c.faehigkeit_en : c.faehigkeit_en || c.faehigkeit_de) || "";
  RS.clanMotto = c => (RS.sprache === "de" ? c.motto_de || c.motto : c.motto || c.motto_de) || "";
  RS.zitat = s => RS.sprache === "de" ? "„" + s + "“" : "“" + s + "”";
  RS.quelle = x => (RS.sprache === "en" && x.quelle_en) ? x.quelle_en : x.quelle;

  RS.setSprache = function (s) {
    RS.sprache = s === "en" ? "en" : "de";
    RS.speicher.schreiben("sprache", RS.sprache);
    RS.uebersetzeSeite();
    RS.melden("sprache");
  };
  /* Übersetzt alle festen Texte der Seite: data-t (Inhalt), data-t-ph (Platzhalter), data-t-titel (Titel + Vorlesetext) */
  RS.uebersetzeSeite = function () {
    document.documentElement.lang = RS.sprache;
    document.querySelectorAll("[data-t]").forEach(e => (e.textContent = RS.t(e.dataset.t)));
    document.querySelectorAll("[data-t-ph]").forEach(e => (e.placeholder = RS.t(e.dataset.tPh)));
    document.querySelectorAll("[data-t-titel]").forEach(e => { e.title = RS.t(e.dataset.tTitel); e.setAttribute("aria-label", RS.t(e.dataset.tTitel)); });
    document.querySelectorAll("[data-sprache]").forEach(b => b.classList.toggle("an", b.dataset.sprache === RS.sprache));
  };

  RS.FARBE_ART = {
    monster: "#3a241b", gluecksgott: "#6e4f36", kami: "#6d7827", tugend: "#1f3854",
    verbesserung: "#1e5f2a", "kriegs-upgrade": "#6b1414", "winter-upgrade": "#3a9298", eigen: "#7b5ea7"
  };
  RS.FARBE_JAHRESZEIT = { fruehling: "#2f7d32", sommer: "#d8a521", herbst: "#c0392b", eigen: "#7a5aa6" };

  /* Symbole als kleine SVGs – selbst gezeichnet */
  /* Echte Symbole aus den Scans (werkzeuge/teile_schneiden.py) */
  RS.ICON = {
    SP: '<img class="ikon breit" src="bilder/teile/symbol-sp.png" alt="" aria-hidden="true">',
    M: '<img class="ikon" src="bilder/teile/symbol-m.png" alt="" aria-hidden="true">',
    R: '<img class="ikon" src="bilder/teile/symbol-r.png" alt="" aria-hidden="true">'
  };

  RS.esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  RS.textHtml = function (text) {
    return RS.esc(text)
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/\{SP\}/g, RS.ICON.SP).replace(/\{M\}/g, RS.ICON.M).replace(/\{R\}/g, RS.ICON.R);
  };

  let toastZeit;
  RS.toast = function (nachricht, aktion) {
    const t = document.getElementById("toast");
    t.innerHTML = "<span>" + RS.esc(nachricht) + "</span>";
    if (aktion) {
      const b = document.createElement("button");
      b.textContent = aktion.text;
      b.onclick = () => { aktion.tun(); t.classList.remove("zeigen"); };
      t.appendChild(b);
    }
    t.classList.add("zeigen");
    clearTimeout(toastZeit);
    toastZeit = setTimeout(() => t.classList.remove("zeigen"), aktion ? 7000 : 3200);
  };

  /* ---------- Eigene Karten aus dem Card Maker (zweisprachig) ---------- */
  function eigeneNormal(e) {           // ältere Einträge hatten nur name/text
    const n = Object.assign({}, e);
    if (n.name_de == null && n.name_en == null) { n.name_de = n.name || ""; n.name_en = n.name || ""; }
    if (n.text_de == null && n.text_en == null) { n.text_de = n.text || ""; n.text_en = n.text || ""; }
    if (n.ueberschrift_de == null && n.ueberschrift_en == null) { n.ueberschrift_de = n.ueberschrift || ""; n.ueberschrift_en = n.ueberschrift || ""; }
    return n;
  }
  RS.eigene = {
    alle() { return RS.speicher.lesen("eigene", []).map(eigeneNormal); },
    speichern(liste) { RS.speicher.schreiben("eigene", liste); RS.melden("eigene"); },
    alsKarte(e) {
      return {
        id: e.id, name: { en: e.name_en || e.name_de, de: e.name_de || e.name_en }, art: e.art || "eigen", kosten: e.kosten,
        ueberschrift: e.ueberschrift_en || e.ueberschrift_de || null, ueberschrift_de: e.ueberschrift_de || e.ueberschrift_en || null,
        text: { en: e.text_en || e.text_de || "", de: e.text_de || e.text_en || "" },
        vorkommen: [{ box: "eigen", set: null, jahreszeit: e.jahreszeit || null, anzahl: 1,
          jahreszeitName: e.jahreszeit === "eigen" ? { de: e.jahreszeit_eigen_de || e.jahreszeit_eigen_en || "", en: e.jahreszeit_eigen_en || e.jahreszeit_eigen_de || "" } : null }],
        artName: e.art === "eigen" ? { de: e.art_eigen_de || e.art_eigen_en || "", en: e.art_eigen_en || e.art_eigen_de || "" } : null,
        tags: { bringt: e.bringt || [], wann: e.wann || [] }, eigen: true, roh: e, nur_fuer: e.einschraenkung ? "eigen" : null
      };
    }
  };
  RS.alleKarten = () => D.karten.concat(RS.eigene.alle().map(RS.eigene.alsKarte));
  /* Eigene Karte für einen Teilen-Code: hochgeladene Bilder bleiben draußen (zu groß), Karten-Teile sind nur Verweise */
  RS.eigeneFuerCode = e => Object.assign({}, e, { bildDaten: undefined, figur: undefined,
    ebenen: Array.isArray(e.ebenen) ? e.ebenen.filter(x => x.quelle !== "bild") : undefined });
  /* Anzeigename von Kartenart und Jahreszeit – bei eigenen Karten der selbst vergebene Name */
  RS.artName = k => (k.artName && (k.artName[RS.sprache] || k.artName.de || k.artName.en)) || RS.L("art", k.art);
  RS.jahreszeitName = v => (v.jahreszeitName && (v.jahreszeitName[RS.sprache] || v.jahreszeitName.de || v.jahreszeitName.en)) || RS.L("jahreszeit", v.jahreszeit);
  RS.karte = id => RS.alleKarten().find(k => k.id === id);
  /* Eigene Clans (Daniel 11.10.2026): liegen im Browser wie eigene Karten; überall dieselbe Liste aus Original + eigenen */
  RS.eigeneClans = {
    alle() { return RS.speicher.lesen("clans.eigene", []); },
    speichern(liste) { RS.speicher.schreiben("clans.eigene", liste); RS.melden("clans"); },
    /* aus Teilen-Code oder Live-Raum: unbekannte dazu, bekannte (gleiche Kennung) aktualisieren */
    uebernehmen(neu) {
      if (!Array.isArray(neu) || !neu.length) return 0;
      const liste = RS.eigeneClans.alle(); let n = 0;
      neu.forEach(c => {
        if (!c || !c.id || !String(c.id).startsWith("eigen-")) return;
        const i = liste.findIndex(x => x.id === c.id);
        if (i < 0) { liste.push(c); n++; } else if (JSON.stringify(liste[i]) !== JSON.stringify(c)) { liste[i] = c; n++; }
      });
      if (n) RS.eigeneClans.speichern(liste);
      return n;
    }
  };
  RS.alleClans = () => D.clans.concat(RS.eigeneClans.alle());
  RS.clan = id => RS.alleClans().find(c => c.id === id);
  /* Wappen: eigenes Bild, sonst Anfangsbuchstabe in der Clanfarbe */
  RS.clanBild = c => {
    if (!c) return "";
    if (c.bild) return c.bild;
    if (!c.eigen && RS.clanWappen && /^data:/.test(RS.clanWappen(c) || "")) return RS.clanWappen(c);   // gezeichnetes Wappen (Daten-Adresse: auch im Bildexport bei file:// erlaubt)
    const n = (RS.clanName(c) || "?").trim().charAt(0).toUpperCase() || "?";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="18" fill="' +
      (c.farbe || "#8a8076") + '"/><circle cx="50" cy="50" r="34" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4"/><text x="50" y="66" font-family="serif" font-size="48" font-weight="700" text-anchor="middle" fill="#fff">' +
      n.replace(/[<&>"]/g, "") + "</text></svg>");
  };

  /* Zeichen-Vorlage einer Karte in der aktuellen Sprache (für deutsche Originalkarten und eigene Karten) */
  RS.zeichenDaten = function (k) {
    if (k.eigen) {
      const e = k.roh, de = RS.sprache === "de";
      return Object.assign({}, e, {
        name: (de ? e.name_de : e.name_en) || e.name_de || e.name_en || "",
        text: (de ? e.text_de : e.text_en) || e.text_de || e.text_en || "",
        ueberschrift: (de ? e.ueberschrift_de : e.ueberschrift_en) || e.ueberschrift_de || e.ueberschrift_en || "",
        artText: RS.L("artKarte", e.art), schluessel: e.id + RS.sprache
      });
    }
    return {
      id: k.id, name: RS.name(k), art: k.art, kosten: k.kosten, ueberschrift: RS.ueberschrift(k), text: RS.text(k),
      bildDaten: null, einschraenkung: k.nur_fuer ? RS.L("einschraenkung", "dynastie") : "",
      artText: RS.L("artKarte", k.art), schluessel: k.id + RS.sprache
    };
  };

  /* Bild einer Karte: Englisch = Original-Scan; Deutsch und eigene Karten = neu gezeichnet */
  /* Gezeichnete Karten kommen portionsweise (je 12 ms einige), damit die Seite nicht hängt.
     setTimeout statt Bild-Takt: läuft auch, wenn der Tab im Hintergrund liegt. */
  const LEER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 819 1306'%3E%3Crect width='819' height='1306' rx='34' fill='%23d9cdb8'/%3E%3C/svg%3E";
  const warteschlange = [];
  let laeuft = false;
  function abarbeiten() {
    const ende = performance.now() + 12;
    while (warteschlange.length && performance.now() < ende) {
      const [img, daten, skala] = warteschlange.shift();
      if (img.isConnected || img.dataset.immer) img.src = RS.zeichnen.alsDatenAdresse(daten, skala);
    }
    if (warteschlange.length) setTimeout(abarbeiten, 0); else laeuft = false;
  }
  RS.bildElement = function (karte, klein) {
    if (!karte.eigen && RS.sprache === "de") return RS.karteHtml(RS.kartenAnsicht(karte), klein);
    if (karte.eigen) { const v = RS.kartenAnsicht(karte); if (v) return RS.karteHtml(v, klein); }
    const img = new Image();
    img.alt = RS.name(karte);
    img.decoding = "async";
    if (!karte.eigen) {
      img.loading = klein ? "lazy" : "eager";                     // große Ansicht sofort laden (ohne Höhe galt sie nie als sichtbar)
      if (!klein) img.style.background = 'url("' + karte.bild.klein + '") center/100% 100%';   // kleines Bild, bis der große Scan da ist
      img.src = klein ? karte.bild.klein : karte.bild.gross;
      return img;
    }
    const daten = RS.zeichenDaten(karte), skala = klein ? 0.4 : 1;
    const fertig = RS.zeichnen.ausSpeicher(daten, skala);
    if (fertig || !klein) { img.src = fertig || RS.zeichnen.alsDatenAdresse(daten, skala); return img; }
    img.src = LEER;
    warteschlange.push([img, daten, skala]);
    if (!laeuft) { laeuft = true; setTimeout(abarbeiten, 0); }
    return img;
  };
  /* Daten-Adresse für den Bildexport (darf nie ein lokales Bild sein, sonst sperrt der Browser das Canvas) */
  /* Vorher RS.exportVorbereiten() abwarten: lädt kleine Bilder, Münze und Rahmen als Daten-Adressen */
  const exportBilder = {};
  function bildAusAdresse(a) {
    if (!a) return Promise.resolve(null);
    if (exportBilder[a]) return exportBilder[a];
    return (exportBilder[a] = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = a; }));
  }
  RS.bildAusAdresse = bildAusAdresse;
  RS.exportVorbereiten = async function () {
    if (!window.RS_BILDER) await RS.skriptLaden("daten/bilder-export.js");
    if (!window.RS_TEILE) await RS.skriptLaden("daten/teile.js");
    if (!RS.symbolBild) {
      const s = window.RS_TEILE.symbol;
      const [SP, M, R] = await Promise.all([bildAusAdresse(s.SP), bildAusAdresse(s.M), bildAusAdresse(s.R)]);
      RS.symbolBild = { SP, M, R };
    }
  };
  /* Alle Bilder, die der Zeichner für eine Ansicht braucht, als Daten-Adressen (gross = 650-px-Hintergrund) */
  RS.ansichtBilder = async function (v, gross) {
    await RS.exportVorbereiten();
    let grundAdresse;
    if (!v.vorlageGrund) grundAdresse = window.RS_TEILE.leer;
    else if (gross) {
      if (!(window.RS_SAUBER || {})[v.basis.id]) await RS.skriptLaden("daten/sauber/" + v.basis.id + ".js");
      grundAdresse = window.RS_SAUBER[v.basis.id];
    } else grundAdresse = window.RS_BILDER["de:" + v.basis.id];
    // Ebenen als Daten-Adressen: eigene Bilder sind schon welche, Karten-Teile kommen aus daten/ebenen/<id>.js
    const ebenen = {};
    await Promise.all((v.ebenen || []).map(async x => {
      let a = x.quelle === "bild" ? x.daten : null;
      if (x.quelle === "karte") {
        if (x.teil !== "ganz" && !(window.RS_EBENEN || {})[x.karte]) await RS.skriptLaden("daten/ebenen/" + x.karte + ".js").catch(() => null);
        a = ((window.RS_EBENEN || {})[x.karte] || {})[x.teil];
        if (!a) {
          if (!(window.RS_SAUBER || {})[x.karte]) await RS.skriptLaden("daten/sauber/" + x.karte + ".js");
          a = window.RS_SAUBER[x.karte];
        }
      }
      ebenen[x.id] = await bildAusAdresse(a);
    }));
    let rahmenAdresse = null;
    if (RS.rahmenNoetig(v)) {
      const m = RS.rahmenMasse(v);
      if (m && m.eigen) {                            // eigener Rahmen der Vorlage aus ihrem bereinigten Bild
        if (gross && !(window.RS_SAUBER || {})[v.basis.id]) await RS.skriptLaden("daten/sauber/" + v.basis.id + ".js");
        rahmenAdresse = gross ? window.RS_SAUBER[v.basis.id] : window.RS_BILDER["de:" + v.basis.id];
      } else rahmenAdresse = window.RS_TEILE.rahmen[v.rahmenArt];
    }
    const [grund, muenze, rahmen] = await Promise.all([bildAusAdresse(grundAdresse), bildAusAdresse(window.RS_TEILE.muenze),
      bildAusAdresse(rahmenAdresse)]);
    return { grund, muenze, rahmen, ebenen };
  };
  RS.exportAdresse = async function (karte) {
    if (!karte.eigen && RS.sprache === "en") return window.RS_BILDER[karte.id];
    const v = RS.kartenAnsicht(karte);
    if (v) return RS.zeichnen.original(document.createElement("canvas"), v, await RS.ansichtBilder(v, false), 0.3).toDataURL("image/jpeg", .9);
    return RS.zeichnen.alsDatenAdresse(RS.zeichenDaten(karte), 0.25);
  };

  /* Eigene Karten aus Code oder Datei übernehmen; ersetzen = gleiche Kennung überschreiben */
  RS.eigeneUebernehmen = function (neu, ersetzen) {
    if (!Array.isArray(neu) || !neu.length) return 0;
    const liste = RS.speicher.lesen("eigene", []); let n = 0;
    neu.forEach(x => {
      if (!x || !x.id || !(x.name || x.name_de || x.name_en)) return;
      const i = liste.findIndex(y => y.id === x.id);
      if (i < 0) { liste.push(x); n++; } else if (ersetzen) { liste[i] = x; n++; }
    });
    if (n) RS.eigene.speichern(liste);
    return n;
  };

  /* Skript bei Bedarf nachladen (geht auch per Doppelklick, anders als fetch) */
  RS.OEFFENTLICH = "https://danielfleger.github.io/rising-sun-kartenwerk/";   // öffentliche Seite (GitHub Pages)
  RS.skriptLaden = function (pfad) {
    return new Promise((ok, fehler) => {
      const s = document.createElement("script"); s.src = pfad; s.onload = ok;
      s.onerror = () => fehler(new Error(RS.t("err.bilddaten", pfad)));
      document.head.appendChild(s);
    });
  };

  /* Gemeinsamer Code-Dialog: Teilen (nur lesen) oder Laden (Eingabe) – für Tierlist und Set-Maker */
  RS.codeDialog = function (titel, text, code, nurLesen) {
    const d = document.getElementById("code-dialog");
    document.getElementById("code-titel").textContent = titel;
    document.getElementById("code-text").textContent = text;
    const feld = document.getElementById("code-feld");
    feld.value = code || ""; feld.readOnly = !!nurLesen;
    document.getElementById("code-ok").textContent = RS.t(nurLesen ? "code.kopieren" : "code.laden");
    d.dataset.art = nurLesen ? "teilen" : "laden";
    if (!d.open) d.showModal();
    if (nurLesen) feld.select(); else feld.focus();
  };
  /* Code entpacken und an die passende Ansicht geben */
  RS.codeLaden = async function (text) {
    const daten = await RS.teilen.entpacken(text);
    if (daten && daten.typ === "set") return RS.ansichtSets.datenLaden(daten);
    return RS.ansichtTierlist.datenLaden(daten);
  };

  /* Kleine Ereignis-Schleuse zwischen den Ansichten */
  const hoerer = {};
  RS.hoeren = (name, fn) => (hoerer[name] = hoerer[name] || []).push(fn);
  RS.melden = name => (hoerer[name] || []).forEach(fn => fn());
})(window.RS);
