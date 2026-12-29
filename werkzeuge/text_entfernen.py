"""Entfernt den englischen Text von jeder Karte und füllt den Hintergrund passend auf.

Gefunden und entfernt werden: Titel, Münzen unter dem Titel, senkrechte Art-Zeile (links),
Einschränkung (rechts, Glücksgötter), Überschrift und Kartentext (unten).
Vorgehen je Karte (alle Grenzen gemessen, nicht geschätzt):
  1. Rahmen: von außen nach innen bis zum hellen Pergament.
  2. Schrift = dunkle, farblose Pixel; Siegpunkt-Symbole = rote Pixel; Münzen = Bronze-Pixel.
  3. Zeilen mit Schrift ergeben Titel-, Münz- und Textbereich; Spalten am Rand die Art-Zeile.
  4. Maske nur innerhalb dieser Bereiche, leicht verdickt, dann OpenCV-Inpainting (Telea).
Ausgabe: bilder/karten/sauber/<id>.jpg und daten/entwurf/layout.json (Bereiche relativ zur Kartengröße).

Aufruf: python werkzeuge/text_entfernen.py [--nur id1,id2] [--pruefen]
  --pruefen  legt je Karte Original | Maske | Ergebnis nebeneinander in pruefung/sauber/
"""
import json
import pathlib
import sys

import cv2
import numpy as np

P = pathlib.Path(__file__).resolve().parent.parent


def laufe(werte, schwelle, max_luecke):
    """Zusammenhängende Bereiche (Zeilen oder Spalten), in denen werte > schwelle, Lücken bis max_luecke verbunden."""
    an = np.where(werte > schwelle)[0]
    if not len(an):
        return []
    bereiche, start, ende = [], an[0], an[0]
    for i in an[1:]:
        if i - ende <= max_luecke:
            ende = i
        else:
            bereiche.append((start, ende)); start = ende = i
    bereiche.append((start, ende))
    return bereiche


ZWEIZEILIG_NAMEN = {"Sacred Warrior", "Sunakake-Baba"}
MUENZ_R = 0.036
VERFAHREN = cv2.INPAINT_NS if '--telea' not in sys.argv else cv2.INPAINT_TELEA
_b = cv2.imread(str(P / "bilder/karten/gross/benevolence.jpg"), cv2.IMREAD_GRAYSCALE)
_h, _w = _b.shape
MUENZ_VORLAGE = _b[int(_h * (.166 - MUENZ_R)):int(_h * (.166 + MUENZ_R)), int(_w * .5 - _h * MUENZ_R):int(_w * .5 + _h * MUENZ_R)]


def hintergrund_abweichung(bgr):
    """Wie stark weicht jeder Pixel vom Hintergrund in seiner Umgebung ab? Schrift = deutlich dunkler."""
    grau = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.int16)
    k = int(bgr.shape[1] * .06) | 1
    hg = cv2.medianBlur(grau.astype(np.uint8), k).astype(np.int16)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    h, s, v = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    dunkel = (hg - grau) > 38
    rot = ((h < 8) | (h > 170)) & (s > 110) & (v > 80)
    return dunkel, rot


BESCHRIFTUNG_DUNKEL = 70     # Grauwert: Buchstaben der Seitenbeschriftung sind fast schwarz
# Gedruckter Schriftzug am linken Rand je Art (englische Originale) und Höhe je Zeichen (gemessen 11.10.2026:
# „MONSTER“ 0,185 H / 7, „VIRTUE“ 0,152 H / 6)
BESCHRIFTUNG_TEXT = {"monster": "MONSTER", "gluecksgott": "MONSTER (LUCKY GOD)", "kami": "KAMI", "tugend": "VIRTUE",
                     "verbesserung": "ENHANCEMENT", "kriegs-upgrade": "WAR UPGRADE", "winter-upgrade": "WINTER UPGRADE"}
JE_ZEICHEN = .026


def buchstaben(bgr):
    """Fast schwarz ODER viel dunkler als das Pergament daneben (Ryujin-Scan ist heller; rötliche Bildteile
    liegen darunter: Pergament ~200, Tentakel ~150, Schrift < 110)."""
    grau = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.int16)
    hg = cv2.medianBlur(grau.astype(np.uint8), int(bgr.shape[1] * .06) | 1).astype(np.int16)
    sat = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)[..., 1]
    # Druckschrift ist schwarz und ungesättigt; dunkle farbige Kleidung (Hachiman, Raijin) zählt nicht
    return ((grau < BESCHRIFTUNG_DUNKEL) | ((hg - grau) > 70)) & ((sat < 110) | (grau < 45))


