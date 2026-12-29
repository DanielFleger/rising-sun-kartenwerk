"""Misst die Mitte der weißen Kreise je Provinz auf bilder/brett/brett.jpg (Platz für die Kriegs-Fahne mit Nummer).

Ergebnis (16.10.2026) steht als POS.kreis in app/partie.js. Startwerte = von Hand auf dem Rasterbild abgelesen,
Feinlage = Hough-Kreis im 90×90-Ausschnitt; danach je Ausschnitt angesehen (alle 8 mittig).
Aufruf: python werkzeuge/brett_kreise_messen.py
"""
import cv2

UNGEFAEHR = {'kyushu': (148, 455), 'nagato': (603, 447), 'kyoto': (1060, 418), 'hokkaido': (1460, 300),
             'oshu': (1305, 625), 'edo': (1050, 905), 'kansai': (678, 912), 'shikoku': (243, 890)}
W = 45

bild = cv2.imread('bilder/brett/brett.jpg')
grau = cv2.medianBlur(cv2.cvtColor(bild, cv2.COLOR_BGR2GRAY), 3)
for name, (x0, y0) in UNGEFAEHR.items():
    aus = grau[y0 - W:y0 + W, x0 - W:x0 + W]
    k = cv2.HoughCircles(aus, cv2.HOUGH_GRADIENT, dp=1, minDist=60, param1=100, param2=30, minRadius=14, maxRadius=26)
    if k is None:
        print(name, 'kein Kreis gefunden')
        continue
    x, y, r = k[0][0]
    print(name, (int(x0 - W + x), int(y0 - W + y)), 'r', int(r))
