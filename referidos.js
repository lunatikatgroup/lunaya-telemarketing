/* Conteos del reporte de referidos.
   Cuenta lo reportado en el periodo: la cita, el reporte de la telemarketer,
   el prospecto y el abordaje. No mira si el teléfono ya existía.
   No cuenta la base vieja: tipo "base", o la fuente "Clientes antiguos" /
   "Clientes del sistema" cuando no la marcaron como referencia nueva,
   abordaje o referencia vieja.
   Si el socio anota el número en la cita y la telemarketer anota esas mismas
   referencias el mismo día, cuenta una sola vez (la cifra mayor). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Referidos = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function esBaseVieja(f) {
    if (!f) return false;
    if (f.tipo === "base" || f.clase === "base") return true;
    const s = String(f.source || f.fuente || "").toLowerCase();
    const fuenteVieja = /clientes antiguos|base vieja|base de datos vieja|clientes del sistema/.test(s);
    if (!fuenteVieja) return false;
    const tipo = f.tipo || "";
    return tipo !== "nueva" && tipo !== "abordaje" && tipo !== "vieja";
  }
  function contar(filas, desde, hasta) {
    let nuevos = 0, baseVieja = 0;
    const porSocio = {};
    const box = (id) => porSocio[id] || (porSocio[id] = { nuevos: 0, baseVieja: 0 });
    const grupos = {};
    (filas || []).forEach(f => {
      const at = +f.at || 0;
      if (at < desde || at >= hasta) return;
      const n = Math.max(0, Math.round(+f.n || 0));
      if (!n) return;
      const sid = String(f.socioId || "");
      if (esBaseVieja(f)) { baseVieja += n; box(sid).baseVieja += n; return; }
      if (f.clase === "cita" || f.clase === "detalle") {
        const g = grupos[sid + "|" + (f.dia || "")] || (grupos[sid + "|" + (f.dia || "")] = { sid, cita: 0, detalle: 0 });
        if (f.clase === "cita") g.cita += n; else g.detalle += n;
        return;
      }
      nuevos += n;
      box(sid).nuevos += n;
    });
    Object.values(grupos).forEach(g => {
      const n = Math.max(g.cita, g.detalle);
      nuevos += n;
      box(g.sid).nuevos += n;
    });
    return { nuevos, baseVieja, porSocio };
  }
  return { esBaseVieja, contar };
});
