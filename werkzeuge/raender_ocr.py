"""Senkrechte Seitenbeschriftung („KAMI“, „MONSTER“, „Dynasty Clans only“) finden – gemessen statt geschätzt.

Die Beschriftung steht nicht auf jeder Karte an derselben Stelle (Kami: je Karte anders hoch) und liegt oft
neben dunklen Bildteilen – eine Suche nach dunklen Pixeln greift dann Kleidung statt Schrift. Darum:

  1. Randstreifen ausschneiden, um 90° drehen (die Schrift läuft von unten nach oben), vergrößern,
     Windows-Texterkennung; nur Zeilen, die zum erwarteten Schriftzug passen.
  2. Nicht gefunden: weitere Zuschnitte (enger, Teilstücke, stärker vergrößert, mit Rand).
  3. Immer noch nicht: Bildvergleich mit dem Schriftzug einer Geschwisterkarte, auf der er gefunden wurde
     (gleicher Druck, gleiche Schrift).

  Ergebnis: daten/entwurf/ocr_raender.json  { "<id>": { "links": [x0, y0, x1, y1] | null, "rechts": …, "wie": {…} } }
            (Anteile der Kartenbreite/-höhe)

Aufruf: python werkzeuge/raender_ocr.py
"""
import difflib
import json
import pathlib
import re
import subprocess
import sys

import cv2
import numpy as np

P = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(P / "werkzeuge"))
from text_entfernen import BESCHRIFTUNG_TEXT  # noqa: E402

ARBEIT = P / "pruefung/raender"
RECHTS_TEXT = "DYNASTY CLANS ONLY"
# Zuschnitte: (Streifen x von/bis als Anteil ab Kartenrand, Höhe von/bis, Vergrößerung, Rand in Pixeln)
DURCHGANG_1 = [((.0, .16), (.12, .88), 2, 0)]
DURCHGANG_2 = [((.03, .15), (.12, .88), 3, 0)] + [(x, y, f, 40) for x in ((.03, .15), (.05, .13)) for f in (2, 4)
                                                  for y in ((.12, .5), (.3, .7), (.5, .88))]
VERGLEICH_BREITE = 700


def buchstaben_von(text):
    return re.sub(r"[^A-Z]", "", text.upper())


def passt(gefunden, erwartet):
    g, e = buchstaben_von(gefunden), buchstaben_von(erwartet)
    if not g or not e:
        return 0
    if e in g:
        return 1
    return difflib.SequenceMatcher(None, g, e).ratio()


def erwartet(k, seite):
    return RECHTS_TEXT if seite == "rechts" else BESCHRIFTUNG_TEXT.get(k["art"], "")


def lesen(auftraege, name):
    """auftraege: Liste (schluessel, bild, geometrie). Liefert je Schlüssel alle gelesenen Zeilen in Kartenpixeln."""
    pfade = []
    for i, (_, bild, _) in enumerate(auftraege):
        pfad = ARBEIT / f"{name}-{i}.png"
        cv2.imwrite(str(pfad), bild)
        pfade.append(str(pfad))
    aus = ARBEIT / f"{name}.json"
    subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(P / "werkzeuge/ocr_zeilen.ps1"), str(aus)] + pfade, check=True)
    gelesen = json.loads(aus.read_text(encoding="utf-8-sig"))
    if isinstance(gelesen, dict):
        gelesen = [gelesen]
    ergebnis = {}
    for (schluessel, _, (xa, ya, hs, fx, rand)), e in zip(auftraege, gelesen):
        zeilen = e.get("zeilen") or []
        if isinstance(zeilen, dict):
            zeilen = [zeilen]
        for z in zeilen:
            # gedreht + vergrößert + Rand zurück auf die Karte: x_rot -> y_karte (umgekehrt), y_rot -> x_karte
            xr, yr, b, h = ((z["x"] - rand) / fx, (z["y"] - rand) / fx, z["b"] / fx, z["h"] / fx)
            ergebnis.setdefault(schluessel, []).append((z["text"], (xa + yr, ya + hs - (xr + b), xa + yr + h, ya + hs - xr)))
    return ergebnis


