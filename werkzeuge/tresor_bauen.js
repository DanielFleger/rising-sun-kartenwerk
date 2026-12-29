#!/usr/bin/env node
/* Builds tresor/: every file under bilder/ and daten/ encrypted with the group password (AES-GCM 256, key via
   PBKDF2-SHA256). File names are hashes, so the public repo shows neither content nor names.
   Unchanged files keep their encrypted file (local state in .tresor-stand.json, never committed), so a commit only
   carries what really changed.

   node werkzeuge/tresor_bauen.js --passwort-datei <file>          build / update
   node werkzeuge/tresor_bauen.js --passwort-datei <file> --neu    new password: everything again
   node werkzeuge/tresor_bauen.js --pruefen                         only scan the files git would publish for plain text */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { execSync } = require("child_process");
const WURZEL = path.join(__dirname, ".."), TRESOR = path.join(WURZEL, "tresor"), STAND = path.join(WURZEL, ".tresor-stand.json");
const ORDNER = ["bilder", "daten"];
const RUNDEN = 600000;   // source: OWASP Password Storage Cheat Sheet, PBKDF2-HMAC-SHA256 recommendation (searched 29.12.2026)
const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };

function alleDateien(ordner) {
  const aus = [];
  (function gehe(rel) {
    for (const e of fs.readdirSync(path.join(WURZEL, rel), { withFileTypes: true })) {
      const r = rel + "/" + e.name;
      if (e.isDirectory()) gehe(r); else aus.push(r);
    }
  })(ordner);
  return aus;
}

