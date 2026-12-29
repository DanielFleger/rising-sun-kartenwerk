"""Baut den Datenbestand fuer die Seite: daten/karten.js und die Kartenbilder.

Quellen:
  daten/entwurf/abschrift.json     Name, Art, Kosten, Text je Platz (von den Scans abgelesen)
  daten/entwurf/tts-karten.json    Anzahl und Jahreszeit je Platz (aus Simulator + Rueckseiten)
  daten/entwurf/fotos-2026-10-11.json  Gluecksgoetter (nur als Foto von Daniel vorhanden)
  daten/entwurf/schlagworte.json   Handkorrekturen der Schlagworte (gehen vor die Automatik)
Ausgabe:
  daten/karten.js                  window.RS_DATEN = { boxen, sets, karten }
  bilder/karten/gross/<id>.jpg, bilder/karten/klein/<id>.jpg

Zwei Ebenen (Frage-Agent 11.10.2026): eine KARTE je Name, darin eine Liste VORKOMMEN
(Box, Set, Jahreszeit, Anzahl). Gleicher Name mit anderem Text = Abbruch.

Aufruf (aus dem Projektordner): python werkzeuge/daten_bauen.py
"""
import json

import numpy as np
import pathlib
import re
import sys

from PIL import Image

P = pathlib.Path(__file__).resolve().parent.parent

BOXEN = [
    {"id": "grundspiel-1", "name": "Grundspiel", "auflage": 1, "art": "grundspiel"},
    {"id": "dynasty-invasion", "name": "Dynasty Invasion", "auflage": 1, "art": "erweiterung"},
    {"id": "kami-unbound", "name": "Kami Unbound", "auflage": 1, "art": "erweiterung"},
    {"id": "monster-pack", "name": "Monster Pack", "auflage": 1, "art": "erweiterung"},
    {"id": "daimyo-box", "name": "Daimyo Box (Kickstarter)", "auflage": 1, "art": "erweiterung"},
    {"id": "promo-1", "name": "Promo 1", "auflage": 1, "art": "promo"},
    {"id": "tower", "name": "Tower-Set (Dice Tower)", "auflage": 1, "art": "promo"},
]
SETS = [
    {"id": "grund", "name": "Grundkarten", "box": "grundspiel-1"},
    {"id": "torbogen", "name": "Torbogen (Archway)", "box": "grundspiel-1"},
    {"id": "reiter", "name": "Reiter (Horseman)", "box": "grundspiel-1"},
    {"id": "teekanne", "name": "Teekanne (Teapot)", "box": "grundspiel-1"},
    {"id": "dynasty", "name": "Dynastie (Schiff)", "box": "dynasty-invasion"},
    {"id": "mountain", "name": "Berg (Mountain)", "box": "daimyo-box"},
]
BOGEN_SET = {"11": "grund", "12": "torbogen", "13": "reiter", "14": "teekanne", "15": "dynasty", "16": "mountain"}
GRUND_MONSTER = {"Komainu", "Oni of Skulls", "Yurei", "River Dragon"}
MONSTER_BOX = {
    "Oni of Plagues": ["monster-pack"], "Fire Dragon": ["monster-pack"], "Jinmenju": ["monster-pack"],
    "Jorōgumo": ["monster-pack"],
    "Sacred Warrior": ["daimyo-box", "promo-1"], "Phoenix": ["daimyo-box", "promo-1"], "Nure-Onna": ["daimyo-box", "promo-1"],
}
# Gluecksgoetter: Scan aus Simulator-Fassung 1317188024 (Bogen 8, 4x2), Platz je Karte am Bild
# geprueft (11.10.2026). Daniels Fotos bleiben als Gegenprobe in bilder/fotos-daniel/.
GLUECK_BOGEN = "quellen/tts-mod/2026-10-11/boegen/gluecksgoetter_1317188024_face.jpg"
GLUECK_PLATZ = {"Daikokuten": 0, "Fukurokuju": 1, "Jurōjin": 2, "Bishamon": 3, "Hotei": 4, "Benten": 5, "Ebisu": 6}


