/* Regel-Liste prüfen und als Seite ausgeben (Daniel 12.10.2026). Aufruf: node werkzeuge/regelliste_pruefen.js
   - führt werkzeuge/regeln_pruefen.js aus und sammelt die grünen und roten Prüfungen
   - „gebaut“ braucht mindestens eine Prüfung, deren Text in einer GRÜNEN Zeile vorkommt; passt sie auf eine ROTE Zeile
     oder auf gar keine, ist das ein Fehler – so wird „gebaut“ gemessen statt behauptet
   - „teilweise“ braucht eine Anmerkung, was fehlt
   - jede Karte aus daten/karten.js (ohne eigene) und jeder Clan kommt vor; ohne Eintrag in der Liste gelten sie als „offen“
   - schreibt regelliste.html (Übersicht zum Öffnen im Browser) und endet mit Fehlercode, wenn etwas nicht stimmt */
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const wurzel = path.join(__dirname, "..");
const liste = JSON.parse(fs.readFileSync(path.join(wurzel, "daten/regeln/regelliste.json"), "utf8"));
global.window = {};
require(path.join(wurzel, "daten/karten.js"));
const D = window.RS_DATEN;

let ausgabe;
try { ausgabe = execFileSync(process.execPath, [path.join(__dirname, "regeln_pruefen.js")], { encoding: "utf8" }); }
catch (e) { ausgabe = e.stdout || ""; }
const zeilen = ausgabe.split(/\r?\n/);
const gruen = zeilen.filter(z => z.startsWith("grün ")).map(z => z.slice(5));
const rot = zeilen.filter(z => z.startsWith("ROT  ")).map(z => z.slice(5));
const fehler = [];
if (!gruen.length) fehler.push("Prüfprogramm lieferte keine grüne Zeile – lief es überhaupt?");

/* ---------- alle Einträge: Regelheft/Klarstellungen/FAQ aus der Liste, Karten und Clans aus den Daten ---------- */
const ART = { monster: "Monster", gluecksgott: "Glücksgott", kami: "Kami (Kami Unbound)", tugend: "Tugend", verbesserung: "Verbesserung",
  "kriegs-upgrade": "Kriegs-Upgrade", "winter-upgrade": "Winter-Upgrade" };
const symbol = t => String(t || "").replace(/\{SP\}/g, "SP").replace(/\{M\}/g, "Münze").replace(/\{R\}/g, "Ronin").replace(/\*\*/g, "");
const eintraege = liste.regeln.map(r => Object.assign({ art: r.bereich === "FAQ" ? "faq" : r.bereich === "Klarstellung" ? "klarstellung" : r.bereich === "Dynasty Invasion" ? "dynasty" : "regel" }, r));
D.karten.filter(k => !k.eigen).forEach(k => {
  const o = liste.karten[k.id] || {};
  eintraege.push({ art: "karte", id: "K-" + k.id, bereich: "Karte: " + (ART[k.art] || k.art),
    quelle: "Karte „" + (k.name.de || k.name.en) + "“" + ((k.vorkommen || []).length ? " (" + [...new Set(k.vorkommen.map(v => v.set || v.box))].join(", ") + ")" : ""),
    regel: symbol(k.text.de || k.text.en), wann: (k.tags && k.tags.wann) || [], status: o.status || "offen", pruefung: o.pruefung,
    anmerkung: o.anmerkung || (o.status ? "" : "Kartenwirkung noch nicht gebaut") });
});
D.clans.forEach(c => {
  const o = liste.clans[c.id] || {};
  eintraege.push({ art: "clan", id: "C-" + c.id, bereich: "Clan", quelle: "Clan " + (c.name_de || c.name_en) + (o.quelle ? " – " + o.quelle : ""),
    regel: o.regel || ((c.faehigkeit_name ? c.faehigkeit_name + ": " : "") + (c.faehigkeit_de || c.faehigkeit_en || "")), status: o.status || "offen", pruefung: o.pruefung,
    anmerkung: o.anmerkung || (o.status ? "" : "Clan-Fähigkeit noch nicht gebaut") });
});
Object.keys(liste.karten).forEach(id => { if (!D.karten.some(k => k.id === id)) fehler.push("Karte in der Liste, aber nicht in daten/karten.js: " + id); });
Object.keys(liste.clans).forEach(id => { if (!D.clans.some(c => c.id === id)) fehler.push("Clan in der Liste, aber nicht in den Daten: " + id); });

