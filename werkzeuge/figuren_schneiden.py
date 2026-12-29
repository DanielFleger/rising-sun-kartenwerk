"""Zerlegt jede bereinigte Karte in zwei Ebenen für den Card Maker: Figur (freigestellt) und Hintergrund (ohne Figur).

Ziel (11.10.2026): jedes Monster und jeden Hintergrund einzeln auswählen, verschieben, skalieren und drehen.

  Bunte Bilder (Monster, Kami, Glücksgötter): KI-Freisteller rembg, Modelle „u2net“ + „isnet-general-use“ vereint,
    bei Göttern und Glücksgöttern ergänzt GrabCut anschließende Teile (ERGAENZEN_ARTEN); Bildbereich bis zum unteren Innenrand
    (Daniel 11.10.2026: ja zur Installation). Verglichen an 8 schwierigen Karten: „isnet-anime“
    erkennt Raijin, Sacred Warrior, River Dragon, Feuerdrache fast gar nicht (Tusche-Hintergrund), „isnet-general-use“
    verliert Tsukuyomis weißes Gewand, „u2net“ holt alle acht. Ohne rembg: GrabCut wie folgt.
  Ersatz GrabCut:
    Hinweise: kräftig gesättigt oder sehr dunkel = wahrscheinlich Figur, blasses Pergament = wahrscheinlich
    Hintergrund (nur „wahrscheinlich“, sonst fallen weißes Haar und helle Gewänder heraus – gemessen an Raijin).
    Loch im Hintergrund: weiches Pergament aus der Umgebung plus Körnung (wie bei den Titelzeilen).
  Tusche-Bilder (Tugenden, Upgrades): Figur = dunkle Striche, Deckkraft aus der Dunkelheit; Hintergrund = Striche
    entfernt wie Schrift (Telea).

  Ergebnis: bilder/figuren/<id>.webp      Figur, auf ihren Umriss zugeschnitten, mit Durchsicht
            bilder/hintergruende/<id>.jpg Karte ohne Figur (700 px breit)
            daten/entwurf/figuren.json    je Karte: Kasten der Figur (Anteile), Verfahren, Flächenanteil
            pruefung/freistellen/alle.jpg Prüfblatt: Original | Figur auf Karo | Hintergrund

Aufruf: python werkzeuge/figuren_schneiden.py [--nur id,id]
"""
import json
import pathlib
import sys

import cv2
import numpy as np

P = pathlib.Path(__file__).resolve().parent.parent
BUNT = {"monster", "kami", "gluecksgott"}
# GrabCut-Ergänzung je Art, im Bild an allen 36 bunten Karten geprüft (11.10.2026): bei Göttern holt sie, was nach
# Daniel zur Figur gehört (Amaterasus Sonnenkranz und Gewand, Hachimans Scheibe, Fujins Tücher), bei Glücksgöttern
# Hoteis Sack und Ebisus Fisch. Bei Monstern nähme sie fast überall Hintergrund mit (blassroter Pinselzug hinter dem
# Kopf, graues Tusche-Muster – bei Koneko nur 12 % rötlich, eine Farbregel trennt das nicht) – dort aus.
ERGAENZEN_ARTEN = {"kami", "gluecksgott"}


def bildbereich(lage, h, w):
    I = lage["innen"]
    oben = max(lage["titel"][1], (lage["muenzen"] or [0, 0])[1]) - .015
    return int(I[0] * w) + 3, int(oben * h), int(I[2] * w) - 3, int(lage["text"][0] * h) + int(h * .015)


