/* Ventas de la quincena para la líder del programa (Carly).
   Dirección, distribuidores y telemarketers normales no entran.
   Solo arma listas con citas y personas que ya están en memoria.
   No consulta la base y no calcula lo que se paga. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Ventas = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const DIST = "Socio distribuidor";
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  function esDistribuidor(p) {
    return !!(p && p.role === "socio" && p.tipo === DIST);
  }

  /* Solo la líder del programa: telemarketer, marcada líder y sin upline.
     Dirección (admin), un distribuidor y una telemarketer normal no entran. */
  function puedeVer(p) {
    if (!p || esDistribuidor(p)) return false;
    return p.role === "tele" && !!p.lider && !p.upline;
  }

  function addDays(d, n) {
    const p = String(d || "").split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n, 12)).toISOString().slice(0, 10);
  }

  function addMonths(d, n) {
    const p = String(d || "").split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1 + n, 1, 12)).toISOString().slice(0, 10);
  }

  /* q1 = 1 al 15 (hasta exclusivo el 16). q2 = 16 al último día (hasta exclusivo el día 1 del mes siguiente). */
  function corte(mes, mitad) {
    if (!/^\d{4}-\d{2}$/.test(mes || "")) return null;
    const m1 = mes + "-01";
    const nx = addMonths(m1, 1);
    const nombre = (MESES[+mes.slice(5) - 1] || "") + " " + mes.slice(0, 4);
    if (mitad === "q2") {
      const fin = addDays(nx, -1);
      const dia = +fin.slice(8);
      return { mitad: "q2", desde: mes + "-16", hasta: nx, desdeDia: 16, hastaDia: dia, etiqueta: "16 al " + dia + " de " + nombre };
    }
    return { mitad: "q1", desde: m1, hasta: mes + "-16", desdeDia: 1, hastaDia: 15, etiqueta: "1 al 15 de " + nombre };
  }

  function estadoDe(a) {
    const st = a && a.saleStatus;
    if (st === "aprobada" || st === "cancelada") return st;
    return "pendiente";
  }

  function esVenta(a) {
    return !!(a && a.sale && a.tipoVisita !== "servicio");
  }

  function telesPrograma(members) {
    return Object.entries(members || {})
      .filter(function (pair) { const m = pair[1]; return !!(m && m.role === "tele" && !m.upline); })
      .map(function (pair) { return { id: pair[0], name: pair[1].name || "" }; })
      .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "es"); });
  }

  function vacio(t) {
    return { id: t.id, name: t.name || "", aprobadas: 0, pendientes: 0, canceladas: 0, total: 0 };
  }

  /* Cada telemarketer del arreglo entra, aunque su total sea 0. La venta cuenta por teleId y por la fecha de la cita (when). */
  function resumen(teles, appts, desdeMs, hastaMs) {
    const ids = {};
    (teles || []).forEach(function (t) { ids[t.id] = vacio(t); });
    Object.values(appts || {}).forEach(function (a) {
      if (!esVenta(a) || !ids[a.teleId]) return;
      const when = +a.when || 0;
      if (!(when >= desdeMs && when < hastaMs)) return;
      const row = ids[a.teleId];
      const st = estadoDe(a);
      if (st === "aprobada") row.aprobadas++;
      else if (st === "cancelada") row.canceladas++;
      else row.pendientes++;
      row.total++;
    });
    return (teles || []).map(function (t) { return ids[t.id]; });
  }

  function textoProducto(a) {
    const p = a && (a.producto != null && a.producto !== "" ? a.producto : a.productos);
    if (p == null || p === "") return "";
    if (Array.isArray(p)) return p.map(function (x) { return String(x || "").trim(); }).filter(Boolean).join(", ");
    return String(p).trim();
  }

  function detalle(appts, teleId, desdeMs, hastaMs, hooks) {
    const h = hooks || {};
    const nombre = typeof h.nombre === "function" ? h.nombre : function (a) { return (a && (a.client || a.nomVenta)) || "(sin nombre)"; };
    const dist = typeof h.dist === "function" ? h.dist : function (a) { return (a && (a.pasoPor || a.socioId)) || ""; };
    const out = [];
    Object.entries(appts || {}).forEach(function (pair) {
      const id = pair[0], a = pair[1];
      if (!esVenta(a) || a.teleId !== teleId) return;
      const when = +a.when || 0;
      if (!(when >= desdeMs && when < hastaMs)) return;
      out.push({
        id: id,
        when: when,
        cliente: nombre(a),
        monto: +a.amount || 0,
        producto: textoProducto(a),
        socioId: a.socioId || "",
        distId: dist(a) || "",
        estado: estadoDe(a)
      });
    });
    out.sort(function (x, y) { return y.when - x.when || String(x.cliente).localeCompare(String(y.cliente), "es"); });
    return out;
  }

  return {
    esDistribuidor: esDistribuidor,
    puedeVer: puedeVer,
    corte: corte,
    estadoDe: estadoDe,
    telesPrograma: telesPrograma,
    resumen: resumen,
    detalle: detalle
  };
});
