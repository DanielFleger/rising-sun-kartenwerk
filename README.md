# Rising Sun · Kartenwerk

Karten, Clans, Tierlisten, Set-Maker, Card Maker und ein Spieltisch für unsere Rising-Sun-Runde – online im Browser:

**https://danielfleger.github.io/rising-sun-kartenwerk/**

Beim ersten Öffnen fragt die Seite nach dem Gruppen-Kennwort (steht in unserer Discord-Gruppe). Der Browser merkt es
sich. Ohne Kennwort ist nichts zu sehen: Bilder und Daten liegen hier nur verschlüsselt im Ordner `tresor/`.

## Tierlist teilen

In der Tierlist auf **Teilen** klicken und den Link in Discord posten. Wer ihn anklickt, sieht genau diese Tierlist –
ohne Download.

## Online zusammen spielen

Spieltisch → **Live** → **Neuen Raum öffnen**, den Code an die anderen schicken; sie treten mit demselben Code bei.

## Für die, die daran bauen

- Die Originale (`bilder/`, `daten/`) liegen nur auf dem Rechner, der baut, und kommen nie ins Repo.
- `node werkzeuge/tresor_bauen.js --passwort-datei <Datei>` verschlüsselt sie nach `tresor/` (nur Geändertes neu).
- `node werkzeuge/tresor_bauen.js --pruefen` sucht in allem, was git hochladen würde, nach Klartext – erst danach committen.
- Lokal mit den Originalen startet das Kartenwerk ohne Kennwort (`index.html` oder ein lokaler Server).
- Regel-Motor prüfen: `node werkzeuge/regeln_pruefen.js` (braucht die Originale unter `daten/`).

Rising Sun ist ein Spiel von CMON. Dieses Repo enthält nur eigenen Code; Kartenbilder und -texte sind nicht öffentlich.