/* ---------- Regeln der Liste prüfen ---------- */
const STATUS = Object.keys(liste.status), gesehen = new Set();
eintraege.forEach(e => {
  if (gesehen.has(e.id)) fehler.push("doppelte Kennung: " + e.id);
  gesehen.add(e.id);
  if (!STATUS.includes(e.status)) fehler.push(e.id + ": unbekannter Status „" + e.status + "“");
  e.belege = (e.pruefung || []).map(p => ({ text: p, gruen: gruen.filter(g => g.includes(p)), rot: rot.filter(g => g.includes(p)) }));
  e.belege.forEach(b => {
    if (b.rot.length) fehler.push(e.id + ": Prüfung ist ROT – „" + b.text + "“");
    else if (!b.gruen.length) fehler.push(e.id + ": Prüfung nicht gefunden – „" + b.text + "“");
  });
  if (e.status === "gebaut" && !e.belege.length) fehler.push(e.id + ": „gebaut“ ohne Prüfung");
  if (e.status === "teilweise" && !e.anmerkung) fehler.push(e.id + ": „teilweise“ ohne Anmerkung, was fehlt");
});
const genutzt = new Set(); eintraege.forEach(e => e.belege.forEach(b => b.gruen.forEach(g => genutzt.add(g))));

/* ---------- zählen ---------- */
const GRUPPEN = [["regel", "Regelheft"], ["klarstellung", "Klarstellungen (FAQ 2.0)"], ["faq", "FAQ 2.0 zu Karten/Clans"], ["dynasty", "Dynasty Invasion"], ["karte", "Karten"], ["clan", "Clans"]];
const zahl = {};
GRUPPEN.forEach(([g]) => { zahl[g] = { gesamt: 0 }; STATUS.forEach(s => (zahl[g][s] = 0)); });
eintraege.forEach(e => { zahl[e.art].gesamt++; zahl[e.art][e.status]++; });
const summe = { gesamt: eintraege.length }; STATUS.forEach(s => (summe[s] = eintraege.filter(e => e.status === s).length));

