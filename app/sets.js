/* Set-Maker: je Jahreszeit N Karten (offiziell 5, Grundkarten 7) zusammenstellen, auswerten,
   speichern, teilen, als Bild sichern. Offizielle Sets dienen als Vorlage. */
(function (RS) {
  "use strict";
  const JZ = ["fruehling", "sommer", "herbst"];
  let s, filter;

  const neu = () => ({ name: "", n: 5, jz: { fruehling: [], sommer: [], herbst: [] }, aktiv: "fruehling", id: null });
  function laden() { s = Object.assign(neu(), RS.speicher.lesen("set.aktuell", {})); JZ.forEach(j => { if (!Array.isArray(s.jz[j])) s.jz[j] = []; }); }
  function sichern() { RS.speicher.schreiben("set.aktuell", s); }
  const gespeichert = () => RS.speicher.lesen("sets.liste", []);
  const setKarten = () => RS.alleKarten().filter(k => k.art !== "kami");   // Kami sind keine Jahreszeitkarten

  function offiziellesSet(setId) {
    const jz = { fruehling: [], sommer: [], herbst: [] };
    RS.D.karten.forEach(k => k.vorkommen.forEach(v => {
      if (v.set === setId && v.jahreszeit) for (let i = 0; i < (v.anzahl || 1); i++) jz[v.jahreszeit].push(k.id);
    }));
    return jz;
  }

  RS.offiziellesSet = offiziellesSet;
  RS.gespeicherteSets = () => gespeichert();
  RS.setKartenPool = () => setKarten();

  function kachel(k, klasse) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "kachel " + (klasse || ""); b.dataset.id = k.id; b.title = RS.name(k);
    b.appendChild(RS.bildElement(k, true));
    return b;
  }

  function spaltenZeichnen() {
    const box = document.getElementById("set-spalten");
    box.textContent = "";
    JZ.forEach(j => {
      const ids = s.jz[j];
      const karten = ids.map(RS.karte).filter(Boolean);
      const kosten = karten.reduce((a, k) => a + (k.kosten || 0), 0);
      const spalte = document.createElement("section");
      spalte.className = "set-spalte" + (s.aktiv === j ? " aktiv" : "");
      spalte.style.setProperty("--jz", RS.FARBE_JAHRESZEIT[j]);
      spalte.dataset.jz = j;
      spalte.innerHTML = '<button type="button" class="set-spalte-kopf" data-jz-wahl="' + j + '"><b>' + RS.esc(RS.L("jahreszeit", j)) + "</b><span>" +
        karten.length + " / " + s.n + " · " + kosten + " " + RS.ICON.M + "</span></button>";
      const plaetze = document.createElement("div"); plaetze.className = "set-plaetze";
      const gezaehlt = new Map();
      karten.forEach(k => gezaehlt.set(k.id, (gezaehlt.get(k.id) || 0) + 1));
      gezaehlt.forEach((anzahl, id) => {
        const k = RS.karte(id);
        const stapel = document.createElement("div"); stapel.className = "set-stapel" + (anzahl > 1 ? " mehrere" : "");
        const b = kachel(k, "im-set"); b.dataset.jz = j; b.title = RS.name(k);
        stapel.appendChild(b);
        stapel.insertAdjacentHTML("beforeend",
          '<span class="stapel-zahl" aria-label="' + RS.esc(RS.t("sets.anzahl", anzahl)) + '">×' + anzahl + "</span>" +
          '<div class="stapel-knoepfe">' +
          '<button type="button" data-stapel="minus" data-id="' + id + '" data-jz="' + j + '" title="' + RS.esc(RS.t("sets.weniger")) + '" aria-label="' + RS.esc(RS.t("sets.weniger")) + '">−</button>' +
          '<button type="button" data-stapel="plus" data-id="' + id + '" data-jz="' + j + '" title="' + RS.esc(RS.t("sets.mehr")) + '" aria-label="' + RS.esc(RS.t("sets.mehr")) + '"' + (karten.length >= s.n ? " disabled" : "") + ">+</button>" +
          '<button type="button" data-stapel="weg" data-id="' + id + '" data-jz="' + j + '" title="' + RS.esc(RS.t("sets.alleWeg")) + '" aria-label="' + RS.esc(RS.t("sets.alleWeg")) + '">✕</button></div>');
        plaetze.appendChild(stapel);
      });
      for (let i = karten.length; i < s.n; i++) {
        const leer = document.createElement("div"); leer.className = "set-frei"; leer.textContent = RS.t("sets.leerPlatz"); plaetze.appendChild(leer);
      }
      spalte.appendChild(plaetze);
      box.appendChild(spalte);
    });
  }

  function balken(titel, eintraege, farbe) {
    const max = Math.max(1, ...eintraege.map(e => e[1]));
    return "<h4>" + RS.esc(titel) + "</h4>" + (eintraege.length ? eintraege.map(([name, n, f]) =>
      '<div class="balken"><span>' + RS.esc(name) + '</span><i style="width:' + Math.round(100 * n / max) + "%;background:" + (f || farbe) + '"></i><b>' + n + "</b></div>").join("") : "<p class=\"leise\">–</p>");
  }
  function auswertungZeichnen() {
    const ids = JZ.flatMap(j => s.jz[j]);
    const karten = ids.map(RS.karte).filter(Boolean);
    const kosten = karten.reduce((a, k) => a + (k.kosten || 0), 0);
    const arten = {}, bringt = {};
    karten.forEach(k => { arten[k.art] = (arten[k.art] || 0) + 1; k.tags.bringt.forEach(b => (bringt[b] = (bringt[b] || 0) + 1)); });
    const doppelt = ids.length - new Set(ids).size;
    document.getElementById("set-auswertung").innerHTML =
      "<h3>" + RS.esc(RS.t("sets.auswertung")) + "</h3>" +
      '<div class="kennzahlen"><div><b>' + kosten + "</b><span>" + RS.esc(RS.t("sets.kostenSumme")) + "</span></div>" +
      "<div><b>" + (karten.length ? (kosten / karten.length).toFixed(1).replace(".", RS.sprache === "de" ? "," : ".") : "–") + "</b><span>" + RS.esc(RS.t("sets.kostenSchnitt")) + "</span></div>" +
      "<div><b>" + doppelt + "</b><span>" + RS.esc(RS.t("sets.doppelt")) + "</span></div></div>" +
      balken(RS.t("sets.arten"), Object.entries(arten).sort((a, b) => b[1] - a[1]).map(([a, n]) => [RS.L("art", a), n, RS.FARBE_ART[a]])) +
      balken(RS.t("sets.bringt"), Object.entries(bringt).sort((a, b) => b[1] - a[1]).map(([b, n]) => [RS.L("bringt", b), n]), "var(--zinnober)");
  }

  function poolZeichnen() {
    const pool = document.getElementById("set-pool");
    pool.textContent = "";
    RS.sortieren(setKarten().filter(filter.passt), "art").forEach(k => pool.appendChild(kachel(k)));
  }
  function gespeichertZeichnen() {
    const liste = gespeichert();
    const box = document.getElementById("set-liste");
    box.innerHTML = liste.length ? liste.map(x =>
      '<div class="set-eintrag"><b>' + RS.esc(x.name || RS.t("sets.ohneName")) + "</b><span>" + JZ.map(j => (x.jz[j] || []).length).join(" / ") + "</span>" +
      '<button type="button" class="link" data-oeffnen="' + x.id + '">' + RS.esc(RS.t("sets.oeffnen")) + "</button>" +
      '<button type="button" class="link" data-loeschen="' + x.id + '">' + RS.esc(RS.t("sets.loeschen")) + "</button></div>").join("")
      : '<p class="leise">' + RS.esc(RS.t("sets.keine")) + "</p>";
  }
  function vorlagenFuellen() {
    const v = document.getElementById("set-vorlage");
    v.innerHTML = '<option value="">' + RS.esc(RS.t("sets.vorlageLeer")) + "</option>" +
      RS.D.sets.map(x => '<option value="' + x.id + '">' + RS.esc(RS.setName(x.id)) + " · " + RS.esc(RS.boxName(x.box)) + "</option>").join("");
  }
  function zeichnen() {
    document.getElementById("set-name").value = s.name || "";
    document.getElementById("set-anzahl").value = s.n;
    spaltenZeichnen(); auswertungZeichnen(); gespeichertZeichnen();
  }
  function aenderung() { sichern(); spaltenZeichnen(); auswertungZeichnen(); }

  function hinzufuegen(id) {
    const j = s.aktiv;
    if (s.jz[j].length >= s.n) {
      const naechste = JZ.find(x => s.jz[x].length < s.n);
      if (!naechste) return RS.toast(RS.t("toast.setVoll", RS.L("jahreszeit", j)));
      s.aktiv = naechste;
    }
    const liste = s.jz[s.aktiv], i = liste.lastIndexOf(id);
    if (i >= 0) liste.splice(i + 1, 0, id); else liste.push(id);
    aenderung();
  }

  function zufall() {
    const pool = setKarten().filter(filter.passt).map(k => k.id);
    if (pool.length < s.n) return RS.toast(RS.t("sets.zuWenig"));
    const vorher = JSON.parse(JSON.stringify(s));
    const frei = pool.slice();
    for (let i = frei.length - 1; i > 0; i--) { const r = Math.floor(Math.random() * (i + 1)); [frei[i], frei[r]] = [frei[r], frei[i]]; }
    let p = 0;
    JZ.forEach(j => { s.jz[j] = []; for (let i = 0; i < s.n; i++) s.jz[j].push(frei[p++ % frei.length]); });
    s.id = null; aenderung();
    RS.toast(RS.t("sets.zufallFertig"), { text: RS.t("rueckgaengig"), tun: () => { s = vorher; aenderung(); } });
  }

  async function teilen() {
    const benutzt = new Set(JZ.flatMap(j => s.jz[j]));
    const eigene = RS.eigene.alle().filter(e => benutzt.has(e.id)).map(e => RS.eigeneFuerCode(e));
    const code = await RS.teilen.verpacken({ typ: "set", v: 1, name: s.name, n: s.n, jz: s.jz, eigene });
    RS.codeDialog(RS.t("code.teilenTitel"), RS.t("code.teilenText", eigene.length ? RS.t("code.eigeneMit", eigene.length) : ""), code, true);
  }
  function datenLaden(daten) {
    const neuEigene = RS.eigeneUebernehmen(daten.eigene);
    const vorher = JSON.parse(JSON.stringify(s));
    const bekannt = new Set(RS.alleKarten().map(k => k.id));
    let unbekannt = 0;
    s = neu(); s.name = daten.name || ""; s.n = Math.max(1, Math.min(12, Number(daten.n) || 5));
    JZ.forEach(j => { s.jz[j] = ((daten.jz || {})[j] || []).filter(id => bekannt.has(id) || (unbekannt++, false)); });
    zeichnen(); sichern();
    location.hash = "sets";
    RS.toast(RS.t("toast.setGeladen") + (neuEigene ? RS.t("toast.eigeneUebernommen", neuEigene) : "") + (unbekannt ? RS.t("toast.unbekannt", unbekannt) : "") + ".",
      { text: RS.t("rueckgaengig"), tun: () => { s = vorher; zeichnen(); sichern(); } });
  }

  const bildAus = a => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = a; });
  async function alsBild() {
    RS.toast(RS.t("toast.bildBau"));
    await RS.exportVorbereiten();
    const KW = 150, KH = Math.round(KW * 1306 / 819), L = 10, SP_B = Math.max(3, Math.min(5, s.n)) * (KW + L) + L;
    const zeilen = Math.ceil(s.n / Math.max(3, Math.min(5, s.n)));
    const B = 3 * SP_B + 4 * 20, H = 120 + zeilen * (KH + L) + 70;
    const c = document.createElement("canvas"); c.width = B; c.height = H;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#f3ede2"; ctx.fillRect(0, 0, B, H);
    ctx.fillStyle = "#1e1a16"; ctx.font = "44px Shojumaru, Jost, serif"; ctx.textBaseline = "middle";
    ctx.fillText(RS.t("bild.titelSet", s.name || RS.t("sets.ohneName")), 24, 44);
    for (let n = 0; n < 3; n++) {
      const j = JZ[n], x0 = 20 + n * (SP_B + 20);
      ctx.fillStyle = RS.FARBE_JAHRESZEIT[j]; ctx.fillRect(x0, 80, SP_B, 34);
      ctx.fillStyle = "#fff"; ctx.font = "600 22px Jost, sans-serif"; ctx.fillText(RS.L("jahreszeit", j), x0 + 12, 97);
      const proZeile = Math.max(3, Math.min(5, s.n));
      for (let i = 0; i < s.jz[j].length; i++) {
        const k = RS.karte(s.jz[j][i]); if (!k) continue;
        const img = await bildAus((await RS.exportAdresse(k)) || "");
        if (img) ctx.drawImage(img, x0 + L + (i % proZeile) * (KW + L), 124 + Math.floor(i / proZeile) * (KH + L), KW, KH);
      }
    }
    ctx.fillStyle = "#5f574d"; ctx.font = "18px Jost, sans-serif";
    ctx.fillText(RS.t("bild.fuss", new Date().toLocaleDateString(RS.sprache === "de" ? "de-DE" : "en-GB")), 24, H - 24);
    RS.zeichnen.alsDatei(c, (s.name || "set").replace(/[^\wäöüß-]+/gi, "_") + ".png");
  }

  RS.ansichtSets = {
    start() {
      laden();
      filter = RS.Filter(document.getElementById("filter-set"), poolZeichnen, { name: "sets", offen: ["kosten", "art", "bringt"], grundmenge: setKarten });
      vorlagenFuellen();
      const wurzel = document.getElementById("ansicht-sets");
      wurzel.addEventListener("click", ev => {
        const wahl = ev.target.closest("[data-jz-wahl]");
        if (wahl) { s.aktiv = wahl.dataset.jzWahl; return aenderung(); }
        const knopf = ev.target.closest("[data-stapel]");
        if (knopf) {
          const j = knopf.dataset.jz, id = knopf.dataset.id, liste = s.jz[j];
          if (knopf.dataset.stapel === "minus") { const i = liste.lastIndexOf(id); if (i >= 0) liste.splice(i, 1); }
          if (knopf.dataset.stapel === "plus" && liste.length < s.n) liste.splice(liste.lastIndexOf(id) + 1, 0, id);
          if (knopf.dataset.stapel === "weg") {
            const vorher = liste.slice(); s.jz[j] = liste.filter(x => x !== id);
            RS.toast(RS.t("sets.entfernt", RS.name(RS.karte(id))), { text: RS.t("rueckgaengig"), tun: () => { s.jz[j] = vorher; aenderung(); } });
          }
          s.aktiv = j; return aenderung();
        }
        const imSet = ev.target.closest(".kachel.im-set");
        if (imSet) return RS.grossAnsicht(imSet.dataset.id);
        const ausPool = ev.target.closest("#set-pool .kachel");
        if (ausPool) return hinzufuegen(ausPool.dataset.id);
        const oeffnen = ev.target.closest("[data-oeffnen]");
        if (oeffnen) { const x = gespeichert().find(y => y.id === oeffnen.dataset.oeffnen); if (x) { s = Object.assign(neu(), JSON.parse(JSON.stringify(x))); zeichnen(); sichern(); } return; }
        const loeschen = ev.target.closest("[data-loeschen]");
        if (loeschen) {
          const liste = gespeichert(), i = liste.findIndex(y => y.id === loeschen.dataset.loeschen);
          if (i >= 0) {
            const weg = liste.splice(i, 1)[0]; RS.speicher.schreiben("sets.liste", liste); gespeichertZeichnen();
            RS.toast(RS.t("toast.setGeloescht", weg.name || RS.t("sets.ohneName")), { text: RS.t("rueckgaengig"),
              tun: () => { const l = gespeichert(); l.splice(i, 0, weg); RS.speicher.schreiben("sets.liste", l); gespeichertZeichnen(); } });
          }
        }
      });
      document.getElementById("set-name").addEventListener("input", ev => { s.name = ev.target.value; sichern(); });
      document.getElementById("set-anzahl").addEventListener("change", ev => {
        s.n = Math.max(1, Math.min(12, Number(ev.target.value) || 5));
        JZ.forEach(j => (s.jz[j] = s.jz[j].slice(0, s.n))); aenderung();
      });
      document.getElementById("set-vorlage").addEventListener("change", ev => {
        if (!ev.target.value) return;
        const vorher = JSON.parse(JSON.stringify(s));
        s = neu(); s.jz = offiziellesSet(ev.target.value);
        s.n = Math.max(...JZ.map(j => s.jz[j].length)); s.name = RS.setName(ev.target.value);
        ev.target.value = ""; zeichnen(); sichern();
        RS.toast(RS.t("sets.offiziellHinweis"), { text: RS.t("rueckgaengig"), tun: () => { s = vorher; zeichnen(); sichern(); } });
      });
      document.getElementById("set-neu").addEventListener("click", () => {
        const vorher = JSON.parse(JSON.stringify(s)); s = neu(); zeichnen(); sichern();
        RS.toast(RS.t("sets.neu"), { text: RS.t("rueckgaengig"), tun: () => { s = vorher; zeichnen(); sichern(); } });
      });
      document.getElementById("set-speichern").addEventListener("click", () => {
        const liste = gespeichert();
        if (!s.id) s.id = "set-" + Date.now().toString(36);
        const kopie = JSON.parse(JSON.stringify(s)); const i = liste.findIndex(x => x.id === s.id);
        if (i >= 0) liste[i] = kopie; else liste.push(kopie);
        RS.speicher.schreiben("sets.liste", liste); sichern(); gespeichertZeichnen();
        RS.toast(RS.t("toast.setGespeichert", s.name || RS.t("sets.ohneName")));
      });
      document.getElementById("set-teilen").addEventListener("click", () => teilen().catch(e => RS.toast(e.message)));
      document.getElementById("set-laden").addEventListener("click", () => RS.codeDialog(RS.t("code.ladenTitel"), RS.t("code.ladenText"), "", false));
      document.getElementById("set-bild").addEventListener("click", () => alsBild().catch(e => RS.toast(e.message)));
      document.getElementById("set-zufall").addEventListener("click", zufall);
      RS.hoeren("sprache", () => { vorlagenFuellen(); zeichnen(); poolZeichnen(); });
      RS.hoeren("eigene", () => { zeichnen(); poolZeichnen(); });
      zeichnen(); poolZeichnen();
    },
    datenLaden
  };
})(window.RS);
