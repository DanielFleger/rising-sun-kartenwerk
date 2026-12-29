/* Start: Sprache, Hell/Dunkel, Reiter über die Adresse, geteilte Codes in der Adresse.
   Wartet auf Schriften und Bildausschnitte, damit die deutschen Karten gleich richtig erscheinen. */
(function (RS) {
  "use strict";
  const wurzel = document.documentElement;
  const ANSICHTEN = ["karten", "clans", "tierlist", "sets", "maker", "tisch"];
  const thema = RS.speicher.lesen("thema", null);
  if (thema) wurzel.dataset.theme = thema;
  document.getElementById("thema").addEventListener("click", () => {
    const dunkel = wurzel.dataset.theme ? wurzel.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    wurzel.dataset.theme = dunkel ? "light" : "dark";
    RS.speicher.schreiben("thema", wurzel.dataset.theme);
  });
  document.querySelectorAll("[data-sprache]").forEach(b => b.addEventListener("click", () => { if (b.dataset.sprache !== RS.sprache) RS.setSprache(b.dataset.sprache); }));

  function fuss() {
    const f = window.RS_FASSUNG;                               // app/fassung.js, vom Commit-Haken geschrieben
    document.getElementById("fuss").textContent = RS.t("fuss", new Date(RS.D.stand).toLocaleDateString(RS.sprache === "de" ? "de-DE" : "en-GB")) +
      (f ? " · " + RS.t("fuss.fassung", f.nr, RS.fassungDatum(f)) : "");
  }
  RS.hoeren("sprache", fuss);

  document.querySelectorAll("dialog").forEach(d => d.addEventListener("click", ev => {
    if (ev.target === d || ev.target.closest("[data-schliessen]")) d.close();
  }));
  document.getElementById("code-ok").addEventListener("click", async () => {
    const d = document.getElementById("code-dialog"), feld = document.getElementById("code-feld");
    if (d.dataset.art === "teilen") {
      try { await navigator.clipboard.writeText(feld.value); RS.toast(RS.t("toast.kopiert")); }
      catch (e) { feld.select(); try { document.execCommand("copy"); } catch (x) { /* Hinweis genügt */ } RS.toast(RS.t("toast.markiert")); }
      d.close();
    } else {
      try { await RS.codeLaden(feld.value); d.close(); }
      catch (e) { RS.toast(e.message); }
    }
  });

  function zeigen() {
    const teile = location.hash.replace(/^#/, "").split("&");
    const ansicht = ANSICHTEN.includes(teile[0]) ? teile[0] : "karten";
    document.querySelectorAll(".ansicht").forEach(a => (a.hidden = a.id !== "ansicht-" + ansicht));
    document.querySelectorAll(".reiter a").forEach(a => a.setAttribute("aria-selected", a.dataset.ansicht === ansicht ? "true" : "false"));
    const raum = teile.find(t => t.startsWith("raum="));       // Einladung zur Live-Tierliste
    if (raum && RS.liveRaumFuer(ansicht)) RS.liveRaumFuer(ansicht).einladung(decodeURIComponent(raum.slice(5)));
    const code = teile.find(t => t.startsWith("t="));
    if (code) {
      history.replaceState(null, "", "#" + ansicht);
      RS.codeLaden(decodeURIComponent(code.slice(2))).catch(e => RS.toast(e.message));
    }
    window.scrollTo(0, 0);
  }

  async function los() {
    RS.uebersetzeSeite(); fuss();
    const warten = [];
    // nur beim ersten Besuch einer Fassung: danach sind die Textmaße gemerkt (app/karte.js) und die Seite steht sofort
    if (!RS.passungenBekannt && document.fonts && document.fonts.ready) warten.push(Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]));
    await Promise.all(warten);
    RS.zeichnen.leeren();
    RS.ansichtKarten.start();
    RS.ansichtTierlist.start();
    RS.liveStart();
    RS.ansichtTisch.start();
    RS.ansichtClans.start();
    RS.ansichtSets.start();
    RS.ansichtMaker.start();
    window.addEventListener("hashchange", zeigen);
    zeigen();
    document.getElementById("lade-schleier").classList.add("weg");
    performance.mark("rs-fertig");                             // zum Nachmessen: Seite bedienbar
  }
  los();
})(window.RS);