/* Plain-text check on exactly what git would publish: no card text, clan ability, image or source quote may appear */
function pruefen() {
  global.window = global;
  const saetze = new Set();
  const mitOriginalen = fs.existsSync(path.join(WURZEL, "daten/karten.js"));   // without originals only folders and file types are checked
  if (mitOriginalen) { require(path.join(WURZEL, "daten/karten.js")); require(path.join(WURZEL, "daten/gruppen-clans.js")); }
  const D = window.RS_DATEN || { karten: [], clans: [] };
  D.karten.forEach(k => ["en", "de"].forEach(l => { const t = k.text && k.text[l]; if (t && t.length > 24) saetze.add(t.slice(0, 40)); }));
  D.clans.concat(window.RS_GRUPPEN_CLANS || []).forEach(c => ["faehigkeit_en", "faehigkeit_de"].forEach(f => { if (c[f] && c[f].length > 24) saetze.add(c[f].slice(0, 40)); }));
  const dateien = execSync("git ls-files --cached --others --exclude-standard", { cwd: WURZEL, encoding: "utf8" }).split("\n").filter(Boolean);
  const funde = [];
  for (const d of dateien) {
    if (/^(bilder|daten|quellen|pruefung|recherche)\//.test(d) || d === "PLAN.md" || d === "regelliste.html") funde.push(d + ": Ordner/Datei darf nicht veröffentlicht werden");
    if (/\.(jpe?g|png|webp|gif|pdf)$/i.test(d)) { funde.push(d + ": Bilddatei im Klartext"); continue; }
    if (d.startsWith("tresor/")) continue;
    const t = fs.readFileSync(path.join(WURZEL, d), "utf8");
    for (const s of saetze) if (t.includes(s)) { funde.push(d + ": enthält Text „" + s + "…“"); break; }
    if (/github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{30,}/.test(t)) funde.push(d + ": enthält einen GitHub-Schlüssel im Klartext");
  }
  return { geprueft: dateien.length, saetze: saetze.size, funde };
}

if (process.argv.includes("--pruefen")) {
  const r = pruefen();
  console.log("Geprüft: " + r.geprueft + " Dateien gegen " + r.saetze + " Text-Anfänge.");
  if (r.funde.length) { console.log("KLARTEXT GEFUNDEN – nicht veröffentlichen:\n  " + r.funde.join("\n  ")); process.exit(1); }
  console.log("Kein Klartext gefunden."); process.exit(0);
}

(async () => {
  const pwDatei = arg("--passwort-datei");
  if (!pwDatei) throw new Error("--passwort-datei fehlt");
  const passwort = fs.readFileSync(pwDatei, "utf8").split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith("#"))[0];
  if (!passwort || passwort.length < 12) throw new Error("Kennwort fehlt oder ist kürzer als 12 Zeichen");
  const neu = process.argv.includes("--neu") || !fs.existsSync(path.join(TRESOR, "schluessel.json"));
  fs.mkdirSync(TRESOR, { recursive: true });
  let meta = neu ? null : JSON.parse(fs.readFileSync(path.join(TRESOR, "schluessel.json"), "utf8"));
  if (!meta) meta = { v: 1, salt: crypto.randomBytes(16).toString("base64"), runden: RUNDEN, namensalz: crypto.randomBytes(16).toString("hex") };
  const basis = await crypto.webcrypto.subtle.importKey("raw", Buffer.from(passwort, "utf8"), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.webcrypto.subtle.deriveKey({ name: "PBKDF2", salt: Buffer.from(meta.salt, "base64"), iterations: meta.runden, hash: "SHA-256" },
    basis, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const zu = async bytes => { const iv = crypto.randomBytes(12); return Buffer.concat([iv, Buffer.from(await crypto.webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes))]); };
  if (!neu) {                                                   // same password? the probe must open
    const b = Buffer.from(meta.probe, "base64");
    try { await crypto.webcrypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, key, b.subarray(12)); }
    catch (e) { throw new Error("Kennwort passt nicht zum vorhandenen Tresor – für ein neues Kennwort --neu angeben"); }
  } else meta.probe = (await zu(Buffer.from("rising-sun-kartenwerk", "utf8"))).toString("base64");

  const stand = !neu && fs.existsSync(STAND) ? JSON.parse(fs.readFileSync(STAND, "utf8")) : {};
  const name = p => crypto.createHash("sha256").update(meta.namensalz + ":" + p).digest().subarray(0, 16).toString("hex");
  const jetzt = {}; let neuVerschl = 0, gleich = 0;
  // what the app uses = what the private branch main tracks under bilder/ and daten/ (bilder/schnitt/ etc. stay out)
  let liste;
  try { liste = execSync("git ls-tree -r --name-only main -- " + ORDNER.join(" "), { cwd: WURZEL, encoding: "utf8" }).split("\n").filter(Boolean); }
  catch (e) { liste = ORDNER.flatMap(alleDateien).filter(p => !p.startsWith("bilder/schnitt/")); }
  for (const extra of ["daten/schreibschluessel.txt"]) if (!liste.includes(extra) && fs.existsSync(path.join(WURZEL, extra))) liste.push(extra);   // nur verschlüsselt im Tresor
  for (const p of liste) {
    const roh = fs.readFileSync(path.join(WURZEL, p)), sha = crypto.createHash("sha256").update(roh).digest("hex"), datei = name(p) + ".bin";
    if (stand[p] && stand[p].sha === sha && fs.existsSync(path.join(TRESOR, datei))) { jetzt[p] = stand[p]; gleich++; continue; }
    fs.writeFileSync(path.join(TRESOR, datei), await zu(roh)); jetzt[p] = { sha, datei }; neuVerschl++;   // Version (v) setzt die Inhaltsliste unten
  }
  const behalten = new Set(Object.values(jetzt).map(x => x.datei).concat(["schluessel.json", "inhalt.json"]));
  let weg = 0;
  for (const f of fs.readdirSync(TRESOR)) if (!behalten.has(f)) { fs.unlinkSync(path.join(TRESOR, f)); weg++; }   // only our own generated files
  fs.writeFileSync(path.join(TRESOR, "schluessel.json"), JSON.stringify(meta, null, 1) + "\n");
  /* Inhaltsliste für den Zwischenspeicher im Browser (sw.js): je verschlüsselter Datei eine Version (Hash der verschlüsselten
     Bytes, verrät nichts über den Inhalt) und eine Stufe – 0 = gleich nach dem Anmelden vorladen (Karten, Clans, Tierliste),
     1 = große Kartenbilder der Detailansicht, 2 = Rest (Scans, Card Maker), 3 = nie vorladen, erst bei Bedarf (nur „Als Bild“).
     Namen stehen nur gehasht darin. */
  const ZUERST = /^(daten\/(karten|gruppen-clans|wappen)\.js|daten\/regeln\/|daten\/schreibschluessel\.txt|bilder\/(karten\/klein|karten\/sauber-klein|clan-ebenen|clans|teile|brett)\/)/;
  const stufe = p => ZUERST.test(p) ? 0 : p.startsWith("bilder/karten/sauber/") ? 1 : p.startsWith("daten/") || p.startsWith("bilder/fotos-daniel/") ? 3 : 2;
  const inhalt = {};
  for (const [p, x] of Object.entries(jetzt)) {
    if (!x.v) x.v = crypto.createHash("sha256").update(fs.readFileSync(path.join(TRESOR, x.datei))).digest("hex").slice(0, 12);
    inhalt[x.datei.replace(/\.bin$/, "")] = [x.v, stufe(p)];
  }
  fs.writeFileSync(path.join(TRESOR, "inhalt.json"), JSON.stringify(inhalt) + "\n");
  fs.writeFileSync(STAND, JSON.stringify(jetzt));
  console.log("Tresor: " + Object.keys(jetzt).length + " Dateien (" + neuVerschl + " neu verschlüsselt, " + gleich + " unverändert, " + weg + " entfernt).");
})().catch(e => { console.error("FEHLER: " + e.message); process.exit(1); });
