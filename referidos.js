/* Cuenta referidos nuevos. No habla con Firebase.
   La misma persona (teléfono, o nombre completo si no hay teléfono) cuenta una sola vez.
   Si ya estaba en Lunaya antes del periodo, es repetido y no suma. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Referidos = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function normTel(v) {
    const d = String(v == null ? "" : v).replace(/\D/g, "");
    if (d.length === 11 && d[0] === "1") return d.slice(1);
    return d.length >= 10 ? d.slice(-10) : "";
  }
  function normNombre(v) {
    return String(v == null ? "" : v).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
  }
  function claveDe(p) {
    const tel = normTel(p && (p.tel || p.phone));
    if (tel) return "t:" + tel;
    const nom = normNombre(p && (p.nombre || p.name));
    if (nom.split(" ").filter(Boolean).length >= 2) return "n:" + nom;
    return "";
  }
  /* personas: { tel|phone, nombre|name, at, socioId }. desde inclusive, hasta exclusive. */
  function contar(personas, desde, hasta) {
    const grupos = new Map();
    (personas || []).forEach(function (p, i) {
      const clave = claveDe(p);
      if (!clave) return;
      const at = Number.isFinite(+p.at) ? +p.at : 0;
      let g = grupos.get(clave);
      if (!g) g = { primero: at, socio: String(p.socioId || ""), enPeriodo: 0 };
      if (!g.visto || (at && at < g.primero)) { g.primero = at; g.socio = String(p.socioId || ""); g.visto = true; }
      if (at >= desde && at < hasta) g.enPeriodo++;
      grupos.set(clave, g);
      void i;
    });
    const porSocio = {};
    let nuevos = 0, repetidos = 0;
    grupos.forEach(function (g) {
      if (!g.enPeriodo) return;
      const box = porSocio[g.socio] || (porSocio[g.socio] = { nuevos: 0, repetidos: 0 });
      const esNuevo = g.primero >= desde && g.primero < hasta;
      if (esNuevo) {
        nuevos++;
        box.nuevos++;
        if (g.enPeriodo > 1) { const extra = g.enPeriodo - 1; repetidos += extra; box.repetidos += extra; }
      } else {
        repetidos += g.enPeriodo;
        box.repetidos += g.enPeriodo;
      }
    });
    return { nuevos: nuevos, repetidos: repetidos, porSocio: porSocio };
  }
  return { normTel: normTel, normNombre: normNombre, contar: contar };
});
