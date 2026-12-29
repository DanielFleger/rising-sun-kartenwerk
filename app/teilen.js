/* Teilen-Code: Zustand -> kurzer Text und zurück. Gepackt mit der eingebauten Browser-Kompression
   (deflate), sonst ungepackt. "RS2…" = gepackt, nur Buchstaben und Ziffern (übersteht Discord, das „_“ als Kursiv liest);
   "RS1." = gepackt in Base64 (ältere Codes, werden weiter gelesen), "RS0." = ungepackt. Kaputte Codes werfen einen Fehler. */
(function (RS) {
  "use strict";
  const b64 = bytes => {
    let s = ""; bytes.forEach(b => (s += String.fromCharCode(b)));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const unb64 = text => {
    const s = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4));
    return Uint8Array.from(s, c => c.charCodeAt(0));
  };
  async function durch(strom, bytes) {
    const antwort = new Response(new Blob([bytes]).stream().pipeThrough(strom));
    return new Uint8Array(await antwort.arrayBuffer());
  }
  const kannPacken = typeof CompressionStream !== "undefined";
  const AL = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  function b62(bytes) {                                          // leading 0x01 keeps leading zero bytes
    let n = BigInt("0x01" + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("")), s = "";
    while (n > 0n) { s = AL[Number(n % 62n)] + s; n /= 62n; }
    return s;
  }
  function unb62(text) {
    let n = 0n;
    for (const ch of text) { const i = AL.indexOf(ch); if (i < 0) throw new Error("x"); n = n * 62n + BigInt(i); }
    const hex = n.toString(16).slice(1);
    return Uint8Array.from(hex.match(/../g) || [], h => parseInt(h, 16));
  }

  RS.teilen = {
    /* Link zur Tierlist: online die eigene Adresse, lokal (Datei oder localhost) die öffentliche Seite */
    link(code, ansicht) {
      const lokal = location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
      const basis = lokal ? RS.OEFFENTLICH : location.origin + location.pathname;      // Freunde brauchen immer die öffentliche Adresse
      return basis + "#" + (ansicht || "tierlist") + "&t=" + code;
    },
    async verpacken(objekt) {
      const roh = new TextEncoder().encode(JSON.stringify(objekt));
      if (kannPacken) return "RS2" + b62(await durch(new CompressionStream("deflate-raw"), roh));
      return "RS0." + b64(roh);
    },
    async entpacken(code) {
      code = String(code || "").trim();
      const treffer = code.match(/RS([01])\.([A-Za-z0-9_-]+)/) || code.match(/RS(2)([0-9A-Za-z]+)/);
      if (!treffer) throw new Error(RS.t("err.keinCode"));
      try {
        let bytes = treffer[1] === "2" ? unb62(treffer[2]) : unb64(treffer[2]);
        if (treffer[1] !== "0") {
          if (!kannPacken) throw new Error(RS.t("err.packen"));
          bytes = await durch(new DecompressionStream("deflate-raw"), bytes);
        }
        return JSON.parse(new TextDecoder().decode(bytes));
      } catch (e) {
        throw new Error(RS.t("err.kaputt"));
      }
    }
  };
})(window.RS);