def kennung(name):
    t = name.lower().replace("ō", "o").replace("ū", "u")
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def schlagworte(k):
    """Vorschlag aus dem Kartentext. Wird durch schlagworte.json uebersteuert."""
    t, u = k["text"], (k.get("ueberschrift") or "")
    bringt, wann = set(), set()
    if "{SP}" in t: bringt.add("siegpunkte")
    if "{M}" in t or "Coins" in t: bringt.add("muenzen")
    if "{R}" in t or "Ronin" in t: bringt.add("ronin")
    if re.search(r"gain Honor|Gain Honor", t): bringt.add("ehre")
    if "lose Honor" in t: bringt.add("ehre-minus")
    if "Force" in t or "Daimyo has" in t: bringt.add("staerke")
    if re.search(r"\bkill", t, re.I): bringt.add("toeten")
    if re.search(r"Summon \d|extra (Bushi|Shinto)|Summon a figure", t): bringt.add("figuren")
    if "Stronghold" in t: bringt.add("festung")
    if re.search(r"[Hh]ostage", t): bringt.add("geiseln")
    if re.search(r"\bMove\b|cross", t): bringt.add("bewegen")
    if "Betray" in t: bringt.add("verrat")
    if "Shinto" in t or "Shrine" in t: bringt.add("shinto")
    if "Ally" in t: bringt.add("buendnis")
    if "END OF THE GAME" in u: wann.add("spielende")
    if "START OF WAR" in u.upper() or "start of this Battle" in t or "Before resolving War" in t or "Start of the War" in t: wann.add("kriegsphase-start")
    if "DURING WAR" in u or "War Province token" in t or "Battle" in t: wann.add("kriegsphase")
    if "After you Summon" in t or "Summon a Monster" in t: wann.add("beim-beschwoeren")
    if "Recruit Mandate" in t: wann.add("rekrutieren")
    if "Harvest" in t: wann.add("ernte")
    if "Marshal" in t: wann.add("marschieren")
    if "Kami Turn" in t: wann.add("kami-zug")
    if "enters a Province" in t: wann.add("beim-betreten")
    if "is killed" in t or "would kill" in t or "you kill" in t: wann.add("beim-toeten")
    if "start of Summer and Autumn" in t: wann.add("jahreszeit-start")
    if "spend" in t or "acquire" in t: wann.add("beim-kartenkauf")
    if not wann: wann.add("dauerhaft")
    return sorted(bringt), sorted(wann)


def bild_ablegen(quelle_bild, kid):
    gross = P / "bilder/karten/gross"; klein = P / "bilder/karten/klein"
    gross.mkdir(parents=True, exist_ok=True); klein.mkdir(parents=True, exist_ok=True)
    quelle_bild.save(gross / f"{kid}.jpg", quality=90)
    k = quelle_bild.copy(); k.thumbnail((320, 10000)); k.save(klein / f"{kid}.jpg", quality=85)
    return {"gross": f"bilder/karten/gross/{kid}.jpg", "klein": f"bilder/karten/klein/{kid}.jpg"}


