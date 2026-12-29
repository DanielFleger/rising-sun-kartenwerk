"""Liest einen Tabletop-Simulator-Spielstand (BSON) und listet Kartenbögen und Karten.

Aufruf: python -I tts_lesen.py <spielstand.bson> <ausgabe.json>
Eigener, minimaler BSON-Leser - keine fremde Bibliothek.
"""
import json
import struct
import sys


def lies_dokument(b, i):
    laenge = struct.unpack_from("<i", b, i)[0]
    ende = i + laenge - 1
    i += 4
    d = {}
    while i < ende:
        typ = b[i]
        i += 1
        j = b.index(b"\x00", i)
        name = b[i:j].decode("utf-8", "replace")
        i = j + 1
        if typ == 0x01:
            d[name] = struct.unpack_from("<d", b, i)[0]; i += 8
        elif typ == 0x02:
            n = struct.unpack_from("<i", b, i)[0]
            d[name] = b[i + 4:i + 4 + n - 1].decode("utf-8", "replace"); i += 4 + n
        elif typ in (0x03, 0x04):
            sub, i = lies_dokument(b, i)
            d[name] = list(sub.values()) if typ == 0x04 else sub
        elif typ == 0x05:
            n = struct.unpack_from("<i", b, i)[0]; i += 5 + n
            d[name] = None
        elif typ == 0x08:
            d[name] = bool(b[i]); i += 1
        elif typ == 0x0A:
            d[name] = None
        elif typ == 0x10:
            d[name] = struct.unpack_from("<i", b, i)[0]; i += 4
        elif typ in (0x09, 0x11, 0x12):
            d[name] = struct.unpack_from("<q", b, i)[0]; i += 8
        else:
            raise ValueError(f"unbekannter BSON-Typ {typ:#x} bei {i}")
    return d, ende + 1


def alle_objekte(o, pfad=""):
    if isinstance(o, dict):
        yield pfad, o
        for k, v in o.items():
            yield from alle_objekte(v, pfad + "/" + str(o.get("Nickname") or o.get("Name") or k))
    elif isinstance(o, list):
        for x in o:
            yield from alle_objekte(x, pfad)


def main():
    b = open(sys.argv[1], "rb").read()
    spiel, _ = lies_dokument(b, 0)
    boegen = {}
    karten = []
    for pfad, o in alle_objekte(spiel):
        for nr, deck in (o.get("CustomDeck") or {}).items():
            if isinstance(deck, dict) and deck.get("FaceURL"):
                boegen.setdefault(deck["FaceURL"], {
                    "face": deck["FaceURL"], "back": deck.get("BackURL"),
                    "breite": deck.get("NumWidth"), "hoehe": deck.get("NumHeight"),
                    "rueckseite_einzeln": deck.get("UniqueBack"), "deck_nummern": set()})["deck_nummern"].add(str(nr))
        if o.get("Name") in ("Card", "CardCustom") and "CardID" in o:
            karten.append({"name": o.get("Nickname", ""), "beschreibung": o.get("Description", ""),
                           "card_id": o["CardID"], "pfad": pfad})
    for v in boegen.values():
        v["deck_nummern"] = sorted(v["deck_nummern"])
    json.dump({"boegen": list(boegen.values()), "karten": karten}, open(sys.argv[2], "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print("Kartenboegen:", len(boegen), "| Kartenobjekte:", len(karten),
          "| davon mit Namen:", sum(1 for k in karten if k["name"]))


main()
