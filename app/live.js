/* Live-Räume: gemeinsam mit Freunden in Echtzeit (Daniel 11.10.2026) – für die Tierliste und den Spieltisch.
   Verbindung direkt von Browser zu Browser (WebRTC, verschlüsselt) mit Trystero 0.25.4 (app/vendor). Zum Finden der
   anderen dienen öffentliche Nostr-Vermittler; sie sehen nur den verschlüsselten Verbindungsaufbau, nicht den Inhalt.
   Abgleich: nach jeder Änderung geht der ganze Stand an alle (klein). Jede Änderung trägt eine fortlaufende Nummer;
   die höhere gewinnt, bei Gleichstand die Kennung des Absenders (überall gleich gewertet). Wer neu kommt, bekommt
   sofort den Stand. Der eigene Stand wird vor dem Beitreten gesichert („Eigene … zurück“ beim Verlassen). */
(function (RS) {
  "use strict";
  const APP = "rising-sun-kartenwerk-tierliste-1";
  /* Nostr-Vermittler (16.10.2026 aus einer file://-Seite gemessen: Verbindung + Leseanfrage beantwortet, schnellste zuerst).
     Trystero wählt sonst fest 5 aus seiner Liste – davon waren 2 tot (chorus.pjv.me, koru.bitcointxoko.org), daher hakte es.
     Alle Mitspieler müssen dieselbe Liste haben, sonst finden sie sich nicht. Messung: werkzeuge/live_vermittler_messen.mjs */
  const VERMITTLER = ["nostr-01.uid.ovh", "basspistol.org", "nos.lol", "nostr.sathoarder.com", "nostr.data.haus", "purplerelay.com",
    "nostr-01.yakihonne.com", "nostr-relay.corb.net", "nostr.islandarea.net", "bucket.coracle.social"].map(h => "wss://" + h);
  RS.liveVermittler = VERMITTLER;                             // auch für das Signal „Karte für alle geändert“ (app/korrekturen.js)
  const ZEICHEN = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";       // ohne 0/O und 1/I, gut vorzulesen
  const raeume = {};                                         // art -> Raum
  let offen = null;                                          // Raum, dessen Fenster gerade offen ist

  const meinName = () => (RS.speicher.lesen("live.name", "") || "").trim() || RS.t("live.gast");
  /* feste Kennung dieses Browsers (Daniel 16.10.2026: Plätze gehören einem Browser) – bleibt über Neuladen und Räume gleich */
  function ichKennung() {
    let k = RS.speicher.lesen("live.ich", "");
    if (!k) { k = "b" + Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, "0")).join(""); RS.speicher.schreiben("live.ich", k); }
    return k;
  }
  const neuerCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), x => ZEICHEN[x % ZEICHEN.length]).join("");
  const sauber = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  async function bibliothek() {
    if (!window.Trystero) await RS.skriptLaden("app/vendor/trystero-0.25.4.js");
    return window.Trystero;
  }

  /* art: "tier" oder "tisch"; a = { ansicht, knopfId, titelText, zustand(), uebernehmen(daten), ereignis?(daten, name), ueberholt?() } */
  function Raum(art, a) {
    let raum = null, code = null, stand = null, hallo = null, nachricht = null, ersteller = false, warteZeit = null;
    let letzte = { v: 0, von: "" }, bereit = false, letzterZustand = "aus", alleinSeit = 0, waechter = null, neuMeldenLaeuft = false, neuMeldungen = 0;
    const leute = new Map();

    function senden(ziel) {
      if (!stand) return;
      stand.send({ v: letzte.v, von: letzte.von, daten: a.zustand() }, ziel ? { target: ziel } : undefined).catch(() => {});
    }
    function geaendert() {
      if (!raum) return;
      letzte = { v: letzte.v + 1, von: Trystero.selfId };
      senden();
    }
    function empfangen(paket) {
      if (!paket || typeof paket.v !== "number" || !paket.daten) return;
      if (!bereit) { bereit = true; setTimeout(zeichnen); }      // erster Stand eines Mitspielers ist da (auch wenn er älter ist)
      const neuer = paket.v > letzte.v || (paket.v === letzte.v && String(paket.von) > String(letzte.von));
      if (!neuer) return;
      // gleiche Nummer wie mein eigener letzter Schritt, aber der andere gewinnt -> mein Schritt ist verloren; Bescheid sagen
      if (paket.v === letzte.v && letzte.von === Trystero.selfId && a.ueberholt) a.ueberholt();
      letzte = { v: paket.v, von: String(paket.von) };
      a.uebernehmen(paket.daten);
    }
    /* Einmalige Ereignisse (z. B. Würfelwurf mit Animation) an alle, ohne den Stand zu ändern */
    function ereignis(daten) { if (nachricht) nachricht.send({ daten, name: meinName() }).catch(() => {}); }

    async function beitreten(roh, alsErsteller) {
      const c = sauber(roh);
      if (c.length < 4) return RS.toast(RS.t("live.codeFehlt"));
      let T;
      try { T = await bibliothek(); } catch (e) { return RS.toast(RS.t("live.ladeFehler")); }
      await verlassen(true);
      RS.speicher.schreiben("live.sicherung." + art, a.zustand());
      code = c; ersteller = !!alsErsteller; bereit = ersteller;
      letzte = { v: ersteller ? 1 : 0, von: T.selfId };      // der Ersteller bringt den Anfangsstand mit
      try { sessionStorage.setItem("rs.live." + art, c); } catch (e) { /* ohne Sitzungsspeicher kein Wiederbeitreten */ }
      verbinden(T, c);
      clearInterval(waechter);
      waechter = setInterval(() => { if (raum && !leute.size && alleinSeit && Date.now() - alleinSeit > 30000) neuMelden(); }, 10000);
      history.replaceState(null, "", "#" + a.ansicht + "&raum=" + c);
      clearTimeout(warteZeit);
      warteZeit = setTimeout(() => {
        if (raum && !leute.size && !bereit) { bereit = true; zeichnen(); }   // niemand da: der eigene Stand gilt
        if (raum && !leute.size && offen === api) { const h = document.getElementById("live-hinweis"); if (h) h.textContent = RS.t(ersteller ? "live.nochNiemand" : "live.keineVerbindung"); }
      }, 15000);
      zeichnen();
    }
    /* Verbindung zum Raum aufbauen (Vermittler + Aktionen). Ohne Stand-Änderung: dient auch dem Neu-Anmelden */
    function verbinden(T, c) {
      raum = T.joinRoom({ appId: APP, password: "rs-" + c, relayConfig: { urls: VERMITTLER } }, art + "-" + c, { onJoinError: () => RS.toast(RS.t("live.fehler")) });
      alleinSeit = Date.now();
      stand = raum.makeAction("stand");
      hallo = raum.makeAction("hallo");
      nachricht = raum.makeAction("ereignis");
      stand.onMessage = paket => empfangen(paket);
      hallo.onMessage = (d, ctx) => { const name = String((d && d.name) || "?").slice(0, 24); leute.set(ctx.peerId, name);
        fassungPruefen(ctx.peerId, name, d && d.fassung); zeichnen(); };
      nachricht.onMessage = (d, ctx) => { if (a.ereignis && d) a.ereignis(d.daten, String(d.name || leute.get(ctx.peerId) || "?")); };
      raum.onPeerJoin = id => {
        leute.set(id, "…"); alleinSeit = 0;
        hallo.send({ name: meinName(), fassung: window.RS_FASSUNG || null }, { target: id }).catch(() => {});
        senden(id);
        zeichnen();
      };
      raum.onPeerLeave = id => { leute.delete(id); if (!leute.size) alleinSeit = Date.now(); RS.fassungVergessen(id); zeichnen(); };
    }
    /* Allein im Raum (17.10.2026 gemessen): Wer lange drin ist, war für Neuladende nicht mehr auffindbar (A sah B nicht, ein frisches
       Fenster fand B sofort; nach Neuladen von A sofort wieder verbunden). Darum: nach 30 s allein neu bei den Vermittlern anmelden –
       Spielstand, laufende Nummer und „bereit“ bleiben, es ändert sich nur die Anmeldung. */
    async function neuMelden() {
      if (!raum || leute.size || neuMeldenLaeuft) return;
      neuMeldenLaeuft = true;
      const r = raum, c = code;
      try { await r.leave(); } catch (e) { /* schon weg */ }
      if (raum === r && code === c) { verbinden(window.Trystero, c); neuMeldungen++; }   // inzwischen verlassen oder anderer Raum: nichts tun
      neuMeldenLaeuft = false;
    }

    async function verlassen(still) {
      clearTimeout(warteZeit); clearInterval(waechter); alleinSeit = 0;
      if (!raum) return;
      const r = raum; raum = null; stand = null; hallo = null; nachricht = null; code = null; bereit = false; leute.clear();
      if (!still) try { sessionStorage.removeItem("rs.live." + art); } catch (e) { /* egal */ }   // selbst verlassen: nach Neuladen nicht wieder hinein
      try { await r.leave(); } catch (e) { /* schon weg */ }
      history.replaceState(null, "", "#" + a.ansicht);
      zeichnen();
      if (!still) {
        const vorher = RS.speicher.lesen("live.sicherung." + art, null);
        RS.toast(RS.t("live.verlassen"), vorher ? { text: RS.t("live.eigeneZurueck"), tun: () => a.uebernehmen(vorher) } : undefined);
      }
    }

    function zeichnen() {
      const zustand = !raum ? "aus" : bereit ? "bereit" : "verbinde";      // Ansicht neu zeichnen, wenn sich der Live-Zustand ändert
      if (a.zustandGeaendert && zustand !== letzterZustand) { letzterZustand = zustand; setTimeout(a.zustandGeaendert); }
      const knopf = document.getElementById(a.knopfId);
      if (knopf) {
        knopf.classList.toggle("an", !!raum);
        knopf.textContent = !raum ? RS.t("live.knopf") : bereit ? RS.t("live.knopfAn", leute.size + 1) : RS.t("live.knopfVerbinde");
      }
      if (offen !== api) return;
      const d = document.getElementById("live-dialog");
      d.querySelector("h3").textContent = RS.t(a.titelText);
      d.querySelector("#live-aussen").hidden = !!raum;
      d.querySelector("#live-innen").hidden = !raum;
      if (raum) {
        d.querySelector("#live-code").textContent = code;
        d.querySelector("#live-link").value = location.href.replace(/#.*$/, "") + "#" + a.ansicht + "&raum=" + code;
        d.querySelector("#live-leute").innerHTML = '<li class="ich">' + RS.esc(meinName()) + " " + RS.esc(RS.t("live.du")) + "</li>" +
          [...leute.values()].map(n => "<li>" + RS.esc(n) + "</li>").join("");
        d.querySelector("#live-hinweis").textContent = leute.size ? RS.t("live.verbunden", leute.size) : RS.t("live.warte");
      }
    }

    function oeffnen(vorschlag) {
      offen = api;
      const d = document.getElementById("live-dialog");
      d.querySelector("#live-name").value = RS.speicher.lesen("live.name", "");
      d.querySelector("#live-beitreten-code").value = vorschlag ? sauber(vorschlag) : "";
      zeichnen();
      if (!d.open) d.showModal();
    }

    const api = {
      art, oeffnen, geaendert, ereignis, verlassen, zeichnen,
      neu: () => beitreten(neuerCode(), true),
      beitreten: c => beitreten(c, false),
      aktiv: () => !!raum,
      bereit: () => !!raum && bereit,
      neuMeldungen: () => neuMeldungen,                       // für die Prüfung: wie oft allein neu angemeldet
      code: () => code,
      leute: () => [meinName()].concat([...leute.values()]),
      einladung(c) {
        if (!sauber(c) || sauber(c) === code) return;
        let war = null; try { war = sessionStorage.getItem("rs.live." + art); } catch (e) { /* egal */ }
        if (war === sauber(c)) beitreten(c, false); else oeffnen(c);   // Neuladen: gleich wieder hinein; neuer Link: erst fragen
      }
    };
    raeume[art] = api;
    return api;
  }

  /* Ein gemeinsames Fenster für alle Räume; es bedient den Raum, der es geöffnet hat */
  function fensterStart() {
    const d = document.getElementById("live-dialog");
    d.addEventListener("click", ev => { if (ev.target === d || ev.target.closest("[data-schliessen]")) d.close(); });
    d.querySelector("#live-name").addEventListener("input", ev => { RS.speicher.schreiben("live.name", ev.target.value.slice(0, 24)); });
    d.querySelector("#live-neu").addEventListener("click", () => offen && offen.neu());
    d.querySelector("#live-beitreten").addEventListener("click", () => offen && offen.beitreten(d.querySelector("#live-beitreten-code").value));
    d.querySelector("#live-beitreten-code").addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); d.querySelector("#live-beitreten").click(); } });
    d.querySelector("#live-verlassen").addEventListener("click", () => offen && offen.verlassen(false));
    d.querySelector("#live-kopieren").addEventListener("click", async () => {
      const f = d.querySelector("#live-link");
      try { await navigator.clipboard.writeText(f.value); RS.toast(RS.t("live.kopiert")); } catch (e) { f.select(); }
    });
    window.addEventListener("pagehide", () => Object.values(raeume).forEach(r => r.aktiv() && r.verlassen(true)));
    RS.hoeren("sprache", () => Object.values(raeume).forEach(r => r.zeichnen()));
  }

  /* Fassung (Daniel 17.10.2026): beim „hallo“ schicken sich die Browser ihre Fassung; wer älter ist, bekommt ein Band mit der
     Anleitung (GitHub Desktop → Pull origin → neu laden). Gleiche Nummer, anderer Vorgänger = verschiedene Stände. */
  const baender = new Map();                                  // Mitspieler-Kennung -> Text
  RS.fassungDatum = f => { const m = String(f && f.datum || "").match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})$/); return m ? m[3] + "." + m[2] + "." + m[1] + " " + m[4] : "?"; };
  function bandZeichnen() {
    let b = document.getElementById("fassung-band");
    if (!baender.size) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.id = "fassung-band"; b.className = "fassung-band"; b.setAttribute("role", "status"); document.body.prepend(b); }
    b.innerHTML = [...baender.values()].map(t => "<p>" + RS.esc(t) + "</p>").join("") +
      '<a href="https://github.com/DanielFleger/rising-sun-karten#aktualisieren-github-desktop" target="_blank" rel="noopener">' + RS.esc(RS.t("live.fassungAnleitung")) + "</a>" +
      '<button type="button" class="knopf hell klein" data-band-zu>' + RS.esc(RS.t("schliessen")) + "</button>";
    b.querySelector("[data-band-zu]").onclick = () => { baender.clear(); bandZeichnen(); };
  }
  function fassungPruefen(peer, name, ihre) {
    const meine = window.RS_FASSUNG;
    if (!meine) return;                                       // ohne eigene Fassung (z. B. Stand vor dem Haken) kein Urteil
    const nr = ihre && Number(ihre.nr) || 0;
    if (nr > meine.nr) baender.set(peer, RS.t("live.fassungNeuer", name, nr, RS.fassungDatum(ihre), meine.nr));
    else if (nr < meine.nr) baender.set(peer, nr ? RS.t("live.fassungAelter", name, nr, meine.nr) : RS.t("live.fassungOhne", name));
    else if (ihre.basis !== meine.basis) baender.set(peer, RS.t("live.fassungAnders", name, nr));
    else baender.delete(peer);
    bandZeichnen();
  }
  RS.fassungVergessen = peer => { if (baender.delete(peer)) bandZeichnen(); };
  RS.fassungPruefen = fassungPruefen;

  RS.Raum = Raum;
  RS.liveIch = ichKennung;
  RS.liveName = () => (RS.speicher.lesen("live.name", "") || "").trim();
  RS.liveStart = function () {
    fensterStart();
    // Tierliste (bisher RS.live)
    RS.live = Raum("tier", { ansicht: "tierlist", knopfId: "tier-live", titelText: "live.titel",
      zustand: () => RS.ansichtTierlist.liveZustand(), uebernehmen: d => RS.ansichtTierlist.liveUebernehmen(d) });
    document.getElementById("tier-live").addEventListener("click", () => RS.live.oeffnen());
    RS.live.zeichnen();
  };
  RS.liveRaumFuer = ansicht => Object.values(raeume).find(r => r && ({ tier: "tierlist", tisch: "tisch" })[r.art] === ansicht);
})(window.RS);