def innenrahmen(bgr):
    """Innenkante des Rahmens. Pergament = hell UND wenig gesättigt; der gelbe Kami-Rahmen ist so hell wie
    Pergament, aber stark gesättigt (gemessen 11.10.2026: Rahmen S > 100, Pergament S < 90)."""
    grau = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    sat = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)[..., 1]
    H, W = grau.shape
    pergament = ((grau > 135) & (sat < 95)).astype(np.float32)
    def erster(profil):
        for i, wert in enumerate(profil):
            if wert > .5:
                return i
        return 0
    # Ränder an den hellen Pergament-Ecken messen (oben/unten in der Mitte über dem Text, seitlich auf Titelhöhe)
    links = erster(pergament[int(H * .03):int(H * .045), : W // 3].mean(axis=0))
    rechts = W - erster(pergament[int(H * .03):int(H * .045), ::-1][:, : W // 3].mean(axis=0))
    spalten = slice(int(W * .15), int(W * .3))
    oben = erster(pergament[: H // 4, spalten].mean(axis=1))
    unten = H - erster(pergament[::-1, spalten][: H // 4].mean(axis=1))
    return links, oben, rechts, unten


def beschriftung_kaesten(karten, innen_fuer):
    """Wo der gedruckte Schriftzug am Rand steht, je Art: Mittelbild (Median) aller Karten dieser Art. Der
    Schriftzug ist auf allen gleich und bleibt dunkel, die wechselnden Bilder verblassen. Ergebnis als Anteile
    [x0, y0, x1, y1] oder None."""
    GW, GH = 400, 638
    kaesten = {}
    for art in sorted({k["art"] for k in karten}):
        gruppe = [k for k in karten if k["art"] == art]
        stapel, innen_rel = [], []
        for k in gruppe:
            b = cv2.imread(str(P / k["bild"]["gross"])); h, w = b.shape[:2]
            stapel.append(cv2.resize(cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), (GW, GH), interpolation=cv2.INTER_AREA))
            x0, y0, x1, y1 = innen_fuer(k); innen_rel.append((x0 / w, y0 / h, x1 / w, y1 / h))
        mittel = np.median(np.stack(stapel), axis=0)
        ix0, iy0, ix1, iy1 = np.median(np.array(innen_rel), axis=0)
        kaesten[art] = {}
        for seite in ("links", "rechts"):
            if seite == "rechts" and art != "gluecksgott":
                kaesten[art][seite] = None; continue
            sx0, sx1 = (ix0 + .005, ix0 + .11) if seite == "links" else (ix1 - .11, ix1 - .005)
            xa, xb, ya, yb = int(sx0 * GW), int(sx1 * GW), int(.2 * GH), int(.85 * GH)
            m = (mittel[ya:yb, xa:xb] < 110).astype(np.uint8)
            zl = m.sum(axis=1)
            # Wortabstände („WAR UPGRADE“, „MONSTER (LUCKY GOD)“) bis 3,5 % Höhe gehören noch dazu
            bloecke = [q for q in laufe(zl, 0, int(GH * .035)) if q[1] - q[0] > GH * .03]
            if not bloecke:
                kaesten[art][seite] = None; continue
            a, b = max(bloecke, key=lambda q: zl[q[0]:q[1]].sum())
            sp = np.where(m[a:b].sum(axis=0) > 0)[0]
            kaesten[art][seite] = [round((xa + sp.min()) / GW - .008, 4), round((ya + a) / GH - .008, 4),
                                   round((xa + sp.max() + 1) / GW + .008, 4), round((ya + b) / GH + .008, 4)]
    return kaesten


def untersuchen(bgr, karte, ocr, innen=None, besch=None, rand=None):
    H, W = bgr.shape[:2]
    x0, y0, x1, y1 = innen or innenrahmen(bgr)
    dunkel, rot = hintergrund_abweichung(bgr)
    oben_zeilen = [z for z in ocr if (z["y"] + z["h"] / 2) / H < .25]
    unten_zeilen = [z for z in ocr if z["y"] / H > .5 and z["b"] > W * .15]
    zweizeilig = karte["name"]["en"] in ZWEIZEILIG_NAMEN or karte["art"] in ("verbesserung", "kriegs-upgrade", "winter-upgrade")         or any(z["y"] / H > .095 for z in oben_zeilen)
    titel = (int(H * .045), int(H * (.18 if zweizeilig else .121)))
    if karte["art"] == "kami":
        titel = (int(H * .025), int(H * .095))
    # Münzen: Vorlagenvergleich mit einer echten Münze (Benevolence, Mitte 0,5/0,166, Radius 0,036 der Höhe)
    muenzen = None
    kreise = []
    if karte.get("kosten") and karte["art"] != "kami":
        r = int(round(H * MUENZ_R))
        vorlage = cv2.resize(MUENZ_VORLAGE, (2 * r, 2 * r))
        ya, yb = titel[1] - int(H * .02), titel[1] + int(H * .14)
        xa, xb = int(W * .12), int(W * .88)
        grau = cv2.cvtColor(bgr[ya:yb, xa:xb], cv2.COLOR_BGR2GRAY)
        treffer = cv2.matchTemplate(grau, vorlage, cv2.TM_CCOEFF_NORMED)
        # Reihe: beste Übereinstimmung; Plätze: mittig mit gemessenem Abstand 0,0973 der Breite, je ±2 % fein gesucht
        _, _, _, (_, my) = cv2.minMaxLoc(treffer)
        k = karte["kosten"]
        for i in range(k):
            soll = W * (.503 + (i - (k - 1) / 2) * .0973) - xa - r
            a, b = int(max(0, soll - W * .02)), int(min(treffer.shape[1] - 1, soll + W * .02))
            ya2, yb2 = max(0, my - int(H * .006)), min(treffer.shape[0], my + int(H * .006) + 1)
            fenster = treffer[ya2:yb2, a:b + 1]
            _, _, _, (fx, fy) = cv2.minMaxLoc(fenster)
            kreise.append((xa + a + fx + r, ya + ya2 + fy + r, r))
        if kreise:
            muenzen = (min(c[1] - c[2] for c in kreise), max(c[1] + c[2] for c in kreise))
    # Text: aus den erkannten Zeilen, sonst Vorlage
    oben_text = min(z["y"] for z in unten_zeilen) if unten_zeilen else int(H * .80)
    # nach oben erweitern: zeilenartige Schriftblöcke (Höhe <= 4,5 %, Lücke <= 3 %) direkt darüber
    mx0, mx1 = x0 + int((x1 - x0) * .12), x1 - int((x1 - x0) * .12)
    profil = dunkel[:, mx0:mx1].sum(axis=1)
    such_a = max(int(H * .55), oben_text - int(H * .10))
    # zeilenartig = breit (>= 35 % der Textbreite) und aus mehreren Zeichen; vorher reichte die Höhe, und Beine
    # direkt über dem Text (Koneko) zerfielen in „Zeilen“ und wurden mitgelöscht (Daniel 11.10.2026)
    def zeilenartig(a, b):
        band = dunkel[a:b, mx0:mx1].astype(np.uint8)
        spalten = np.where(band.sum(axis=0) > 0)[0]
        if not len(spalten) or spalten.max() - spalten.min() < (mx1 - mx0) * .35:
            return False
        n = cv2.connectedComponentsWithStats(band)[0] - 1
        return n >= 4
    for a, b in reversed(laufe(profil[such_a:oben_text], (mx1 - mx0) * .01, int(H * .004))):
        a, b = a + such_a, b + such_a
        if (b - a) <= H * .045 and oben_text - b <= H * .03 and zeilenartig(a, b):
            oben_text = a
        else:
            break
    text = (oben_text - int(H * .012), y1 - int(H * .004))
    # Senkrechte Beschriftungen: Kasten aus dem Mittelbild der Art (beschriftung_kaesten); vorher eigene Suche je
    # Karte, die graue Bildlinien (Strahlen, Wolken) mitnahm und einen Streifen über 45–74 % der Höhe verschmierte
    # Feinsuche je Karte (Scans sind unterschiedlich verschoben): schmale Buchstabenspalte im groben Kasten,
    # darin das dichteste Fenster in Länge des Schriftzugs – so bleiben Bildteile daneben unberührt
    tief = buchstaben(bgr)
    ya_frei, yb_frei = (muenzen or titel)[1] + 4, text[0] - 4
    def kasten(rel, laenge):
        if not rel:
            return None
        gx0, gy0, gx1, gy1 = int(rel[0] * W), int(rel[1] * H), int(rel[2] * W), int(rel[3] * H)
        mitte = (gy0 + gy1) // 2
        laenge = int(laenge or (gy1 - gy0))
        weit = H if karte["art"] == "kami" else int(H * .15)    # Kami tragen den Schriftzug unterschiedlich hoch
        sa, sb = max(ya_frei, mitte - laenge // 2 - weit), min(yb_frei, mitte + laenge // 2 + weit)
        if sb - sa < laenge:
            sa, sb = max(0, mitte - laenge), min(H, mitte + laenge)
        sp = tief[sa:sb, gx0:gx1].sum(axis=0)
        breit = min(len(sp), int(W * .05))
        if breit < 3 or sp.max() == 0:
            return None
        c0 = gx0 + int(np.argmax(np.convolve(sp, np.ones(breit), "valid"))); c1 = c0 + breit
        zl = tief[sa:sb, c0:c1].sum(axis=1)
        laenge = min(laenge, len(zl))
        a = int(np.argmax(np.convolve(zl, np.ones(laenge), "valid")))
        reihen = np.where(zl[a:a + laenge] > 0)[0]
        if not len(reihen):
            return None
        pad = int(H * .006)
        return (c0 - pad, sa + a + reihen.min() - pad, c1 + pad, sa + a + reihen.max() + 1 + pad)
    # Vorrang hat die gemessene Lage aus werkzeuge/raender_ocr.py (Texterkennung bzw. Bildvergleich)
    def aus_messung(rel):
        px, py = int(W * .006), int(H * .008)
        return (int(rel[0] * W) - px, int(rel[1] * H) - py, int(rel[2] * W) + px, int(rel[3] * H) + py)
    text_links = BESCHRIFTUNG_TEXT.get(karte["art"], "")
    rand = rand or {}
    links = aus_messung(rand["links"]) if rand.get("links") else         kasten((besch or {}).get("links"), (len(text_links) * JE_ZEICHEN + .01) * H if text_links else None)
    rechts = aus_messung(rand["rechts"]) if rand.get("rechts") else kasten((besch or {}).get("rechts"), None)
    if karte["art"] != "gluecksgott":
        rechts = None
    return {"innen": (x0, y0, x1, y1), "titel": titel, "muenzen": muenzen, "kreise": kreise, "text": text,
            "links": links, "rechts": rechts, "zweizeilig": zweizeilig}


def bereinigen(bgr, lage):
    H, W = bgr.shape[:2]
    dunkel, rot = hintergrund_abweichung(bgr)
    x0, y0, x1, y1 = lage["innen"]
    schrift = dunkel | rot
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    sehr_dunkel = (hsv[..., 2] < 125) & (hsv[..., 1] < 140)

    def flaeche(teil, xa, ya, xb, yb):
        m = np.zeros((H, W), np.uint8)
        ya, yb, xa, xb = max(0, ya), min(H, yb), max(0, xa), min(W, xb)
        m[ya:yb, xa:xb][teil[ya:yb, xa:xb]] = 255
        return m

    # Unten: Überschrift und Kartentext; am Rand: senkrechte Beschriftungen
    grau16 = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.int16)
    hg_k = cv2.medianBlur(grau16.astype(np.uint8), int(W * .06) | 1).astype(np.int16)
    symbol = ((hsv[..., 0] >= 8) & (hsv[..., 0] <= 30) & (hsv[..., 1] > 55) & (hsv[..., 2] < 190))   # Münz-Symbole im Text
    text_schrift = ((hg_k - grau16) > 26) | rot | symbol
    m_text = flaeche(text_schrift, x0 + int(W * .02), lage["text"][0], x1 - int(W * .02), lage["text"][1])
    tief = buchstaben(bgr)
    for s in ("links", "rechts"):
        if lage[s]:
            xa, ya, xb, yb = lage[s]
            m_text |= flaeche(tief, xa - 2, ya - 3, xb + 2, yb + 3)
    k = max(3, int(W * .011))
    m_text = cv2.dilate(m_text, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))

    # Oben: Titel (großer Hintergrund-Vergleich, auch halbdunkle Ränder) und Münzen
    grau = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.int16)
    hg_gross = cv2.medianBlur(grau.astype(np.uint8), int(W * .12) | 1).astype(np.int16)
    titel_schrift = ((hg_gross - grau) > 22) | sehr_dunkel | rot
    ta, tb = lage["titel"]
    m_kopf = flaeche(titel_schrift, x0 + int(W * .05), ta, x1 - int(W * .05), tb)
    for cx, cy, r in lage["kreise"]:
        cv2.circle(m_kopf, (cx, cy), int(r * 1.28), 255, -1)
    k2 = max(5, int(W * .012))
    m_kopf = cv2.dilate(m_kopf, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k2, k2)))

    maske = m_text | m_kopf
    # Der Rahmen ist nie Farbquelle (Daniel 11.10.2026: Rahmengelb wanderte in die Füllung): er zählt beim
    # Auffüllen als Loch und wird danach unverändert aus dem Original zurückgesetzt
    rahmen = np.full((H, W), 255, np.uint8)
    r_in = int(W * .006)
    rahmen[y0 + r_in:y1 - r_in, x0 + r_in:x1 - r_in] = 0
    sauber = cv2.inpaint(bgr, maske | rahmen, max(3, int(W * .007)), cv2.INPAINT_TELEA)

    # Kopf: ruhige Pergamentfarbe aus freien Pixeln im Karteninneren (Rahmen ausgeschlossen)
    innen = np.zeros((H, W), np.float32)
    rand = int(W * .012)
    innen[y0 + rand:y1 - rand, x0 + rand:x1 - rand] = 1
    frei = innen * (maske == 0)
    bild = bgr.astype(np.float32)
    def fuellen(sigma):
        z = cv2.GaussianBlur(bild * frei[..., None], (0, 0), sigma)
        n = cv2.GaussianBlur(frei, (0, 0), sigma)[..., None]
        return z / np.maximum(n, 1e-4), n[..., 0]
    mittel, n_mittel = fuellen(W * .018)
    gross, _ = fuellen(W * .05)
    b = np.clip((n_mittel - .12) / .3, 0, 1)[..., None]
    kopf = mittel * b + gross * (1 - b)
    fein = bild - cv2.GaussianBlur(bild, (0, 0), 2)
    sigma = float(np.std(fein[frei > 0]))
    korn = np.random.default_rng(7).normal(0, sigma * .7, (H, W)).astype(np.float32)
    kopf = kopf + korn[..., None]
    weich = cv2.GaussianBlur(m_kopf, (0, 0), 1.5).astype(np.float32)[..., None] / 255.0
    sauber = np.clip(sauber.astype(np.float32) * (1 - weich) + kopf * weich, 0, 255).astype(np.uint8)
    sauber[rahmen > 0] = bgr[rahmen > 0]
    return sauber, maske


def main():
    argv = sys.argv[1:]
    nur = set(argv[argv.index("--nur") + 1].split(",")) if "--nur" in argv else None
    pruefen = "--pruefen" in argv
    t = (P / "daten/karten.js").read_text(encoding="utf-8")
    daten = json.loads(t[t.index("{"):t.rindex("}") + 1])
    ziel = P / "bilder/karten/sauber"; ziel.mkdir(parents=True, exist_ok=True)
    pz = P / "pruefung/sauber"; pz.mkdir(parents=True, exist_ok=True)
    lp = P / "daten/entwurf/layout.json"
    layout = json.loads(lp.read_text(encoding="utf-8")) if lp.exists() else {}
    ocr = {pathlib.Path(e["datei"]).stem: e["zeilen"] or [] for e in json.loads((P / "daten/entwurf/ocr_zeilen.json").read_text(encoding="utf-8-sig"))}
    fehlt = []
    # Rahmen gegen die Geschwister prüfen: alle Karten einer Art tragen denselben gedruckten Rahmen. Weicht eine
    # Seite um mehr als 1,2 % vom Mittel der Art ab, ist es eine Fehlmessung (11.10.2026: Ryujin, Hachiman) –
    # dann gilt das Mittel der Art.
    roh = {}
    for k in daten["karten"]:
        b = cv2.imread(str(P / k["bild"]["gross"])); h, w = b.shape[:2]
        x0, y0, x1, y1 = innenrahmen(b)
        roh[k["id"]] = ([x0 / w, y0 / h, x1 / w, y1 / h], w, h)
    mitte = {art: [float(np.median([roh[k["id"]][0][i] for k in daten["karten"] if k["art"] == art])) for i in range(4)]
             for art in {k["art"] for k in daten["karten"]}}
    korrigiert = []
    def innen_fuer(k):
        werte, w, h = roh[k["id"]]
        m = mitte[k["art"]]
        fest = [m[i] if abs(werte[i] - m[i]) > .012 else werte[i] for i in range(4)]
        if fest != werte:
            korrigiert.append(k["id"] + ":" + ",".join("lorh"[i] for i in range(4) if fest[i] != werte[i]))
        return (round(fest[0] * w), round(fest[1] * h), round(fest[2] * w), round(fest[3] * h))
    besch = beschriftung_kaesten(daten["karten"], innen_fuer)
    rp = P / "daten/entwurf/ocr_raender.json"
    raender = json.loads(rp.read_text(encoding="utf-8")) if rp.exists() else {}
    if not raender:
        print("Hinweis: daten/entwurf/ocr_raender.json fehlt – erst python werkzeuge/raender_ocr.py laufen lassen")
    korrigiert[:] = sorted(set(korrigiert))
    print("Seitenbeschriftung je Art (Anteile x0,y0,x1,y1):", besch)
    for k in daten["karten"]:
        if nur and k["id"] not in nur:
            continue
        bgr = cv2.imread(str(P / k["bild"]["gross"]))
        H, W = bgr.shape[:2]
        zeilen = ocr.get(k["id"], [])
        if isinstance(zeilen, dict):
            zeilen = [zeilen]
        lage = untersuchen(bgr, k, zeilen, innen_fuer(k), besch[k["art"]], raender.get(k["id"]))
        sauber, maske = bereinigen(bgr, lage)
        cv2.imwrite(str(ziel / f"{k['id']}.jpg"), cv2.resize(sauber, (700, round(H * 700 / W)), interpolation=cv2.INTER_AREA) if W > 700 else sauber, [cv2.IMWRITE_JPEG_QUALITY, 82])
        rel = lambda bx, ax: None if bx is None else [round(v / (W if i % 2 == 0 else H), 4) for i, v in enumerate(bx)] if ax == "xy" else [round(v / H, 4) for v in bx]
        layout[k["id"]] = {"innen": rel(lage["innen"], "xy"), "titel": rel(lage["titel"], "y"), "muenzen": rel(lage["muenzen"], "y"),
                           "text": rel(lage["text"], "y"), "links": rel(lage["links"], "xy"), "rechts": rel(lage["rechts"], "xy"),
                           "kreise": [[round(cx / W, 4), round(cy / H, 4), round(r / H, 4)] for cx, cy, r in lage["kreise"]],
                           "zweizeilig": lage["zweizeilig"], "groesse": [W, H]}
        if not lage["links"]:
            fehlt.append(f"{k['id']}:art-zeile")
        if k.get("kosten") and len(lage["kreise"]) != k["kosten"]:
            fehlt.append(f"{k['id']}:muenzen {len(lage['kreise'])}/{k['kosten']}")
        if pruefen:
            rot = bgr.copy(); rot[maske > 0] = (0, 0, 255)
            cv2.imwrite(str(pz / f"{k['id']}.jpg"), np.hstack([bgr, rot, sauber]), [cv2.IMWRITE_JPEG_QUALITY, 80])
    lp.write_text(json.dumps(layout, indent=1), encoding="utf-8")
    print("bearbeitet:", len([k for k in daten["karten"] if not nur or k["id"] in nur]), "| ohne gefundenen Bereich:", fehlt or "keine")
    print("Rahmen nach Geschwistern korrigiert (l=links, o=oben, r=rechts, h=unten):", sorted(set(korrigiert)) or "keine")


if __name__ == "__main__":
    main()