def main():
    abschrift = json.loads((P / "daten/entwurf/abschrift.json").read_text(encoding="utf-8"))["karten"]
    tts = json.loads((P / "daten/entwurf/tts-karten.json").read_text(encoding="utf-8"))["plaetze"]
    fotos = json.loads((P / "daten/entwurf/fotos-2026-10-11.json").read_text(encoding="utf-8"))["karten"]
    hand_pfad = P / "daten/entwurf/schlagworte.json"
    hand = json.loads(hand_pfad.read_text(encoding="utf-8")) if hand_pfad.exists() else {}

    karten = {}
    def eintragen(name, art, kosten, ueberschrift, text, vorkommen, bild, quelle):
        kid = kennung(name)
        if kid in karten:
            alt = karten[kid]
            if alt["text"]["en"] != text or alt["kosten"] != kosten:
                sys.exit(f"ABBRUCH: '{name}' hat verschiedene Texte oder Kosten in zwei Quellen")
            alt["vorkommen"].extend(vorkommen)
            return
        karten[kid] = {"id": kid, "name": {"en": name, "de": ""}, "art": art, "kosten": kosten,
                       "ueberschrift": ueberschrift, "text": {"en": text, "de": ""},
                       "vorkommen": list(vorkommen), "bild": bild, "quelle": quelle}

    for schluessel in sorted(abschrift, key=lambda s: (s.split("-")[0], int(s.split("-")[1]))):
        a = abschrift[schluessel]
        bogen = schluessel.split("-")[0]
        if a["art"] == "clan-karte":
            continue                                   # Clans kommen in clans.js
        t = tts[schluessel]
        if bogen in BOGEN_SET:
            vk = [{"box": next(s["box"] for s in SETS if s["id"] == BOGEN_SET[bogen]), "set": BOGEN_SET[bogen],
                   "jahreszeit": t["jahreszeit"], "anzahl": t["anzahl"]}]
            if bogen == "11" and a["name"] in GRUND_MONSTER:
                pass
        elif bogen == "18":
            vk = [{"box": b, "set": None, "jahreszeit": t["jahreszeit"], "anzahl": 1}
                  for b in MONSTER_BOX.get(a["name"], ["daimyo-box"])]
        elif bogen == "00":
            vk = [{"box": "kami-unbound", "set": None, "jahreszeit": None, "anzahl": 1}]
        else:
            sys.exit(f"ABBRUCH: unbekannter Bogen {bogen}")
        kid = kennung(a["name"])
        bild = karten[kid]["bild"] if kid in karten else bild_ablegen(Image.open(P / f"bilder/schnitt/{schluessel}.jpg"), kid)
        eintragen(a["name"], a["art"], a["kosten"], a.get("ueberschrift"), a["text"], vk, bild,
                  "Scan Simulator-Fassung 2164327969, Bogen " + schluessel)

    for f in fotos:
        if f["art"] != "gluecksgott":
            continue
        bogen = Image.open(P / GLUECK_BOGEN).convert("RGB")
        bw, bh = bogen.width / 4, bogen.height / 2
        zeile, spalte = divmod(GLUECK_PLATZ[f["name_en"]], 4)
        schnitt = bogen.crop((round(spalte * bw), round(zeile * bh), round((spalte + 1) * bw), round((zeile + 1) * bh)))
        bild = bild_ablegen(schnitt, kennung(f["name_en"]))
        eintragen(f["name_en"], "gluecksgott", f["kosten"], None, f["text_en"],
                  [{"box": "dynasty-invasion", "set": None, "jahreszeit": None, "anzahl": 1}], bild,
                  "Scan Simulator-Fassung 1317188024, Bogen 8 (Text gegen Foto Daniel 11.10.2026 geprüft)")
        karten[kennung(f["name_en"])]["nur_fuer"] = "dynastie-clans"

    for k in karten.values():
        b, w = schlagworte({"text": k["text"]["en"], "ueberschrift": k["ueberschrift"]})
        h = hand.get("korrekturen", {}).get(k["id"], {})
        k["tags"] = {"bringt": h.get("bringt", b), "wann": h.get("wann", w),
                     "geprueft": hand.get("_durchgesehen_am")}

    # Deutsch (eigene Uebersetzung): jede Karte braucht einen Eintrag, sonst Abbruch
    de = json.loads((P / "daten/entwurf/deutsch.json").read_text(encoding="utf-8"))
    fehlt = sorted(set(karten) - set(de["karten"]))
    zuviel = sorted(set(de["karten"]) - set(karten))
    if fehlt or zuviel:
        sys.exit(f"ABBRUCH deutsch.json: ohne Uebersetzung {fehlt} | unbekannt {zuviel}")
    for kid, k in karten.items():
        k["name"]["de"], k["text"]["de"] = de["karten"][kid]
        if k["ueberschrift"]:
            if k["ueberschrift"] not in de["ueberschriften"]:
                sys.exit(f"ABBRUCH: Ueberschrift ohne Uebersetzung: {k['ueberschrift']}")
            k["ueberschrift_de"] = de["ueberschriften"][k["ueberschrift"]]
        k["uebersetzung"] = "eigen (RSU 11.10.2026)"
        k["quelle_en"] = (k["quelle"].replace("Scan Simulator-Fassung", "Scan of simulator version").replace("Bogen", "sheet")
                          .replace("Text gegen Foto Daniel 11.10.2026 geprüft", "text checked against Daniel's photo 11.10.2026"))

    clans = json.loads((P / "daten/entwurf/clans.json").read_text(encoding="utf-8"))["clans"]
    for c in clans:
        bild = Image.open(P / f"bilder/schnitt/{c['platz']}.jpg").convert("RGB")
        ziel = P / "bilder/clans"; ziel.mkdir(parents=True, exist_ok=True)
        bild.save(ziel / f"{c['id']}.jpg", quality=90)
        c["bild"] = f"bilder/clans/{c['id']}.jpg"
        c["name_de"] = c.pop("name")
        c.update(de["clans"][c["id"]])
        c["quelle_en"] = (c["quelle"].replace("Websuche", "Web search").replace("Zusammenfassung; am Clan-Schirm prüfen", "summary; check against the clan screen")
                          .replace("offen", "open"))
        if not c.get("faehigkeit_en"):
            c["faehigkeit_en"] = "Still open – photo of the clan screen is missing."

    # Lage von Titel, Münzen, Art-Zeile und Text je Karte (gemessen von werkzeuge/text_entfernen.py)
    layout = json.loads((P / "daten/entwurf/layout.json").read_text(encoding="utf-8"))
    fp = P / "daten/entwurf/figuren.json"
    figuren = json.loads(fp.read_text(encoding="utf-8")) if fp.exists() else {}
    ocr_text = {}
    for e in json.loads((P / "daten/entwurf/ocr_zeilen.json").read_text(encoding="utf-8-sig")):
        zeilen = e["zeilen"] or []
        if isinstance(zeilen, dict):
            zeilen = [zeilen]
        ocr_text[pathlib.Path(e["datei"]).stem] = [dict(z, _W=e["breite"], _H=e["hoehe"]) for z in zeilen]
    ohne_layout = sorted(set(karten) - set(layout))
    if ohne_layout:
        sys.exit(f"ABBRUCH: ohne Layout (erst text_entfernen.py laufen lassen): {ohne_layout}")
    for kid, k in karten.items():
        lg = layout[kid]
        k["layout"] = {s: lg[s] for s in ("innen", "titel", "text", "links", "rechts", "zweizeilig")}
        k["layout"]["muenzen_y"] = lg["kreise"][0][1] if lg["kreise"] else None
        # Schriftgröße wie im Druck: Höhe der Textzeilen dieser Karte (Texterkennung), als Anteil der Kartenbreite.
        # Median der plausiblen Zeilen (4,5–10 %): Zeilen mit Symbolen sind höher, Überschriften in Großbuchstaben
        # niedriger; bei Hotei nahm die Erkennung die senkrechte Einschränkung mit (16 %) – fällt heraus.
        # Begrenzt auf 5,5–8 %; ohne brauchbare Zeile: Mittelwert im Darsteller
        hoehen = sorted(z["h"] / z["_W"] for z in ocr_text.get(kid, []) if z["y"] / z["_H"] >= lg["text"][0] - .02 and .045 <= z["h"] / z["_W"] <= .10)
        k["layout"]["zeile"] = round(min(max(float(np.median(hoehen)), .055), .08), 4) if hoehen else None
        # Ebenen für den Card Maker (werkzeuge/figuren_schneiden.py): Figur freigestellt + Hintergrund ohne Figur
        fg = figuren.get(kid)
        if fg:
            k["ebenen"] = {"figur": f"bilder/figuren/{kid}.webp", "box": fg["box"], "hintergrund": f"bilder/hintergruende/{kid}.jpg"}
        k["bild"]["sauber"] = f"bilder/karten/sauber/{kid}.jpg"
        k["bild"]["sauber_klein"] = f"bilder/karten/sauber-klein/{kid}.jpg"

    rahmen = json.loads((P / "daten/entwurf/rahmen.json").read_text(encoding="utf-8"))   # aus teile_schneiden.py
    brett = json.loads((P / "daten/entwurf/brett.json").read_text(encoding="utf-8"))   # vom Foto abgelesen (Quelle darin)
    # Heimat, Start-Ehrenrang, Einkommen je Clan (Quellen und Prüfstand in clanwerte.json)
    clanwerte = json.loads((P / "daten/entwurf/clanwerte.json").read_text(encoding="utf-8"))["clans"]
    for c in clans:
        w = clanwerte.get(c["id"], {})
        if "rang" in w: c["start"] = {"heimat": w["heimat"], "rang": w["rang"], "einkommen": w["einkommen"], "status": w["status"]}
    daten = {"stand": "2026-10-11", "boxen": BOXEN, "sets": SETS, "clans": clans, "rahmen": rahmen, "brett": brett,
             "symbole": {"{SP}": "Siegpunkt", "{M}": "Münze", "{R}": "Ronin"},
             "karten": sorted(karten.values(), key=lambda k: (k["art"], k["name"]["en"]))}
    js = "// Erzeugt von werkzeuge/daten_bauen.py - nicht von Hand aendern.\nwindow.RS_DATEN = " + \
         json.dumps(daten, ensure_ascii=False, indent=1) + ";\n"
    (P / "daten/karten.js").write_text(js, encoding="utf-8")

    # Kleine Bilder als Daten-Adressen: der Bildexport (Canvas) darf lokale Dateien bei
    # file:// nicht lesen, Daten-Adressen schon.
    import base64, io
    export = {}
    def klein_daten(pfad):
        b = Image.open(P / pfad).convert("RGB"); b.thumbnail((180, 10000))
        puffer = io.BytesIO(); b.save(puffer, "JPEG", quality=78)
        return "data:image/jpeg;base64," + base64.b64encode(puffer.getvalue()).decode()
    for k in karten.values():
        export[k["id"]] = klein_daten(k["bild"]["gross"])
    for c in clans:
        export["clan:" + c["id"]] = klein_daten(c["bild"])
    klein_ziel = P / "bilder/karten/sauber-klein"; klein_ziel.mkdir(parents=True, exist_ok=True)
    einzel = P / "daten/sauber"; einzel.mkdir(parents=True, exist_ok=True)
    # Ebenen als Daten-Adressen für den Bildexport, je Karte eine Datei (wird erst beim Export nachgeladen)
    ebenen_ziel = P / "daten/ebenen"; ebenen_ziel.mkdir(parents=True, exist_ok=True)
    for k in karten.values():
        if not k.get("ebenen"):
            continue
        fig = "data:image/webp;base64," + base64.b64encode((P / k["ebenen"]["figur"]).read_bytes()).decode()
        hg = Image.open(P / k["ebenen"]["hintergrund"]).convert("RGB"); hg.thumbnail((650, 10000))
        puffer = io.BytesIO(); hg.save(puffer, "JPEG", quality=82)
        (ebenen_ziel / f"{k['id']}.js").write_text("(window.RS_EBENEN=window.RS_EBENEN||{})[" + json.dumps(k["id"]) + "]=" +
            json.dumps({"figur": fig, "hintergrund": "data:image/jpeg;base64," + base64.b64encode(puffer.getvalue()).decode()}) + ";\n", encoding="utf-8")
    for k in karten.values():
        s = Image.open(P / k["bild"]["sauber"]).convert("RGB")
        kl = s.copy(); kl.thumbnail((360, 10000)); kl.save(klein_ziel / f"{k['id']}.jpg", quality=84)
        export["de:" + k["id"]] = klein_daten(k["bild"]["sauber"])
        # volle Größe als Skript (Card Maker speichert damit ein scharfes Bild, auch per Doppelklick)
        mittel = s.copy(); mittel.thumbnail((650, 10000))
        puffer = io.BytesIO(); mittel.save(puffer, "JPEG", quality=82)
        (einzel / f"{k['id']}.js").write_text("(window.RS_SAUBER=window.RS_SAUBER||{})[" + json.dumps(k["id"]) + "]=" +
            json.dumps("data:image/jpeg;base64," + base64.b64encode(puffer.getvalue()).decode()) + ";\n", encoding="utf-8")
    b64 = lambda pfad, typ: "data:" + typ + ";base64," + base64.b64encode((P / pfad).read_bytes()).decode()
    teile = {"muenze": b64("bilder/teile/muenze.png", "image/png"), "rahmen": {}, "leer": b64("bilder/teile/leer.jpg", "image/jpeg"),
             "symbol": {s: b64(f"bilder/teile/symbol-{s.lower()}.png", "image/png") for s in ("SP", "M", "R")}}
    for f in sorted((P / "bilder/teile").glob("rahmen-*.png")):
        teile["rahmen"][f.stem[len("rahmen-"):]] = "data:image/png;base64," + base64.b64encode(f.read_bytes()).decode()
    (P / "daten/teile.js").write_text("// Erzeugt von werkzeuge/daten_bauen.py - Muenze und Rahmen als Daten-Adressen (Bildexport).\nwindow.RS_TEILE = " +
        json.dumps(teile) + ";\n", encoding="utf-8")
    (P / "daten/bilder-export.js").write_text(
        "// Erzeugt von werkzeuge/daten_bauen.py - kleine Bilder fuer den Bildexport.\nwindow.RS_BILDER = " +
        json.dumps(export) + ";\n", encoding="utf-8")

    arten = {}
    for k in karten.values():
        arten[k["art"]] = arten.get(k["art"], 0) + 1
    exemplare = sum(v["anzahl"] for k in karten.values() for v in k["vorkommen"])
    print("Karten (verschieden):", len(karten), "| Exemplare:", exemplare, "| je Art:", arten)
    print("ohne Bild:", [k["id"] for k in karten.values() if not k.get("bild")])
    unbekannt = set(hand.get("korrekturen", {})) - set(karten)
    if unbekannt:
        sys.exit(f"ABBRUCH: Korrekturen fuer unbekannte Karten {sorted(unbekannt)}")


if __name__ == "__main__":
    main()
