"""Zerlegt die 8 Original-Clan-Karten (bilder/clans/<id>.jpg) in Ebenen für den Clan Maker (Daniel 18.10.2026):
  bilder/clan-ebenen/<id>-wappen.png  Wappen freigestellt (nur die Pixel in Clanfarbe, Durchsicht sonst)
  bilder/clan-ebenen/<id>-grund.jpg   Innenfläche ohne Rahmen, Wappen, Titel, Motto und Rang (aufgefüllt, Wasserzeichen bleibt)
  daten/entwurf/clan_ebenen.json      Rahmenbreite, Wappen-Lage, Clanfarbe, Grundton (alles als Anteil der Kartengröße)
Gemessen (18.10.2026, Test Koi/Lotus/Libelle/Sonne): Wappen per Farbabstand < 60 zur Rahmenfarbe im Bereich 22–72 % Höhe sauber.
Aufruf: python werkzeuge/clan_ebenen.py
"""
import json, pathlib
import cv2, numpy as np

P = pathlib.Path(__file__).resolve().parent.parent
ZIEL = P / "bilder/clan-ebenen"; ZIEL.mkdir(parents=True, exist_ok=True)
IDS = ["koi", "sonne", "lotus", "schildkroete", "libelle", "fuchs", "bonsai", "mond"]
ergebnis = {}
for cid in IDS:
    im = cv2.imread(str(P / f"bilder/clans/{cid}.jpg")); h, w = im.shape[:2]
    farbe = im[h // 2, 8].astype(int)                                   # Rahmen = Clanfarbe
    nah = np.linalg.norm(im.astype(int) - farbe, axis=2) < 60
    # Rahmenbreite: von links in der Mitte, bis die Farbe wechselt (Median über mehrere Zeilen)
    breiten = []
    for y in range(int(h * .35), int(h * .65), 7):
        x = 0
        while x < w // 4 and nah[y, x]: x += 1
        breiten.append(x)
    rb = int(np.median(breiten))
    # Masken im Inneren
    wappen = np.zeros((h, w), bool); wappen[int(h * .22):int(h * .72), int(w * .12):int(w * .88)] = True
    wappen &= nah
    titel = np.zeros((h, w), bool); titel[rb:int(h * .2), rb:w - rb] = True; titel &= nah
    dunkel = im.sum(axis=2) < 260
    motto = np.zeros((h, w), bool); motto[int(h * .74):h - rb, rb:w - rb] = True; motto &= dunkel
    rang = np.zeros((h, w), bool); rang[int(h * .8):h, int(w * .72):w] = True       # Ecke unten rechts (Clanfarbe + weiße Zahl)
    # Füllmaske großzügiger als das Wappen: auch die halb gefärbten Kantenpixel (Abstand < 110) sonst bleiben Farbpünktchen
    weit = np.linalg.norm(im.astype(int) - farbe, axis=2) < 110
    innen_m = np.zeros((h, w), bool); innen_m[rb + 4:h - rb - 4, rb + 4:w - rb - 4] = True
    alles = (wappen | titel | motto | rang | (weit & innen_m)).astype(np.uint8) * 255
    alles = cv2.dilate(alles, np.ones((9, 9), np.uint8))
    r2 = rb + 4                                                          # 4 px mehr weg: Farbsaum des Rahmens
    # Rahmen vor dem Auffüllen in Grundton tauchen – sonst zieht das Auffüllen Clanfarbe in Ecken und Ränder
    quelle = im.copy(); creme = np.median(im[h // 3:2 * h // 3, rb + 10:rb + 40].reshape(-1, 3), axis=0).astype(np.uint8)
    quelle[~innen_m] = creme
    grund = cv2.inpaint(quelle, alles, 9, cv2.INPAINT_TELEA)[r2:h - r2, r2:w - r2]
    cv2.imwrite(str(ZIEL / f"{cid}-grund.jpg"), grund, [cv2.IMWRITE_JPEG_QUALITY, 88])
    # Wappen: Clanfarbe mit weicher Kante, auf seinen Rahmen zugeschnitten
    a = cv2.GaussianBlur(wappen.astype(np.uint8) * 255, (3, 3), 0)
    x, y, bw, bh = cv2.boundingRect(wappen.astype(np.uint8))
    rgba = np.dstack([np.full((h, w, 3), farbe, np.uint8), a])[y:y + bh, x:x + bw]
    cv2.imwrite(str(ZIEL / f"{cid}-wappen.png"), rgba)
    innen = im[rb:h - rb, rb:w - rb][~(alles[rb:h - rb, rb:w - rb] > 0)]
    ton = np.median(innen.reshape(-1, 3), axis=0).astype(int)
    hexf = lambda c: "#%02x%02x%02x" % (int(c[2]), int(c[1]), int(c[0]))
    ergebnis[cid] = {"farbe": hexf(farbe), "grundton": hexf(ton), "rahmen": round(rb / w, 4),
                     "wappen": [round(x / w, 4), round(y / h, 4), round(bw / w, 4), round(bh / h, 4)]}
    print(cid, ergebnis[cid])
(P / "daten/entwurf/clan_ebenen.json").write_text(json.dumps({"_quelle": "werkzeuge/clan_ebenen.py 18.10.2026", "clans": ergebnis}, ensure_ascii=False, indent=1), encoding="utf-8")
