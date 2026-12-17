/* Detalle de clientes y desglose de quincena para la líder (Carly), Katerine y Andrés.
   Solo arma listas con citas que ya están en memoria. No lee Firestore y no calcula sueldos ni comisiones:
   la comisión que muestra la nómina la pone quien llama, con la fórmula que ya existe. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.DetalleTele = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const DIST = "Socio distribuidor";

  function esDistribuidor(p) {
    return !!(p && p.role === "socio" && p.tipo === DIST);
  }

  /* Nómina del programa (2%, 1% de la líder, montos y clientes de lo que cobra cada telemarketer).
     Un distribuidor no entra nunca, aunque también sea asistente o se marque líder. */
  function veNominaPrograma(p) {
    if (!p || esDistribuidor(p)) return false;
    if (p.isOwner || p.role === "admin") return true;
    if (p.role === "tele" && p.lider && !p.upline) return true;
    if (p.asistente && (p.role === "tele" || (p.role === "socio" && p.tipo !== DIST))) return true;
    return false;
  }

  /* Nombre del cliente y qué pasó con la cita (programada, demo, venta, cancelada, servicio).
     Lo ven Katerine, Andrés y la líder del programa. No es el desglose de lo que cobra la telemarketer. */
  function veDetalleCitas(p) {
    if (!p || esDistribuidor(p)) return false;
    if (p.isOwner || p.role === "admin") return true;
    if (p.role === "tele" && p.lider && !p.upline) return true;
    return false;
  }

  function enRango(ms, rg) {
    return !!(rg && ms >= rg[0] && ms < rg[1]);
  }

  /* Igual que fechaCitaTele de la app: si al rehacer el crédito pasó a quien rehizo, cuenta ese día. */
  function fechaCita(a) {
    if (!a) return 0;
    return (a.rehechoAt && a.rehechoPor && (a.teleCredit === a.rehechoPor || a.teleId === a.rehechoPor))
      ? a.rehechoAt : (a.createdAt || 0);
  }

  function movimiento(a, ahora) {
    const now = ahora == null ? 0 : ahora;
    const when = a && a.when || 0;
    if (!a) return { clave: "sin_resultado", txt: "Sin resultado" };
    if (a.tipoVisita === "servicio") {
      if (a.status === "cancelada") return { clave: "servicio_cancelado", txt: "Servicio cancelado" };
      if (a.status === "hecha") return { clave: "servicio_hecho", txt: "Servicio hecho" };
      if (when > now) return { clave: "servicio_programado", txt: "Servicio programado" };
      return { clave: "servicio_sin", txt: "Servicio sin resultado" };
    }
    if (a.status === "cancelada") return { clave: "cancelada", txt: "Cancelada" };
    if (a.status === "no_se_hizo") return { clave: "no_se_hizo", txt: "No se hizo" };
    if (a.status === "hecha") {
      if (a.sale) {
        const st = a.saleStatus || "pendiente";
        if (st === "aprobada") return { clave: "venta_aprobada", txt: "Venta aprobada" };
        if (st === "cancelada") return { clave: "venta_cancelada", txt: "Venta cancelada" };
        return { clave: "venta_pendiente", txt: "Venta pendiente" };
      }
      return { clave: "demo", txt: "Demostración hecha" };
    }
    if (when > now) return { clave: "programada", txt: "Programada" };
    return { clave: "sin_resultado", txt: "Sin resultado" };
  }

  function nombreCliente(a) {
    if (!a) return "(sin nombre)";
    if (a._priv && a.client) return String(a.client);
    if (a.nomVenta) return String(a.nomVenta);
    if (a.client) return String(a.client);
    if (a._priv === false) return "Cliente privado";
    return "(sin nombre)";
  }

  /* Citas de una telemarketer dentro del filtro de la vista.
     base "sacada": se agendó en el rango. "cita": la cita es en el rango.
     "periodo": se agendó, es, o se aprobó en el rango (lo que alimenta los conteos).
     Incluye canceladas y servicios. No lee nada: appts ya viene armado. */
  function citasDeTele(appts, teleId, rg, base, ahora, hooks) {
    const h = hooks || {};
    const fecha = typeof h.fecha === "function" ? h.fecha : fechaCita;
    const distId = typeof h.distId === "function" ? h.distId : function (a) { return a.socioId || ""; };
    const out = [];
    Object.entries(appts || {}).forEach(function (pair) {
      const id = pair[0], a = pair[1];
      if (!a || a.teleId !== teleId) return;
      if (typeof h.incluye === "function" && !h.incluye(a)) return;
      const sacada = fecha(a) || 0;
      const when = a.when || 0;
      let ok = false;
      if (base === "sacada") ok = enRango(sacada, rg);
      else if (base === "cita") ok = enRango(when, rg);
      else {
        ok = enRango(sacada, rg) || enRango(when, rg);
        if (!ok && a.sale && a.saleStatus === "aprobada" && typeof h.enCorte === "function") ok = !!h.enCorte(a, rg);
      }
      if (!ok) return;
      const mov = movimiento(a, ahora);
      out.push({
        id: id,
        nombre: nombreCliente(a),
        clave: mov.clave,
        movimiento: mov.txt,
        when: when,
        sacada: sacada,
        socioId: a.socioId || "",
        distId: distId(a) || "",
        amount: +a.amount || 0,
        tipo: a.tipoVisita || "",
        status: a.status || ""
      });
    });
    out.sort(function (x, y) { return y.when - x.when || String(x.nombre).localeCompare(String(y.nombre)); });
    return out;
  }

  /* Agrupa filas que ya traen su comisión calculada. No aplica ningún porcentaje. */
  function agruparNomina(filas) {
    const orden = [];
    const g = {};
    (filas || []).forEach(function (f) {
      const k = String(f.distId || "");
      if (!g[k]) {
        g[k] = { distId: k, dist: f.distNombre || "", filas: [] };
        orden.push(k);
      }
      if (!g[k].dist && f.distNombre) g[k].dist = f.distNombre;
      g[k].filas.push(f);
    });
    return orden.map(function (k) {
      const x = g[k];
      const apr = x.filas.filter(function (f) { return f.estado === "aprobada"; });
      return {
        distId: x.distId,
        dist: x.dist,
        filas: x.filas,
        aprobadas: apr.length,
        vol: apr.reduce(function (t, f) { return t + (+f.amount || 0); }, 0),
        comision: x.filas.reduce(function (t, f) { return t + (+f.comision || 0); }, 0)
      };
    });
  }

  return {
    esDistribuidor: esDistribuidor,
    veNominaPrograma: veNominaPrograma,
    veDetalleCitas: veDetalleCitas,
    fechaCita: fechaCita,
    movimiento: movimiento,
    nombreCliente: nombreCliente,
    citasDeTele: citasDeTele,
    agruparNomina: agruparNomina
  };
});
