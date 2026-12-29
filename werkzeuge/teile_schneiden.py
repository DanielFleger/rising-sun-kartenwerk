"""Schneidet Bausteine aus den Scans: echte Symbole aus dem Kartentext und eine leere Pergament-Karte.

  bilder/teile/symbol-sp.png  Siegpunkt (rote Sonne)  – aus Kitsune (Zeile mit sechs Sonnen)
  bilder/teile/symbol-m.png   Münze im Text           – aus Way of the Shogun („Gain ●●●“)
  bilder/teile/symbol-r.png   Ronin                   – aus Way of the Ronin („Gain ⬡⬡“)
  bilder/teile/leer.jpg       leere Karte: Median aller bereinigten Karten (Pergament, ohne Einzelbild)
  bilder/teile/muenze.png     Kostenmünze MIT dunklem Rand und Schlagschatten (Münze aus Benevolence; Rand und Schatten
                              als Median über alle Karten mit genau einer Münze, bis MUENZ_RAND × Radius)
  bilder/teile/rahmen-<art>.png  Rahmen je Kartenart: Karte dieser Art, deren Innenmaß am nächsten am Mittel der Art
                              liegt; innen durchsichtig (Innenmaß aus daten/entwurf/layout.json, nach Geschwistern geprüft)
  daten/entwurf/rahmen.json   je Art: Quelle und Innenmaß (Anteile) – zum Dehnen auf andere Vorlagen (9-Teile-Rahmen)
  pruefung/teile.jpg          alle Bausteine nebeneinander zum Ansehen
  pruefung/rahmen.jpg         alle Rahmen auf Karomuster

Aufruf: python werkzeuge/teile_schneiden.py
"""
import glob
import json
import pathlib

import cv2
import numpy as np

P = pathlib.Path(__file__).resolve().parent.parent
Z = P / "bilder/teile"


