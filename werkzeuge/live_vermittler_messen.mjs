// Je Nostr-Vermittler aus der Trystero-Liste: Verbindung aus einer file://-Seite (wie bei doppelgeklickter index.html)
// plus eine Leseanfrage; "ok" nur, wenn der Vermittler mit EOSE/EVENT antwortet.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
// Aufruf im Repo-Ordner: node werkzeuge/live_vermittler_messen.mjs  (braucht Microsoft Edge; Liste kommt aus app/vendor/trystero-*.js)
import { tmpdir } from "node:os";
import { join } from "node:path";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const URL = process.argv[2] || "file:///" + process.cwd().split("\\").join("/") + "/index.html";
const quelle = readFileSync("app/vendor/trystero-0.25.4.js", "utf8"), liste = quelle.slice(quelle.indexOf('Ls=["basspistol'), quelle.indexOf("].map(e=>\"wss://\"+e)"));
const relais = [...liste.matchAll(/"([^"]+)"/g)].map(m => m[1]);
const port = 9335, profil = mkdtempSync(join(tmpdir(), "rs-edge-"));
const edge = spawn(EDGE, ["--headless=new", "--remote-debugging-port=" + port, "--user-data-dir=" + profil, "--no-first-run", URL], { stdio: "ignore" });
const warte = ms => new Promise(r => setTimeout(r, ms));
let ws, nr = 0; const offen = new Map();
const cdp = (method, params = {}) => new Promise(res => { const id = ++nr; offen.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
function pruefen(liste) {
  return Promise.all(liste.map(h => new Promise(r => {
    const t0 = performance.now(); let w;
    const ende = x => { clearTimeout(t); try { w.close(); } catch (e) { } r(h + " " + x + " " + Math.round(performance.now() - t0) + "ms"); };
    const t = setTimeout(() => ende("zeit"), 7000);
    try { w = new WebSocket("wss://" + h); } catch (e) { return ende("fehler"); }
    w.onerror = () => ende("fehler");
    w.onopen = () => w.send(JSON.stringify(["REQ", "rs-test", { kinds: [1], limit: 1 }]));
    w.onmessage = ev => { const m = JSON.parse(ev.data); if (m[0] === "EOSE" || m[0] === "EVENT") ende("ok"); else if (m[0] === "CLOSED" || m[0] === "NOTICE") ende("abgelehnt"); };
  })));
}
try {
  let ziele = null;
  for (let i = 0; i < 40 && !ziele; i++) { await warte(250); try { ziele = await (await fetch("http://127.0.0.1:" + port + "/json")).json(); } catch { } }
  ws = new WebSocket(ziele.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r));
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && offen.has(m.id)) { offen.get(m.id)(m.result || m); offen.delete(m.id); } });
  await warte(1500);
  const r = await cdp("Runtime.evaluate", { expression: "(" + pruefen.toString() + ")(" + JSON.stringify(relais) + ")", awaitPromise: true, returnByValue: true });
  if (r.result && Array.isArray(r.result.value)) console.log(r.result.value.join("\n"));
  else console.log(JSON.stringify(r).slice(0, 600));
} catch (e) { console.log("Fehler:", e.message); } finally { try { ws.close(); } catch { } edge.kill(); }
