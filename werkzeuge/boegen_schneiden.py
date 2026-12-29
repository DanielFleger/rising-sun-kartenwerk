"""Schneidet die Kartenboegen der Tabletop-Simulator-Fassung in Einzelkarten.

Eingabe : <ordner>/inhalt.json              (aus dem Spielstand gelesen, werkzeuge/tts_lesen.py)
          <ordner>/boegen/NN_face.jpg, NN_back.jpg
Ausgabe : bilder/schnitt/BB-P.jpg            (Vorderseite, volle Aufloesung, nach Platz benannt)
          daten/entwurf/tts-karten.json      (je Platz: Name laut Simulator, Anzahl, Jahreszeit)

Namen aus der Simulator-Datei sind von Hand getippt und teils falsch (gemessen 11.10.2026:
3 von 9 auf Bogen 14). Massgeblich ist die Abschrift von den Karten (daten/entwurf/abschrift.json);
der Simulator-Name dient nur zum Gegenpruefen.

Die Jahreszeit steht auf der Rueckseite: Rahmen gruen = Fruehling, gelb = Sommer, rot = Herbst.

Aufruf (aus dem Projektordner): python werkzeuge/boegen_schneiden.py quellen/tts-mod/2026-10-11
"""
import collections
import colorsys
import json
import pathlib
import sys

from PIL import Image

PROJEKT = pathlib.Path(__file__).resolve().parent.parent
BOEGEN = [0, 1, 11, 12, 13, 14, 15, 16, 18]   # die abrufbaren Boegen (Stand 11.10.2026)


def jahreszeit(bild, links, oben, breite, hoehe):
    streifen = bild.crop((links + 2, oben + hoehe // 4, links + max(6, breite // 40), oben + 3 * hoehe // 4))
    px = list(streifen.get_flattened_data()) if hasattr(streifen, "get_flattened_data") else list(streifen.getdata())
    r, g, b = [sum(c) / len(px) for c in zip(*px)]
    h, s, _ = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    grad, farbe = h * 360, f"#{int(r):02x}{int(g):02x}{int(b):02x}"
    if s < 0.25:
        return None, farbe
    if 80 <= grad <= 170:
        return "fruehling", farbe
    if 35 <= grad < 80:
        return "sommer", farbe
    if grad < 25 or grad > 330:
        return "herbst", farbe
    return None, farbe


def main(ordner):
    ordner = PROJEKT / ordner
    inhalt = json.loads((ordner / "inhalt.json").read_text(encoding="utf-8"))
    deck_zu_bogen = {int(d): nr for nr, b in enumerate(inhalt["boegen"]) for d in b["deck_nummern"]}

    plaetze = collections.defaultdict(lambda: {"namen": collections.Counter(), "anzahl": 0, "stapel": set()})
    for k in inhalt["karten"]:
        deck, platz = divmod(k["card_id"], 100)
        bogen = deck_zu_bogen.get(deck)
        if bogen in BOEGEN:
            p = plaetze[(bogen, platz)]
            p["anzahl"] += 1
            p["stapel"].add(deck)
            if k["name"]:
                p["namen"][k["name"]] += 1

    ziel = PROJEKT / "bilder/schnitt"
    ziel.mkdir(parents=True, exist_ok=True)
    ergebnis = {}
    for bogen in BOEGEN:
        b = inhalt["boegen"][bogen]
        vorne = Image.open(ordner / f"boegen/{bogen:02d}_face.jpg").convert("RGB")
        hp = ordner / f"boegen/{bogen:02d}_back.jpg"
        hinten = Image.open(hp).convert("RGB") if (hp.exists() and b.get("rueckseite_einzeln")) else None
        sp, ze = int(b["breite"]), int(b["hoehe"])
        bw, bh = vorne.width / sp, vorne.height / ze
        for (bn, platz), p in sorted(plaetze.items()):
            if bn != bogen:
                continue
            zeile, spalte = divmod(platz, sp)
            karte = vorne.crop((round(spalte * bw), round(zeile * bh), round((spalte + 1) * bw), round((zeile + 1) * bh)))
            schluessel = f"{bogen:02d}-{platz}"
            karte.save(ziel / f"{schluessel}.jpg", quality=92)
            jz, farbe = None, None
            if hinten is not None:
                hb, hh = hinten.width / sp, hinten.height / ze
                jz, farbe = jahreszeit(hinten, round(spalte * hb), round(zeile * hh), round(hb), round(hh))
            ergebnis[schluessel] = {
                "bogen": bogen, "platz": platz,
                "name_simulator": p["namen"].most_common(1)[0][0] if p["namen"] else "",
                "anzahl": p["anzahl"], "stapel": sorted(p["stapel"]),
                "jahreszeit": jz, "rahmen_rueckseite": farbe, "bildgroesse": list(karte.size)}

    (PROJEKT / "daten/entwurf/tts-karten.json").write_text(
        json.dumps({"_quelle": str(ordner.relative_to(PROJEKT)).replace("\\", "/"), "plaetze": ergebnis},
                   ensure_ascii=False, indent=1), encoding="utf-8")
    je_bogen = collections.Counter(v["bogen"] for v in ergebnis.values())
    print("Plaetze:", len(ergebnis), "| Karten mit Doppelten:", sum(v["anzahl"] for v in ergebnis.values()))
    print("je Bogen:", dict(sorted(je_bogen.items())))
    print("Jahreszeit erkannt:", sum(1 for v in ergebnis.values() if v["jahreszeit"]))


if __name__ == "__main__":
    main(sys.argv[1])
