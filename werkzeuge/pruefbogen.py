"""Baut Pruefboegen: je Karte der obere Teil (Name + Muenzen) in voller Schaerfe,
darunter in Rot, was in der Abschrift steht (Name | Kosten). Ein Mensch oder Claude
vergleicht Bild und Zeile; jede Abweichung ist ein Fehler in der Abschrift.

Aufruf: python werkzeuge/pruefbogen.py [--vertauschen]
  --vertauschen  Negativlauf: tauscht die Beschriftung zweier Karten auf Bogen 12,
                 damit sichtbar ist, dass der Pruefbogen einen Fehler zeigt.
Ausgabe: pruefung/pruefbogen_BB.jpg
"""
import json
import pathlib
import sys

from PIL import Image, ImageDraw, ImageFont

PROJEKT = pathlib.Path(__file__).resolve().parent.parent
BREITE, SPALTEN = 420, 4


def schrift(groesse):
    for f in ("C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf"):
        try:
            return ImageFont.truetype(f, groesse)
        except OSError:
            pass
    return ImageFont.load_default()


def main():
    vertauschen = "--vertauschen" in sys.argv
    abschrift = json.loads((PROJEKT / "daten/entwurf/abschrift.json").read_text(encoding="utf-8"))["karten"]
    if vertauschen:
        abschrift["12-0"], abschrift["12-3"] = abschrift["12-3"], abschrift["12-0"]
    ziel = PROJEKT / "pruefung"
    ziel.mkdir(exist_ok=True)
    f = schrift(22)
    boegen = ["12"] if vertauschen else sorted({k.split("-")[0] for k in abschrift})
    for bogen in boegen:
        schluessel = sorted((k for k in abschrift if k.split("-")[0] == bogen), key=lambda k: int(k.split("-")[1]))
        teile = []
        for k in schluessel:
            bild = Image.open(PROJEKT / f"bilder/schnitt/{k}.jpg").convert("RGB")
            kopf = bild.crop((0, 0, bild.width, int(bild.height * 0.30)))
            kopf = kopf.resize((BREITE, int(BREITE * kopf.height / kopf.width)))
            a = abschrift[k]
            kosten = "-" if a["kosten"] is None else str(a["kosten"])
            zeile = f"{k}: {a['name']} | {kosten}"
            feld = Image.new("RGB", (BREITE, kopf.height + 34), "white")
            feld.paste(kopf, (0, 0))
            ImageDraw.Draw(feld).text((6, kopf.height + 5), zeile, fill=(200, 0, 0), font=f)
            teile.append(feld)
        h = max(t.height for t in teile)
        zeilen = (len(teile) + SPALTEN - 1) // SPALTEN
        bogenbild = Image.new("RGB", (BREITE * SPALTEN + 6 * (SPALTEN - 1), zeilen * (h + 6)), (60, 60, 60))
        for i, t in enumerate(teile):
            bogenbild.paste(t, ((i % SPALTEN) * (BREITE + 6), (i // SPALTEN) * (h + 6)))
        name = f"pruefbogen_{bogen}{'_NEGATIVLAUF' if vertauschen else ''}.jpg"
        bogenbild.save(ziel / name, quality=88)
        print(name, bogenbild.size, len(teile), "Karten")


if __name__ == "__main__":
    main()