def zuschnitt(img, seite, zs):
    H, W = img.shape[:2]
    (x0, x1), (y0, y1), fx, rand = zs
    xa, xb = (int(W * x0), int(W * x1)) if seite == "links" else (int(W * (1 - x1)), int(W * (1 - x0)))
    ya, yb = int(H * y0), int(H * y1)
    bild = cv2.resize(cv2.rotate(img[ya:yb, xa:xb], cv2.ROTATE_90_CLOCKWISE), None, fx=fx, fy=fx, interpolation=cv2.INTER_CUBIC)
    if rand:
        bild = cv2.copyMakeBorder(bild, rand, rand, rand, rand, cv2.BORDER_CONSTANT, value=(235, 235, 235))
    return bild, (xa, ya, yb - ya, fx, rand)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ARBEIT.mkdir(parents=True, exist_ok=True)
    t = (P / "daten/karten.js").read_text(encoding="utf-8")
    karten = json.loads(t[t.index("{"):t.rindex("}") + 1])["karten"]
    bilder = {k["id"]: cv2.imread(str(P / k["bild"]["gross"])) for k in karten}
    offen = [(k, s) for k in karten for s in ("links", "rechts") if s == "links" or k["art"] == "gluecksgott"]
    gefunden, wie = {}, {}
    for nummer, zuschnitte in ((1, DURCHGANG_1), (2, DURCHGANG_2)):
        auftraege = [((k["id"], s), *zuschnitt(bilder[k["id"]], s, zs)) for k, s in offen for zs in zuschnitte]
        if not auftraege:
            break
        zeilen = lesen(auftraege, f"durchgang{nummer}")
        for k, s in offen:
            kandidaten = [(passt(text, erwartet(k, s)), box) for text, box in zeilen.get((k["id"], s), [])]
            if kandidaten and max(kandidaten)[0] >= .6:
                # ganze Länge: bei Teilstücken (z. B. „VIR“ + „TUE“) alle passenden Zeilen vereinen
                gute = [b for q, b in kandidaten if q >= .3]
                gefunden[(k["id"], s)] = (min(b[0] for b in gute), min(b[1] for b in gute), max(b[2] for b in gute), max(b[3] for b in gute))
                wie[(k["id"], s)] = f"Texterkennung {nummer}"
        offen = [(k, s) for k, s in offen if (k["id"], s) not in gefunden]
    # 3. Bildvergleich mit dem gefundenen Schriftzug einer Geschwisterkarte
    def grau_norm(kid):
        img = bilder[kid]
        f = VERGLEICH_BREITE / img.shape[1]
        return cv2.cvtColor(cv2.resize(img, None, fx=f, fy=f, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY), f
    for k, s in list(offen):
        ziel, f_ziel = grau_norm(k["id"])
        Hz, Wz = ziel.shape
        xa, xb = (0, int(Wz * .18)) if s == "links" else (int(Wz * .82), Wz)
        bester = None
        for g in karten:
            box = gefunden.get((g["id"], s))
            if g["art"] != k["art"] or not box:
                continue
            quelle, f_q = grau_norm(g["id"])
            x0, y0, x1, y1 = (int(v * f_q) for v in box)
            vorlage = quelle[max(0, y0 - 3):y1 + 3, max(0, x0 - 3):x1 + 3]
            if vorlage.shape[0] < 10 or vorlage.shape[1] < 5 or vorlage.shape[1] >= xb - xa:
                continue
            treffer = cv2.matchTemplate(ziel[:, xa:xb], vorlage, cv2.TM_CCOEFF_NORMED)
            _, wert, _, (tx, ty) = cv2.minMaxLoc(treffer)
            if not bester or wert > bester[0]:
                bester = (wert, g["id"], (xa + tx, ty, xa + tx + vorlage.shape[1], ty + vorlage.shape[0]))
        if bester and bester[0] >= .45:
            gefunden[(k["id"], s)] = tuple(v / f_ziel for v in bester[2])
            wie[(k["id"], s)] = f"Bildvergleich mit {bester[1]} ({bester[0]:.2f})"
            offen.remove((k, s))
    ergebnis = {}
    for k in karten:
        H, W = bilder[k["id"]].shape[:2]
        e = ergebnis.setdefault(k["id"], {"links": None, "rechts": None, "wie": {}})
        for s in ("links", "rechts"):
            box = gefunden.get((k["id"], s))
            if box:
                e[s] = [round(box[0] / W, 4), round(box[1] / H, 4), round(box[2] / W, 4), round(box[3] / H, 4)]
                e["wie"][s] = wie[(k["id"], s)]
    (P / "daten/entwurf/ocr_raender.json").write_text(json.dumps(ergebnis, indent=1, ensure_ascii=False), encoding="utf-8")
    zaehl = {}
    for v in wie.values():
        zaehl[v.split(" mit ")[0].split(" (")[0]] = zaehl.get(v.split(" mit ")[0].split(" (")[0], 0) + 1
    print("gefunden:", len(gefunden), "|", zaehl)
    print("Bildvergleich:", {f"{a}:{b}": v for (a, b), v in wie.items() if v.startswith("Bild")} or "keiner")
    print("nicht gefunden:", [f"{k['id']}:{s}" for k, s in offen] or "keine")


if __name__ == "__main__":
    main()