def pergament_fuellen(bild, loch, W, innen):
    """innen = Innenkante des Rahmens in Pixeln: der Rahmen ist nie Farbquelle und bleibt unverändert."""
    x0, y0, x1, y1 = innen
    r = int(W * .012)
    drin = np.zeros(loch.shape, np.float32)
    drin[y0 + r:y1 - r, x0 + r:x1 - r] = 1
    frei = (loch == 0).astype(np.float32) * drin
    b = bild.astype(np.float32)
    def f(sig):
        z = cv2.GaussianBlur(b * frei[..., None], (0, 0), sig)
        n = cv2.GaussianBlur(frei, (0, 0), sig)[..., None]
        return z / np.maximum(n, 1e-4), n[..., 0]
    m, nm = f(W * .03)
    g, _ = f(W * .09)
    k = np.clip((nm - .1) / .3, 0, 1)[..., None]
    fuell = m * k + g * (1 - k)
    fein = b - cv2.GaussianBlur(b, (0, 0), 2)
    sigma = float(np.std(fein[frei > 0])) if (frei > 0).any() else 4.0
    fuell += np.random.default_rng(5).normal(0, sigma * .8, b.shape[:2]).astype(np.float32)[..., None]
    weich = cv2.GaussianBlur(loch.astype(np.float32), (0, 0), W * .01)[..., None]
    aus = np.clip(b * (1 - weich) + fuell * weich, 0, 255).astype(np.uint8)
    rahmen = np.ones(loch.shape, bool)
    rahmen[y0:y1, x0:x1] = False
    aus[rahmen] = bild[rahmen]
    return aus


_KI = None


def ki_sitzung():
    """Zwei Modelle: u2net (holt Weißes wie Tsukuyomis Gewand) und isnet-general-use (mehr von Fujins Tüchern)."""
    global _KI
    if _KI is None:
        try:
            from rembg import new_session
            _KI = [new_session("u2net"), new_session("isnet-general-use")]
        except Exception as fehler:          # rembg fehlt: GrabCut
            print("Hinweis: KI-Freisteller nicht verfügbar –", fehler)
            _KI = False
    return _KI