/* ---------- Seite schreiben ---------- */
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const STATUS_TEXT = { gebaut: "gebaut", teilweise: "teilweise", offen: "offen", ausserhalb: "außerhalb" };
const balken = z => '<div class="balken">' + STATUS.map(s => z[s] ? '<span class="b-' + s + '" style="flex:' + z[s] + '" title="' + STATUS_TEXT[s] + ": " + z[s] + '">' + z[s] + "</span>" : "").join("") + "</div>";
const jetzt = new Date(), datum = jetzt.toLocaleDateString("de-DE") + " " + jetzt.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Regel-Liste</title>
<style>
:root { --papier: #f3ede2; --flaeche: #fbf8f2; --tinte: #1e1a16; --leise: #6b6259; --linie: #d8ccb8; --gebaut: #2f7d32; --teilweise: #c98a14; --offen: #b3392f; --ausserhalb: #6d6a8a; }
@media (prefers-color-scheme: dark) { :root { --papier: #15120f; --flaeche: #1f1b16; --tinte: #f1eadf; --leise: #b3a898; --linie: #3a332b; } }
* { box-sizing: border-box; }
body { margin: 0; padding: 16px; background: var(--papier); color: var(--tinte); font: 15px/1.45 "Segoe UI", system-ui, sans-serif; }
main { max-width: 1100px; margin: 0 auto; }
h1 { margin: 0 0 2px; } .timestamps { color: var(--leise); font-size: .85rem; margin-bottom: 12px; }
.erkl { color: var(--leise); max-width: 70ch; }
.uebersicht { display: grid; gap: 6px; margin: 14px 0; }
.ue-zeile { display: grid; grid-template-columns: 190px 1fr 60px; gap: 10px; align-items: center; }
.balken { display: flex; height: 22px; border-radius: 6px; overflow: hidden; background: var(--linie); }
.balken span { color: #fff; font-size: .75rem; font-weight: 700; display: flex; align-items: center; justify-content: center; min-width: 22px; }
.b-gebaut { background: var(--gebaut); } .b-teilweise { background: var(--teilweise); } .b-offen { background: var(--offen); } .b-ausserhalb { background: var(--ausserhalb); }
.werkzeug { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 12px 0; position: sticky; top: 0; background: var(--papier); padding: 8px 0; z-index: 2; }
.werkzeug button { border: 1px solid var(--linie); background: var(--flaeche); color: var(--tinte); border-radius: 999px; padding: 4px 12px; cursor: pointer; font: inherit; }
.werkzeug button.an { background: var(--tinte); color: var(--papier); }
.werkzeug input { flex: 1; min-width: 180px; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--linie); background: var(--flaeche); color: var(--tinte); font: inherit; }
table { width: 100%; border-collapse: collapse; background: var(--flaeche); border-radius: 10px; overflow: hidden; table-layout: fixed; }
th, td { text-align: left; vertical-align: top; padding: 6px 8px; border-bottom: 1px solid var(--linie); overflow-wrap: anywhere; }
th:nth-child(1) { width: 92px; } th:nth-child(2) { width: 24%; } th:nth-child(4) { width: 92px; }
th { font-size: .8rem; color: var(--leise); }
td.id { white-space: nowrap; font-family: Consolas, monospace; font-size: .8rem; }
.chip { display: inline-block; padding: 1px 8px; border-radius: 999px; color: #fff; font-size: .75rem; font-weight: 700; white-space: nowrap; }
.s-gebaut { background: var(--gebaut); } .s-teilweise { background: var(--teilweise); } .s-offen { background: var(--offen); } .s-ausserhalb { background: var(--ausserhalb); }
.quelle, .anm, .wann { color: var(--leise); font-size: .82rem; }
.belege { margin: 4px 0 0; padding: 0; list-style: none; font-size: .78rem; }
.belege li::before { content: "✓ "; color: var(--gebaut); font-weight: 700; }
.fehler { border: 2px solid var(--offen); border-radius: 10px; padding: 8px 12px; margin: 12px 0; }
@media (max-width: 640px) { .ue-zeile { grid-template-columns: 1fr; } td.id, th:nth-child(1) { display: none; } th:nth-child(2) { width: 30%; } th:nth-child(4) { width: 76px; } }
</style></head><body><main>
<h1>Regel-Liste</h1>
<div class="timestamps">Erstellt: ${esc(datum)} · Stand der Liste ${esc(liste.stand)} · erzeugt von werkzeuge/regelliste_pruefen.js</div>
<p class="erkl">${esc(liste.erklaerung)}</p>
${fehler.length ? '<div class="fehler"><b>' + fehler.length + " Fehler in der Liste:</b><ul>" + fehler.map(f => "<li>" + esc(f) + "</li>").join("") + "</ul></div>" : ""}
<section class="uebersicht">
${GRUPPEN.map(([g, name]) => '<div class="ue-zeile"><b>' + esc(name) + "</b>" + balken(zahl[g]) + "<span>" + zahl[g].gesamt + "</span></div>").join("\n")}
<div class="ue-zeile"><b>Alle zusammen</b>${balken(summe)}<span>${summe.gesamt}</span></div>
</section>
<p class="erkl">${STATUS.map(s => '<span class="chip s-' + s + '">' + STATUS_TEXT[s] + "</span> " + esc(liste.status[s])).join("<br>")}</p>
<div class="werkzeug">${["alle"].concat(STATUS).map(s => '<button type="button" data-filter="' + s + '"' + (s === "alle" ? ' class="an"' : "") + ">" + (s === "alle" ? "alle" : STATUS_TEXT[s]) + "</button>").join("")}
<input type="search" id="suche" placeholder="Suchen (Text, Karte, Seite …)"></div>
<table><thead><tr><th>Nr.</th><th>Bereich</th><th>Regel</th><th>Status</th></tr></thead><tbody>
${eintraege.map(e => '<tr data-status="' + e.status + '"><td class="id">' + esc(e.id) + "</td><td>" + esc(e.bereich) + '<div class="quelle">' + esc(e.quelle) + "</div></td><td>" + esc(e.regel) +
  (e.wann && e.wann.length ? '<div class="wann">Zeitpunkt: ' + esc(e.wann.join(", ")) + "</div>" : "") + (e.anmerkung ? '<div class="anm">' + esc(e.anmerkung) + "</div>" : "") +
  (e.belege.length ? '<ul class="belege">' + e.belege.map(b => "<li>" + esc(b.gruen[0] || b.text) + "</li>").join("") + "</ul>" : "") +
  '</td><td><span class="chip s-' + e.status + '">' + STATUS_TEXT[e.status] + "</span></td></tr>").join("\n")}
</tbody></table>
</main>
<script>
const knoepfe = document.querySelectorAll("[data-filter]"), suche = document.getElementById("suche");
let filter = "alle";
function zeigen() { const q = suche.value.trim().toLowerCase();
  document.querySelectorAll("tbody tr").forEach(tr => { tr.hidden = (filter !== "alle" && tr.dataset.status !== filter) || (q && !tr.textContent.toLowerCase().includes(q)); }); }
knoepfe.forEach(b => b.addEventListener("click", () => { filter = b.dataset.filter; knoepfe.forEach(x => x.classList.toggle("an", x === b)); zeigen(); }));
suche.addEventListener("input", zeigen);
</script>
</body></html>
`;
fs.writeFileSync(path.join(wurzel, "regelliste.html"), html, "utf8");

/* ---------- Bericht in der Konsole ---------- */
console.log("Regel-Liste: " + summe.gesamt + " Einträge – " + STATUS.map(s => STATUS_TEXT[s] + " " + summe[s]).join(", "));
GRUPPEN.forEach(([g, name]) => console.log("  " + name.padEnd(24) + String(zahl[g].gesamt).padStart(4) + "  " + STATUS.map(s => STATUS_TEXT[s] + " " + zahl[g][s]).join(", ")));
console.log("  Prüfungen im Prüfprogramm: " + gruen.length + " grün, " + rot.length + " rot; davon in der Liste als Beleg genannt: " + genutzt.size);
if (fehler.length) { console.log("\n" + fehler.length + " FEHLER:"); fehler.forEach(f => console.log("  " + f)); }
else console.log("\nListe stimmig – jede „gebaut“-Regel hat eine grüne Prüfung.");
process.exit(fehler.length ? 1 : 0);