def bausteine_im_text(kid, y0, y1, nur_rot=False):
    img = cv2.imread(str(P / f"bilder/karten/gross/{kid}.jpg"))
    H, W = img.shape[:2]
    grau = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.int16)
    hg = cv2.medianBlur(grau.astype(np.uint8), int(W * .06) | 1).astype(np.int16)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    rot = ((hsv[..., 0] < 10) | (hsv[..., 0] > 165)) & (hsv[..., 1] > 90) & (hsv[..., 2] > 80)
    maske = rot if nur_rot else ((hg - grau) > 30) | rot
    band = np.zeros((H, W), np.uint8)
    band[int(H * y0):int(H * y1), int(W * .1):int(W * .9)] = maske[int(H * y0):int(H * y1), int(W * .1):int(W * .9)]
    band = cv2.morphologyEx(band.astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(band)
    teile = []
    for i in range(1, n):
        x, y, w, h, a = stats[i]
        if H * .018 < h < H * .06 and .6 < w / max(h, 1) < 2.3 and a > 40:
            teile.append((x, y, w, h))
    return img, sorted(teile)


def ausschneiden(img, box, form):
    x, y, w, h = box
    rand = max(2, int(h * .12))
    x0, y0 = max(0, x - rand), max(0, y - rand)
    stueck = img[y0:y + h + rand, x0:x + w + rand].copy()
    sh, sw = stueck.shape[:2]
    alpha = np.zeros((sh, sw), np.uint8)
    if form == "kreis":
        cv2.circle(alpha, (sw // 2, sh // 2), min(sw, sh) // 2 - 1, 255, -1, lineType=cv2.LINE_AA)
    elif form == "sechseck":
        r = min(sw, sh) / 2 - 1
        pts = np.array([[sw / 2 + r * np.cos(np.pi / 3 * k - np.pi / 2), sh / 2 + r * np.sin(np.pi / 3 * k - np.pi / 2)] for k in range(6)], np.int32)
        cv2.fillConvexPoly(alpha, pts, 255, lineType=cv2.LINE_AA)
    else:   # Sonne: alles, was deutlich vom Pergament abweicht
        grau = cv2.cvtColor(stueck, cv2.COLOR_BGR2GRAY).astype(np.int16)
        hell = int(np.percentile(grau, 90))
        alpha = np.clip((hell - grau) * 4, 0, 255).astype(np.uint8)
        alpha = cv2.GaussianBlur(alpha, (3, 3), 0)
    return np.dstack([stueck, alpha])


MUENZ_RAND = 1.45     # Ausschnitt bis 1,45 × Münzradius: dunkler Rand + Schlagschatten nach links unten
# gemessen 11.10.2026 an 22 Karten mit genau einer Münze: Abdunklung am stärksten bei 135–150° (links unten),
# reicht dort bis ~1,4 r; oben/rechts nur der dünne Rand bis ~1,1 r


def muenze_mit_schatten(lage):
    """Münze aus Benevolence, Rand und Schatten als Mittel (Median) über alle Einzelmünzen-Karten."""
    S = 60                                   # Pixel je Münzradius im Ergebnis
    N = int(2 * MUENZ_RAND * S)
    yy, xx = np.mgrid[0:N, 0:N]
    d = np.hypot(xx - N / 2 + .5, yy - N / 2 + .5) / S
    def fenster(kid):
        img = cv2.imread(str(P / f"bilder/karten/gross/{kid}.jpg"))
        H, W = img.shape[:2]
        cx, cy, r = lage[kid]["kreise"][0]
        cx, cy, r = cx * W, cy * H, r * H
        R = r * MUENZ_RAND
        stueck = cv2.getRectSubPix(img, (int(2 * R) + 2, int(2 * R) + 2), (cx, cy))
        return cv2.resize(stueck, (N, N), interpolation=cv2.INTER_AREA).astype(np.float32)
    # Abdunklung gegenüber dem Pergament daneben, je Karte, dann Median über alle Karten
    dunkel = []
    for kid in [k for k, v in lage.items() if len(v["kreise"]) == 1]:
        f = fenster(kid)
        g = cv2.cvtColor(f.astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)
        ref = np.percentile(g[(d > 1.15) & (yy < N / 2) & (xx > N / 2)], 80)    # rechts oben: Pergament ohne Schatten
        dunkel.append(np.clip((ref - g) / max(ref - 28, 1), 0, 1))
    schatten = np.median(np.stack(dunkel), axis=0)
    grund = np.median(schatten[(d > 1.35) & (yy < N / 2)])                    # Restrauschen der Bildlinien
    schatten = np.clip((schatten - grund) / (1 - grund), 0, 1)
    # Der Median verwischt die scharfe Schattenkante (Scans um 1–2 Pixel verschieden, gemessen: Original 3–26,
    # Median 40–70 Grauwert). Darum: scharfe Kante der echten Benevolence-Münze, der Median nur als Maske, wo
    # Schatten hingehört (sonst kämen z. B. Titelbuchstaben über der Münze mit)
    stueck = fenster("benevolence")
    g_b = cv2.cvtColor(stueck.astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)
    ref_b = np.percentile(g_b[(d > 1.15) & (yy < N / 2) & (xx > N / 2)], 80)
    scharf = np.clip((ref_b - g_b) / max(ref_b - 28, 1), 0, 1)
    maske = np.clip(cv2.GaussianBlur(schatten, (0, 0), S * .06) / .25, 0, 1)
    schatten = scharf * maske
    alpha = np.where(d <= .97, 1.0, schatten)
    alpha = np.where((d > .97) & (d < 1.0), np.maximum(alpha, (1.0 - d) / .03), alpha)
    alpha *= np.clip((MUENZ_RAND - d) / .08, 0, 1)                            # weich auslaufen
    ring = d > 1.0
    stueck[ring] = np.array([24, 27, 31], np.float32)                         # Schattenfarbe: dunkles Braun
    return np.dstack([stueck, alpha * 255]).astype(np.uint8)


def rahmen_schneiden(lage, karten):
    """Je Art ein Rahmenbild. Vorher von Hand geschnitten – beim Kami-Rahmen mit dem damals falschen Innenmaß
    (rechts/unten 0,995 statt ~0,96), darum schaute bei Hotei der eigene Rahmen durch (Daniel 11.10.2026)."""
    info, vorschau = {}, []
    def kanten(img, innen):
        """Jede Kante auf den Pixel genau: stärkster Übergang Rahmen -> Pergament (hell UND wenig gesättigt)
        in ±12 Pixeln um das gemessene Innenmaß; liefert verfeinertes Innenmaß und die Summe der Übergänge."""
        h, w = img.shape[:2]
        grau = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        sat = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)[..., 1]
        perg = ((grau > 135) & (sat < 95)).astype(np.float32)
        x0, y0, x1, y1 = innen[0] * w, innen[1] * h, innen[2] * w, innen[3] * h
        mitte_y, mitte_x = slice(int(h * .3), int(h * .7)), slice(int(w * .3), int(w * .7))
        linie = {"l": lambda i: perg[mitte_y, i].mean(), "r": lambda i: perg[mitte_y, w - 1 - i].mean(),
                 "o": lambda i: perg[i, mitte_x].mean(), "u": lambda i: perg[h - 1 - i, mitte_x].mean()}
        start = {"l": x0, "r": w - x1, "o": y0, "u": h - y1}
        fein, summe = {}, 0
        for s, f in linie.items():
            werte = {i: f(i) for i in range(max(3, int(start[s]) - 15), int(start[s]) + 16)}
            def sprung(i):
                return np.mean([werte.get(i + j, 0) for j in range(3)]) - np.mean([werte.get(i - j, 1) for j in range(1, 4)])
            best = max(range(max(4, int(start[s]) - 12), int(start[s]) + 13), key=sprung)
            fein[s], summe = best, summe + sprung(best)
        return [fein["l"] / w, fein["o"] / h, (w - fein["r"]) / w, (h - fein["u"]) / h], summe
    for art in sorted({k["art"] for k in karten}):
        kandidaten = []
        for k in [k for k in karten if k["art"] == art]:
            img = cv2.imread(str(P / k["bild"]["gross"]))
            H, W = img.shape[:2]
            img = cv2.resize(img, (600, round(H * 600 / W)), interpolation=cv2.INTER_AREA)
            innen_fein, guete = kanten(img, lage[k["id"]]["innen"])
            kandidaten.append((guete, k, img, innen_fein))
        guete, quelle, img, (x0, y0, x1, y1) = max(kandidaten, key=lambda q: q[0])
        h, w = img.shape[:2]
        alpha = np.full((h, w), 255, np.uint8)
        alpha[int(round(y0 * h)):int(round(y1 * h)), int(round(x0 * w)):int(round(x1 * w))] = 0
        cv2.imwrite(str(Z / f"rahmen-{art}.png"), np.dstack([img, alpha]))
        info[art] = {"quelle": quelle["id"], "innen": [round(float(v), 4) for v in (x0, y0, x1, y1)], "groesse": [w, h],
                     "kantenguete": round(float(guete), 2)}
        karo = ((np.indices((h, w)).sum(axis=0) // 20) % 2 * 60 + 150).astype(np.uint8)[..., None].repeat(3, 2)
        a = alpha[..., None] / 255.0
        vorschau.append(cv2.resize((img * a + karo * (1 - a)).astype(np.uint8), (150, 239)))
    (P / "daten/entwurf/rahmen.json").write_text(json.dumps(info, indent=1), encoding="utf-8")
    cv2.imwrite(str(P / "pruefung/rahmen.jpg"), np.hstack(vorschau))
    return info


def main():
    Z.mkdir(parents=True, exist_ok=True)
    lage = json.loads((P / "daten/entwurf/layout.json").read_text(encoding="utf-8"))
    ergebnisse = {}
    cv2.imwrite(str(Z / "muenze.png"), muenze_mit_schatten(lage))
    img, teile = bausteine_im_text("kitsune", .87, .965, nur_rot=True)
    if not teile:
        raise SystemExit("keine Sonne in Kitsune gefunden")
    ergebnisse["symbol-sp"] = ausschneiden(img, teile[0], "sonne")
    for kid, name, form in (("way-of-the-shogun", "symbol-m", "kreis"), ("way-of-the-ronin", "symbol-r", "sechseck")):
        t0 = lage[kid]["text"][0]
        img, teile = bausteine_im_text(kid, t0 + .03, .965)
        teile = [b for b in teile if abs(b[2] - b[3]) < b[3] * .35]
        if not teile:
            raise SystemExit(f"kein Symbol in {kid} gefunden")
        ergebnisse[name] = ausschneiden(img, teile[0], form)
    for name, bild in ergebnisse.items():
        cv2.imwrite(str(Z / f"{name}.png"), bild)
    # Leere Karte: Median über alle bereinigten Karten
    # nur Tusche- und Kanji-Karten (Monsterbilder färben sonst die Mitte), heller Wert (70 %) statt Mittelwert
    t = (P / "daten/karten.js").read_text(encoding="utf-8")
    karten = json.loads(t[t.index("{"):t.rindex("}") + 1])["karten"]
    stapel = []
    for k in karten:
        if k["art"] in ("verbesserung", "kriegs-upgrade", "winter-upgrade", "tugend"):
            stapel.append(cv2.resize(cv2.imread(str(P / k["bild"]["sauber"])), (350, 558), interpolation=cv2.INTER_AREA))
    leer = np.percentile(np.stack(stapel), 70, axis=0).astype(np.uint8)
    leer = cv2.resize(leer, (700, 1116), interpolation=cv2.INTER_CUBIC)
    rausch = np.random.default_rng(3).normal(0, 4, leer.shape[:2]).astype(np.float32)[..., None]
    leer = np.clip(leer.astype(np.float32) + rausch, 0, 255).astype(np.uint8)
    cv2.imwrite(str(Z / "leer.jpg"), leer, [cv2.IMWRITE_JPEG_QUALITY, 84])
    print("Rahmen:", {a: (i["quelle"], i["innen"]) for a, i in rahmen_schneiden(lage, karten).items()})
    # Prüfbild
    vorschau = [cv2.resize(cv2.cvtColor(ergebnisse[n], cv2.COLOR_BGRA2BGR), (120, 120)) for n in ("symbol-sp", "symbol-m", "symbol-r")]
    leer_k = cv2.resize(leer, (160, 255))
    leiste = np.full((255, 160 + 3 * 130, 3), 235, np.uint8)
    leiste[:, :160] = leer_k
    for i, v in enumerate(vorschau):
        leiste[60:180, 170 + i * 130:290 + i * 130] = v
    cv2.imwrite(str(P / "pruefung/teile.jpg"), leiste)
    print({n: b.shape[:2] for n, b in ergebnisse.items()}, "leer.jpg", leer.shape[:2])


if __name__ == "__main__":
    main()