def ki(s, bereich, innen, ergaenzen=False):
    from PIL import Image
    from rembg import remove
    h, w = s.shape[:2]
    # Bildbereich bis zum unteren Innenrand: Füße und Schwänze ragen in den (schon bereinigten) Textbereich
    x0, y0, x1, _ = bereich
    y1 = innen[3] - 3
    stueck = Image.fromarray(cv2.cvtColor(s[y0:y1, x0:x1], cv2.COLOR_BGR2RGB))
    m = np.max([np.array(remove(stueck, session=sz, only_mask=True), np.float32) / 255 for sz in ki_sitzung()], axis=0)
    sicher = np.zeros((h, w), np.float32)
    sicher[y0:y1, x0:x1] = np.clip((m - .15) / .45, 0, 1)          # Ränder fester: nichts wirkt halbdurchsichtig
    if not ergaenzen:
        loch = cv2.dilate((sicher > .2).astype(np.uint8), np.ones((21, 21), np.uint8))
        return sicher, pergament_fuellen(s, loch, w, innen)
    # GrabCut ergänzt von der sicheren Figur aus zusammenhängende Teile (Fujins Tücher am Kartenrand)
    hsv = cv2.cvtColor(s, cv2.COLOR_BGR2HSV)
    maske = np.full((h, w), cv2.GC_BGD, np.uint8)
    maske[y0:y1, x0:x1] = cv2.GC_PR_BGD
    bunt_ = np.zeros((h, w), bool); bunt_[y0:y1, x0:x1] = ((hsv[..., 1] > 120) & (hsv[..., 2] < 225))[y0:y1, x0:x1]
    maske[bunt_] = cv2.GC_PR_FGD
    maske[sicher > .3] = cv2.GC_PR_FGD
    maske[sicher > .8] = cv2.GC_FGD
    try:
        cv2.grabCut(s, maske, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
        gc = ((maske == cv2.GC_FGD) | (maske == cv2.GC_PR_FGD)).astype(np.uint8)
        # nur Teile, die an die sichere Figur anschließen
        n, lab = cv2.connectedComponents(gc)
        dran = set(np.unique(lab[(sicher > .5) & (gc > 0)])) - {0}
        gc = np.isin(lab, list(dran)).astype(np.float32)
        gc = cv2.GaussianBlur(gc, (0, 0), 1.0)
    except cv2.error:
        gc = np.zeros((h, w), np.float32)
    alpha = np.maximum(sicher, gc)
    loch = cv2.dilate((alpha > .2).astype(np.uint8), np.ones((21, 21), np.uint8))
    return alpha, pergament_fuellen(s, loch, w, innen)


def bunt(s, bereich, innen):
    h, w = s.shape[:2]
    x0, y0, x1, y1 = bereich
    hsv = cv2.cvtColor(s, cv2.COLOR_BGR2HSV)
    g = cv2.cvtColor(s, cv2.COLOR_BGR2GRAY)
    feld = np.zeros((h, w), bool)
    feld[y0:y1, x0:x1] = True
    maske = np.full((h, w), cv2.GC_BGD, np.uint8)
    maske[feld] = cv2.GC_PR_BGD
    vorne = ((hsv[..., 1] > 120) & (hsv[..., 2] < 225)) | (g < 70)       # blasse rote Pinselzeichen nicht
    vorne = cv2.morphologyEx(vorne.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)).astype(bool)
    maske[vorne & feld] = cv2.GC_PR_FGD
    maske[cv2.erode(vorne.astype(np.uint8), np.ones((11, 11), np.uint8)).astype(bool) & feld] = cv2.GC_FGD
    bgd, fgd = np.zeros((1, 65)), np.zeros((1, 65))
    cv2.grabCut(s, maske, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
    fg = ((maske == cv2.GC_FGD) | (maske == cv2.GC_PR_FGD)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg)
    keep = np.zeros_like(fg)
    if n > 1:
        groesste = 1 + int(np.argmax(st[1:, 4]))
        for i in range(1, n):
            if st[i, 4] > st[groesste, 4] * .03:
                keep[lab == i] = 1
    keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    umriss, _ = cv2.findContours(keep, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    voll = np.zeros_like(keep)
    cv2.drawContours(voll, umriss, -1, 1, -1)                               # Löcher in der Figur schließen
    alpha = cv2.GaussianBlur(voll.astype(np.float32), (0, 0), 1.0)
    hintergrund = pergament_fuellen(s, cv2.dilate(voll, np.ones((21, 21), np.uint8)), w, innen)
    return alpha, hintergrund


def tusche(s, bereich, innen):
    h, w = s.shape[:2]
    x0, y0, x1, y1 = bereich
    g = cv2.cvtColor(s, cv2.COLOR_BGR2GRAY).astype(np.float32)
    # Pergament daneben: morphologisches Schließen mit großem Kreis blendet auch dicke Kanji-Striche ganz aus
    # (vorher Median über 8 % der Breite – schmaler als ein Kanji-Strich, nur die Ränder kamen mit)
    k = int(w * .14) | 1
    hg = cv2.GaussianBlur(cv2.morphologyEx(g.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))).astype(np.float32), (0, 0), w * .01)
    dunkel = np.zeros((h, w), np.float32)
    dunkel[y0:y1, x0:x1] = np.clip((hg - g - 45) / 70, 0, 1)[y0:y1, x0:x1]    # graue Hintergrundmuster bleiben
    n, lab, st, _ = cv2.connectedComponentsWithStats((dunkel > .3).astype(np.uint8))
    keep = np.zeros((h, w), np.uint8)
    for i in range(1, n):
        if st[i, 4] > 40:
            keep[lab == i] = 1
    alpha = dunkel * cv2.dilate(keep, np.ones((5, 5), np.uint8))
    loch = cv2.dilate((alpha > .08).astype(np.uint8), np.ones((9, 9), np.uint8))
    hintergrund = pergament_fuellen(s, loch, w, innen)                      # dicke Striche: Pergament statt Schlieren
    return alpha, hintergrund


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    argv = sys.argv[1:]
    nur = set(argv[argv.index("--nur") + 1].split(",")) if "--nur" in argv else None
    t = (P / "daten/karten.js").read_text(encoding="utf-8")
    karten = json.loads(t[t.index("{"):t.rindex("}") + 1])["karten"]
    lage = json.loads((P / "daten/entwurf/layout.json").read_text(encoding="utf-8"))
    ziel_f, ziel_h = P / "bilder/figuren", P / "bilder/hintergruende"
    ziel_f.mkdir(parents=True, exist_ok=True); ziel_h.mkdir(parents=True, exist_ok=True)
    (P / "pruefung/freistellen").mkdir(parents=True, exist_ok=True)
    jp = P / "daten/entwurf/figuren.json"
    info = json.loads(jp.read_text(encoding="utf-8")) if jp.exists() else {}
    blatt = []
    for k in karten:
        if nur and k["id"] not in nur:
            continue
        s = cv2.imread(str(P / k["bild"]["sauber"]))
        h, w = s.shape[:2]
        bereich = bildbereich(lage[k["id"]], h, w)
        verfahren = ("ki" if ki_sitzung() else "grabcut") if k["art"] in BUNT else "tusche"
        I = lage[k["id"]]["innen"]
        innen = (int(I[0] * w), int(I[1] * h), int(I[2] * w), int(I[3] * h))
        if verfahren == "ki":
            alpha, hintergrund = ki(s, bereich, innen, k["art"] in ERGAENZEN_ARTEN)
        else:
            alpha, hintergrund = {"grabcut": bunt, "tusche": tusche}[verfahren](s, bereich, innen)
        ys, xs = np.where(alpha > .05)
        if not len(xs):
            info[k["id"]] = None
            continue
        rand = 4
        bx0, by0 = max(0, xs.min() - rand), max(0, ys.min() - rand)
        bx1, by1 = min(w, xs.max() + 1 + rand), min(h, ys.max() + 1 + rand)
        figur = np.dstack([s, (alpha * 255).astype(np.uint8)])[by0:by1, bx0:bx1]
        cv2.imwrite(str(ziel_f / f"{k['id']}.webp"), figur, [cv2.IMWRITE_WEBP_QUALITY, 88])
        cv2.imwrite(str(ziel_h / f"{k['id']}.jpg"), hintergrund, [cv2.IMWRITE_JPEG_QUALITY, 84])
        info[k["id"]] = {"box": [round(bx0 / w, 4), round(by0 / h, 4), round(bx1 / w, 4), round(by1 / h, 4)],
                         "verfahren": verfahren, "anteil": round(float((alpha > .5).mean()), 4)}
        karo = ((np.indices((h, w)).sum(axis=0) // 16) % 2 * 50 + 170).astype(np.uint8)[..., None].repeat(3, 2)
        frei = (s * alpha[..., None] + karo * (1 - alpha[..., None])).astype(np.uint8)
        blatt.append(np.hstack([cv2.resize(x, (90, 144), interpolation=cv2.INTER_AREA) for x in (s, frei, hintergrund)]))
    jp.write_text(json.dumps(info, indent=1), encoding="utf-8")
    if blatt:
        je = 5
        zeilen = []
        for i in range(0, len(blatt), je):
            reihe = blatt[i:i + je] + [np.full_like(blatt[0], 255)] * (je - len(blatt[i:i + je]))
            zeilen.append(np.hstack([np.pad(x, ((2, 2), (4, 4), (0, 0)), constant_values=255) for x in reihe]))
        cv2.imwrite(str(P / "pruefung/freistellen/alle.jpg"), np.vstack(zeilen), [cv2.IMWRITE_JPEG_QUALITY, 85])
    print("zerlegt:", len(blatt), "| Verfahren:", {v: sum(1 for x in info.values() if x and x["verfahren"] == v) for v in ("ki", "grabcut", "tusche")})


if __name__ == "__main__":
    main()
