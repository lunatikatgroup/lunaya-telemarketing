/* Lector de CSV y JSON pegado. Respeta comillas: "FP3K,PLUS,3500" es una sola columna. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Tabla = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function texto(v) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim(); }
  function splitLinea(line, sep) {
    const out = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"') {
          if (line[i + 1] === '"') { cur += '"'; i++; }
          else quoted = false;
        } else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === sep) { out.push(cur); cur = ""; }
      else cur += c;
    }
    out.push(cur);
    return out;
  }
  function separador(header) {
    const n = function (sep) { return splitLinea(header, sep).length; };
    const tabs = n("\t"), semis = n(";"), commas = n(",");
    if (tabs >= semis && tabs >= commas && tabs > 1) return "\t";
    if (semis > commas && semis > 1) return ";";
    return ",";
  }
  function lineas(raw) {
    return String(raw || "").replace(/^\uFEFF/, "").split(/\r?\n/).filter(function (l) { return l.trim(); });
  }
  function parseAoa(raw) {
    const lines = lineas(raw);
    if (!lines.length) return [];
    const sep = separador(lines[0]);
    return lines.map(function (line) { return splitLinea(line, sep).map(texto); });
  }
  function parseTabla(raw) {
    const src = String(raw || "").replace(/^\uFEFF/, "").trim();
    if (!src) return [];
    if (src[0] === "[" || src[0] === "{") {
      const data = JSON.parse(src);
      return Array.isArray(data) ? data : [data];
    }
    const aoa = parseAoa(src);
    if (aoa.length < 2) return [];
    const heads = aoa[0];
    return aoa.slice(1).map(function (cols) {
      const o = {};
      heads.forEach(function (h, i) { if (h) o[h] = cols[i] == null ? "" : cols[i]; });
      return o;
    });
  }
  return { parseTabla: parseTabla, parseAoa: parseAoa, separador: separador };
});
