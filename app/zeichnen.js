/* Zeichnet eine Karte auf ein <canvas>: Aufbau wie in recherche/2026-10-11_kartenbild.md.
   Eine Funktion für Vorschau, Kacheln und Bildexport – was man sieht, wird gespeichert. */
(function (RS) {
  "use strict";
  const W = 819, H = 1306;              // gemessene Scangröße einer Karte
  const RAND = 30;                       // Rahmenbreite
  const bilder = {};                     // geladene Bilder je Daten-Adresse
  const kacheln = {};                    // fertige kleine Bilder je Karte

  function rundRechteck(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function muenze(ctx, x, y, r) {
    const g = ctx.createRadialGradient(x - r * .3, y - r * .3, r * .2, x, y, r);
    g.addColorStop(0, "#d7bf8c"); g.addColorStop(.6, "#a78b5c"); g.addColorStop(1, "#6b5232");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = r * .09; ctx.strokeStyle = "#4b3a22"; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * .72, 0, Math.PI * 2); ctx.lineWidth = r * .05; ctx.strokeStyle = "#6f5532"; ctx.stroke();
    ctx.fillStyle = "#3d2f1c"; const s = r * .5; ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }
  function sonne(ctx, x, y, s) {             // Siegpunkt: rote aufgehende Sonne
    ctx.save(); ctx.strokeStyle = ctx.fillStyle = "#c8372d"; ctx.lineCap = "round";
    const bx = x + s / 2, by = y + s * .72;
    ctx.beginPath(); ctx.arc(bx, by, s * .24, Math.PI, 0); ctx.fill();
    ctx.lineWidth = s * .09; ctx.beginPath(); ctx.moveTo(x + s * .08, by); ctx.lineTo(x + s * .92, by); ctx.stroke();
    ctx.lineWidth = s * .075;
    [[0, -1], [-.72, -.62], [.72, -.62], [-1, -.08], [1, -.08]].forEach(([dx, dy]) => {
      ctx.beginPath(); ctx.moveTo(bx + dx * s * .32, by + dy * s * .32); ctx.lineTo(bx + dx * s * .46, by + dy * s * .46); ctx.stroke();
    });
    ctx.restore();
  }
  function ronin(ctx, x, y, s) {
    ctx.save(); const cx = x + s / 2, cy = y + s / 2, r = s * .46;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i - Math.PI / 2; ctx[i ? "lineTo" : "moveTo"](cx + r * Math.cos(a), cy + r * Math.sin(a)); }
    ctx.closePath(); ctx.fillStyle = "#e8e1d3"; ctx.fill(); ctx.lineWidth = s * .07; ctx.strokeStyle = "#3d3a35"; ctx.stroke();
    ctx.fillStyle = "#3d3a35"; ctx.beginPath(); ctx.arc(cx, cy - s * .1, s * .1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - s * .18, cy + s * .24); ctx.quadraticCurveTo(cx, cy - s * .04, cx + s * .18, cy + s * .24); ctx.fill();
    ctx.restore();
  }
  // Echte Symbole aus den Scans, sobald geladen (RS.exportVorbereiten); sonst gezeichnete Näherung
  // Größe wie im Druck (gemessen 11.10.2026): Münze/Ronin so hoch wie die Textzeile (0,92–1,0), Sonne 0,69;
  // Bild hat 12 % Rand je Seite. Mitte auf halber Zeilenhöhe (0,25 em über der Grundlinie).
  const SYM_BREITE = { SP: 1.6, M: 1.2, R: 1.2 };
  const SYM_HOEHE = { SP: .9, M: 1.22, R: 1.22 };
  function symbolBild(name, c, x, y, s) {
    const b = (RS.symbolBild || {})[name];
    if (!b) return false;
    const h = s * SYM_HOEHE[name], w = h * b.width / b.height;
    c.drawImage(b, x + (s * SYM_BREITE[name] * 1.05 - w) / 2, y + s * .61 - h / 2, w, h);
    return true;
  }
  const SYMBOL = {
    SP: (c, x, y, s) => symbolBild("SP", c, x, y, s) || sonne(c, x, y, s),
    M: (c, x, y, s) => symbolBild("M", c, x, y, s) || muenze(c, x + s / 2, y + s / 2, s * .46),
    R: (c, x, y, s) => symbolBild("R", c, x, y, s) || ronin(c, x, y, s)
  };

  /* Text in Bausteine zerlegen: Wörter (fett oder nicht), Symbole, Leerräume */
  function bausteine(text) {
    const teile = [];
    String(text || "").split(/(\*\*.+?\*\*)/).forEach(stueck => {
      const fett = /^\*\*.+\*\*$/.test(stueck);
      const inhalt = fett ? stueck.slice(2, -2) : stueck;
      inhalt.split(/(\{SP\}|\{M\}|\{R\}|\s+)/).forEach(t => {
        if (!t) return;
        if (/^\s+$/.test(t)) teile.push({ typ: "raum" });
        else if (/^\{(SP|M|R)\}$/.test(t)) teile.push({ typ: "symbol", name: t.slice(1, -1) });
        else teile.push({ typ: "wort", text: t, fett });
      });
    });
    return teile;
  }
  function zeilenBauen(ctx, teile, breite, groesse) {
    const schrift = f => (f ? "600 " : "400 ") + groesse + "px Jost, 'Segoe UI', sans-serif";
    ctx.font = schrift(false);
    const raum = ctx.measureText(" ").width, sym = groesse * 1.08;
    const zeilen = [[]]; let x = 0;
    teile.forEach(t => {
      if (t.typ === "raum") { if (zeilen[zeilen.length - 1].length) zeilen[zeilen.length - 1].push({ typ: "raum", w: raum }); x += raum; return; }
      let w;
      if (t.typ === "symbol") w = sym * (SYM_BREITE[t.name] || 1); else { ctx.font = schrift(t.fett); w = ctx.measureText(t.text).width; }
      if (t.typ === "wort" && w > breite) {          // länger als die Zeile: in Stücke teilen wie die Seite
        let rest = t.text;
        while (rest) {
          let n = rest.length;
          while (n > 1 && ctx.measureText(rest.slice(0, n)).width > breite) n--;
          if (zeilen[zeilen.length - 1].some(z => z.typ !== "raum")) zeilen.push([]);
          zeilen[zeilen.length - 1].push({ typ: "wort", text: rest.slice(0, n), fett: t.fett, w: ctx.measureText(rest.slice(0, n)).width });
          rest = rest.slice(n);
        }
        return;
      }
      const zeile = zeilen[zeilen.length - 1];
      const belegt = zeile.reduce((s, z) => s + z.w, 0);
      if (belegt + w > breite && zeile.some(z => z.typ !== "raum")) {
        while (zeile.length && zeile[zeile.length - 1].typ === "raum") zeile.pop();
        zeilen.push([]);
      }
      zeilen[zeilen.length - 1].push(Object.assign({ w }, t));
      x = 0;
    });
    zeilen.forEach(z => { while (z.length && z[z.length - 1].typ === "raum") z.pop(); });
    return { zeilen: zeilen.filter(z => z.length), schrift };
  }

  function titelZeilen(ctx, name, breite) {
    const woerter = String(name || " ").toUpperCase().split(/\s+/);
    for (let g = 76; g >= 40; g -= 4) {
      ctx.font = g + "px Shojumaru, Jost, serif";
      const zeilen = [""];
      woerter.forEach(w => {
        const probe = zeilen[zeilen.length - 1] ? zeilen[zeilen.length - 1] + " " + w : w;
        if (ctx.measureText(probe).width <= breite || !zeilen[zeilen.length - 1]) zeilen[zeilen.length - 1] = probe;
        else zeilen.push(w);
      });
      if (zeilen.length <= 2 && zeilen.every(z => ctx.measureText(z).width <= breite)) return { zeilen, groesse: g };
    }
    return { zeilen: [String(name).toUpperCase()], groesse: 40 };
  }

  /* Schatten wie in der Seite: ohne eigene Einstellung Pergament-Schimmer am Text, keiner am Titel */
  function schattenSetzen(ctx, v, W, teil) {
    const s = v && v.schrift;
    ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; ctx.shadowBlur = 0; ctx.shadowColor = "rgba(0,0,0,0)";
    if (!s) { if (teil !== "titel") { ctx.shadowColor = "rgba(241,232,212,.95)"; ctx.shadowBlur = W * .012; } return; }
    if (s.schatten === "leuchten") { ctx.shadowColor = s.schattenFarbe; ctx.shadowBlur = W * (teil === "titel" ? .016 : .012); }
    else if (s.schatten === "schlag") {
      ctx.shadowColor = s.schattenFarbe; ctx.shadowBlur = W * .003;
      ctx.shadowOffsetX = ctx.shadowOffsetY = W * (teil === "titel" ? .007 : .004);
    }
  }
  const schriftFarbe = (v, standard) => (v && v.schrift && v.schrift.farbe) || standard;

  function senkrecht(ctx, text, x, y, schrift, farbe) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 2);
    ctx.font = schrift; ctx.fillStyle = farbe; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
    ctx.fillText(text, 0, 0); ctx.restore();
  }

  function bildLaden(daten, fertig) {
    if (!daten) return null;
    if (bilder[daten]) return bilder[daten].complete ? bilder[daten] : null;
    const img = new Image();
    img.onload = () => { Object.keys(kacheln).forEach(k => delete kacheln[k]); fertig && fertig(); };
    img.src = daten; bilder[daten] = img;
    return null;
  }

  /* e = { name, art, kosten, ueberschrift, text, bildDaten, kanji, einschraenkung } */
  function karte(canvas, e, beiBild, skala) {
    skala = skala || 1;
    const ctx = canvas.getContext("2d");
    canvas.width = Math.round(W * skala); canvas.height = Math.round(H * skala);
    ctx.setTransform(skala, 0, 0, skala, 0, 0);
    const farbe = RS.FARBE_ART[e.art] || RS.FARBE_ART.eigen;
    ctx.clearRect(0, 0, W, H);

    // Rahmen mit leichtem Verlauf
    rundRechteck(ctx, 0, 0, W, H, 34); ctx.fillStyle = farbe; ctx.fill();
    const rg = ctx.createRadialGradient(W / 2, H / 2, H * .2, W / 2, H / 2, H * .75);
    rg.addColorStop(0, "rgba(255,255,255,.10)"); rg.addColorStop(1, "rgba(0,0,0,.35)");
    ctx.fillStyle = rg; ctx.fill();

    // Pergament
    const ix = RAND, iy = RAND, iw = W - 2 * RAND, ih = H - 2 * RAND;
    rundRechteck(ctx, ix, iy, iw, ih, 14);
    const pg = ctx.createLinearGradient(0, iy, 0, iy + ih);
    pg.addColorStop(0, "#f2e9d7"); pg.addColorStop(1, "#e2d4b8");
    ctx.fillStyle = pg; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.globalAlpha = .07; ctx.fillStyle = "#c8372d";
    ctx.beginPath(); ctx.arc(W / 2, H * .42, W * .3, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = .06; ctx.strokeStyle = "#5b4a36"; ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(W * (.1 + i * .11), H * .88, 120 + i * 9, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    ctx.restore();

    // Name
    const t = titelZeilen(ctx, e.name, iw - 90);
    ctx.fillStyle = "#1d1814"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.font = t.groesse + "px Shojumaru, Jost, serif";
    let y = iy + 28 + t.groesse;
    t.zeilen.forEach((z, i) => ctx.fillText(z, W / 2, y + i * t.groesse * 1.02));
    y += (t.zeilen.length - 1) * t.groesse * 1.02;

    // Münzen
    const kosten = Math.max(0, Math.min(5, Number(e.kosten) || 0));
    if (kosten) {
      const r = 30, abstand = 62, start = W / 2 - (kosten - 1) * abstand / 2, my = y + 30 + r + 6;
      for (let i = 0; i < kosten; i++) muenze(ctx, start + i * abstand, my, r);
      y = my + r;
    }
    const bildOben = y + 24;

    // Text unten: erst messen, dann zeichnen
    const breite = iw - 110, groesse = 38, zeilenhoehe = 48;
    const tz = zeilenBauen(ctx, bausteine(e.text), breite, groesse);
    const ueHoehe = e.ueberschrift ? 44 : 0;
    const textUnten = iy + ih - 46;
    const textOben = textUnten - tz.zeilen.length * zeilenhoehe - ueHoehe;
    const bildUnten = textOben - 18;

    // Bild / Kanji / Platzhalter
    const bx = ix + 70, bw = iw - 140, bh = Math.max(80, bildUnten - bildOben);
    const img = bildLaden(e.bildDaten, beiBild);
    if (img) {
      const s = Math.max(bw / img.width, bh / img.height);
      const sw = bw / s, sh = bh / s;
      ctx.save(); rundRechteck(ctx, bx, bildOben, bw, bh, 12); ctx.clip();
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, bx, bildOben, bw, bh);
      ctx.restore();
    } else if (e.kanji) {
      const kg = Math.min(bh * .82, 380 / Math.max(1, [...e.kanji].length * .8));
      ctx.font = kg + "px 'Yuji Boku', 'Yu Mincho', serif"; ctx.fillStyle = "#151210";
      ctx.textBaseline = "middle"; ctx.fillText(e.kanji, W / 2, bildOben + bh / 2);
    } else {
      ctx.save(); ctx.strokeStyle = "rgba(20,16,12,.75)"; ctx.lineCap = "round";
      const r = Math.min(bw, bh) * .32, cx = W / 2, cy = bildOben + bh / 2;
      for (let i = 0; i < 40; i++) {
        const a0 = -0.6 + i * 0.13, a1 = a0 + 0.16;
        ctx.lineWidth = 4 + 18 * Math.sin(Math.PI * i / 40);
        ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke();
      }
      ctx.restore();
    }

    // Senkrechte Beschriftungen
    const artText = e.artText || RS.L("artKarte", e.art);
    senkrecht(ctx, artText, ix + 32, bildOben + bh / 2, "600 28px Jost, sans-serif", "#2a241e");
    if (e.einschraenkung) senkrecht(ctx, e.einschraenkung, ix + iw - 30, bildOben + bh / 2, "500 23px Jost, sans-serif", "#2a241e");

    // Überschrift und Text
    ctx.textBaseline = "alphabetic"; ctx.fillStyle = "#1d1814";
    let ty = textOben;
    if (e.ueberschrift) {
      ctx.font = "700 32px Jost, sans-serif"; ctx.textAlign = "center";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "1px";
      ctx.fillText(String(e.ueberschrift).toUpperCase(), W / 2, ty + 34);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      ty += ueHoehe;
    }
    tz.zeilen.forEach((z, i) => {
      const gesamt = z.reduce((s, b) => s + b.w, 0);
      let x = W / 2 - gesamt / 2;
      const grund = ty + (i + 1) * zeilenhoehe - 12;
      z.forEach(b => {
        if (b.typ === "wort") { ctx.font = tz.schrift(b.fett); ctx.textAlign = "left"; ctx.fillText(b.text, x, grund); }
        else if (b.typ === "symbol") SYMBOL[b.name](ctx, x + 1, grund - groesse * .86, groesse);
        x += b.w;
      });
    });
    return canvas;
  }

  /* Originalkarte mit neuem Text zeichnen (für den Bildexport). v = RS.kartenAnsicht(...),
     bilder = { grund, rahmen, muenze } (geladene Bilder aus Daten-Adressen), skala = Ausgabegröße / 819 */
  function original(canvas, v, bilder, skala) {
    skala = skala || 1;
    const ctx = canvas.getContext("2d");
    canvas.width = Math.round(W * skala); canvas.height = Math.round(H * skala);
    ctx.setTransform(skala, 0, 0, skala, 0, 0);
    const { p, g } = RS.kartenPassung(v);
    if (bilder.grund) ctx.drawImage(bilder.grund, 0, 0, W, H);
    if (v.basis.virtuell && v.kanji) {
      ctx.save(); ctx.font = (H * .3) + "px 'Yuji Boku', 'Yu Mincho', serif"; ctx.fillStyle = "#151210";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(v.kanji, W / 2, H * .45); ctx.restore();
    }
    // Ebenen: wie in der Seite – beschnitten auf das Karteninnere, füllend oder mit Lage, Größe und Drehung
    const I = v.basis.layout.innen;
    (v.ebenen || []).forEach(x => {
      const b = (bilder.ebenen || {})[x.id];
      if (!b) return;
      let w, h, cx, cy;
      if (x.fuellend) { const s = Math.max(W / b.width, H / b.height); w = b.width * s; h = b.height * s; cx = W / 2; cy = H / 2; }
      else { w = x.g * W; h = w * b.height / b.width; cx = x.x * W; cy = x.y * H; }
      ctx.save(); ctx.beginPath(); ctx.rect(I[0] * W, I[1] * H, (I[2] - I[0]) * W, (I[3] - I[1]) * H); ctx.clip();
      ctx.translate(cx, cy); ctx.rotate((x.r || 0) * Math.PI / 180); ctx.drawImage(b, -w / 2, -h / 2, w, h); ctx.restore();
    });
    if (bilder.rahmen && RS.rahmenNoetig(v)) {
      const m = RS.rahmenMasse(v);
      if (!m) ctx.drawImage(bilder.rahmen, 0, 0, W, H);
      else {                                   // 9 Teile wie border-image in der Seite (Mitte bleibt frei)
        const b = bilder.rahmen, { F, T } = m;
        const sx = [0, F[0] * b.width, F[2] * b.width, b.width], sy = [0, F[1] * b.height, F[3] * b.height, b.height];
        const dx = [0, T[0] * W, T[2] * W, W], dy = [0, T[1] * H, T[3] * H, H];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          if (i === 1 && j === 1) continue;
          ctx.drawImage(b, sx[i], sy[j], sx[i + 1] - sx[i], sy[j + 1] - sy[j], dx[i], dy[j], dx[i + 1] - dx[i], dy[j + 1] - dy[j]);
        }
      }
    }
    ctx.fillStyle = schriftFarbe(v, "#1d1814"); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    // Titel: Zeilenzahl und Größe wie in der Seite (RS.kartenPassung), hier nur nachgeprüft
    let fs = W * .104 * p.t, zeilen = [""];
    const breite = W * .8, woerter = String(v.name || "").toUpperCase().split(/\s+/);
    for (; ; fs -= W * .002) {
      ctx.font = fs + "px Shojumaru, Jost, serif";
      if (p.einzeilig) zeilen = [woerter.join(" ")];
      else {
        zeilen = [""];
        woerter.forEach(w => { const pr = zeilen[zeilen.length - 1] ? zeilen[zeilen.length - 1] + " " + w : w;
          if (ctx.measureText(pr).width <= breite || !zeilen[zeilen.length - 1]) zeilen[zeilen.length - 1] = pr; else zeilen.push(w); });
      }
      if (zeilen.every(z => ctx.measureText(z).width <= breite) && zeilen.length <= (p.einzeilig ? 1 : 2)) break;
      if (fs <= W * .02) break;
    }
    const zh = fs * 1.04, y0 = g.titelMitte * H - (zeilen.length - 1) * zh / 2;
    schattenSetzen(ctx, v, W, "titel");
    zeilen.forEach((z, i) => ctx.fillText(z, W / 2, y0 + i * zh));
    schattenSetzen(ctx, null, W, "titel");
    // Münzen
    const d = W * .072 * (H / W) * 1.45;     // Bild enthält Rand + Schatten bis 1,45 × Radius (teile_schneiden.py)
    if (bilder.muenze) RS.muenzPlaetze(v.kosten, g.muenzY).forEach(m => ctx.drawImage(bilder.muenze, m.x * W - d / 2, m.y * H - d / 2, d, d));
    // Senkrechte Art-Zeile und Einschränkung
    const artText = v.artLabel != null ? String(v.artLabel).toUpperCase() : (RS.LABELS[v.sprache].artKarte || {})[v.art] || "";
    const a = g.senkrecht(artText, g.links, 3.55);
    schattenSetzen(ctx, v, W, "text");
    senkrecht(ctx, artText, a.x * W, a.y * H, "600 " + (W * a.f / 100) + "px Jost, sans-serif", schriftFarbe(v, "#2a241e"));
    if (v.einschraenkung) { const e = g.senkrecht(v.einschraenkung, g.rechts, 3.1); senkrecht(ctx, v.einschraenkung, e.x * W, e.y * H, "500 " + (W * e.f / 100) + "px Jost, sans-serif", schriftFarbe(v, "#2a241e")); }
    schattenSetzen(ctx, null, W, "titel");
    // Überschrift + Text, verkleinert bis er in den gemessenen Kasten passt
    const kx0 = g.text.links * W, kx1 = (1 - g.text.rechts) * W, ky0 = g.text.oben * H, ky1 = g.text.unten * H;
    let f = p.x, tz, ueH, gr, lh;
    for (; f > .25; f -= .02) {
      const s = RS.schriftGroesse(v) / 100;                // Schrift wie im Druck dieser Karte
      gr = W * s * f; lh = gr * 1.48; ueH = v.ueberschrift ? W * s * .87 * f * 1.45 : 0;
      tz = zeilenBauen(ctx, bausteine(v.text), kx1 - kx0, gr);
      if (ueH + tz.zeilen.length * lh <= ky1 - ky0) break;
    }
    let ty = Math.max(ky0, ky0 + (ky1 - ky0 - (ueH + tz.zeilen.length * lh)) / 2);   // mittig im Textbereich der Vorlage
    schattenSetzen(ctx, v, W, "text");                   // Schimmer bzw. eigener Schatten wie in der Seite
    if (v.ueberschrift) {
      ctx.fillStyle = schriftFarbe(v, "#1d1814"); ctx.font = "700 " + (W * RS.schriftGroesse(v) / 100 * .87 * f) + "px Jost, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(v.ueberschrift).toUpperCase(), W / 2, ty + ueH / 2.2);
      ty += ueH;
    }
    ctx.textBaseline = "alphabetic"; ctx.fillStyle = schriftFarbe(v, "#1d1814");
    tz.zeilen.forEach((z, i) => {
      const gesamt = z.reduce((s, b) => s + b.w, 0);
      let x = W / 2 - gesamt / 2;
      const grund = ty + i * lh + lh * .72;
      z.forEach(b => {
        if (b.typ === "wort") { ctx.font = tz.schrift(b.fett); ctx.textAlign = "left"; ctx.fillText(b.text, x, grund); }
        else if (b.typ === "symbol") {                    // Symbole ohne Schatten (in der Seite: Bilder, kein Textschatten)
          ctx.save(); ctx.shadowColor = "rgba(0,0,0,0)"; SYMBOL[b.name](ctx, x + 1, grund - gr * .86, gr); ctx.restore();
        }
        x += b.w;
      });
    });
    schattenSetzen(ctx, null, W, "titel");
    return canvas;
  }

  const schluesselVon = (e, skala) => JSON.stringify([e.schluessel || e.id, e.name, e.art, e.kosten, e.text, e.ueberschrift, e.kanji,
    e.einschraenkung, e.artText, (e.bildDaten || "").length, skala]);

  RS.zeichnen = {
    W, H, karte, original,
    ausSpeicher(e, skala) { return kacheln[schluesselVon(e, skala)] || null; },
    alsDatenAdresse(e, skala) {
      const schluessel = schluesselVon(e, skala);
      if (kacheln[schluessel]) return kacheln[schluessel];
      const c = karte(document.createElement("canvas"), e, () => RS.melden("eigene"), skala);
      return (kacheln[schluessel] = c.toDataURL("image/jpeg", .88));
    },
    /* Alle Bildausschnitte vorab laden, damit die Kacheln nicht erst ohne Bild erscheinen */
    vorladen(adressen) {
      return Promise.all(adressen.filter(Boolean).map(a => new Promise(ok => {
        if (bilder[a] && bilder[a].complete) return ok();
        const img = new Image(); img.onload = img.onerror = () => ok(); img.src = a; bilder[a] = img;
      })));
    },
    leeren() { Object.keys(kacheln).forEach(k => delete kacheln[k]); },
    alsDatei(canvas, name) {
      canvas.toBlob(blob => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }, "image/png");
    }
  };
})(window.RS);
