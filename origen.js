/* De dónde salió cada prospecto (Leads).
   Regla de Katerine: es de Meta SOLO quien jugó directo en un link de anuncio (anuncio o sorteo).
   Lo que llega por el link de un cliente (4 en 14, link desde una cita, la amiga que reenvió su link,
   aunque esa persona haya llegado por un anuncio), la hoja/cuaderno y la campaña por mensaje son referidos, no Meta. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Origen = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const esAd = j => !!(j && (j.anuncio || j.sorteo));
  /* Tipo: "meta" | "cliente" | "amiga" | "hoja" | "campana" */
  function tipo(l, juegos) {
    if (!l) return "";
    const J = juegos || {}, j = J[l.code];
    if (l.kind === "hoja") return "hoja";
    if (j) {
      if (esAd(j)) return "meta";
      if (j.kind === "campana") return "campana";
      if (j.kind === "amiga") return "amiga";
      return "cliente";
    }
    /* Sin el link a la mano: el sorteo solo existe en anuncios; si no, por el nombre del anuncio */
    if (String(l.prize || "").startsWith("Sorteo:")) return "meta";
    if (/anuncio|(^|[^a-z])meta([^a-z]|$)/i.test(String(l.ref || ""))) return "meta";
    return "cliente";
  }
  const grupo = t => (t === "meta" ? "meta" : "ref");
  /* Raíz para agrupar «por cliente»: sube por los links de amigas, pero nunca hasta un anuncio
     (la amiga de alguien que llegó por un anuncio es referida de esa persona, no del anuncio) */
  function raizRef(code, juegos) {
    const J = juegos || {}; let c = code, k = 0;
    while (J[c] && J[c].padre && J[J[c].padre] && !esAd(J[J[c].padre]) && k++ < 10) c = J[c].padre;
    return c;
  }
  const ETQ = {
    meta: { e: "📣", t: "Facebook · Anuncio Meta", c: "#be185d" },
    cliente: { e: "👥", t: "4 en 14", c: "#15803d" },
    amiga: { e: "👭", t: "Referida", c: "#0f766e" },
    hoja: { e: "📋", t: "Hoja / cuaderno", c: "#7c3aed" },
    campana: { e: "✉️", t: "Campaña por mensaje", c: "#1d4ed8" }
  };
  /* Texto de la etiqueta. ref = nombre del cliente o del anuncio; deCita = el link salió de una cita */
  function etiqueta(t, ref, deCita) {
    const x = ETQ[t] || ETQ.cliente; const r = String(ref || "").trim();
    if (t === "meta") return x.e + " " + x.t;
    if (t === "cliente") return x.e + " 4 en 14 de " + (r || "un cliente") + (deCita ? " · de una cita" : "");
    if (t === "amiga") return x.e + " Referida de " + (r || "una amiga");
    if (t === "hoja") return x.e + " Hoja / cuaderno" + (r ? " de " + r : "");
    return x.e + " " + x.t;
  }
  const color = t => (ETQ[t] || ETQ.cliente).c;
  /* Color fijo por distribuidor (sale de su id, siempre el mismo) */
  const PAL = ["#b45309", "#0369a1", "#7c2d12", "#4d7c0f", "#6d28d9", "#be123c", "#0e7490", "#a16207", "#1e40af", "#9d174d"];
  function colorSocio(id) { let h = 0; const s = String(id || ""); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return PAL[h % PAL.length]; }
  /* Cuenta por socio y por grupo: {socioId: {meta:{n,nuevos}, ref:{n,nuevos}}} */
  function contar(leads, juegos) {
    const o = {};
    (leads || []).forEach(l => { const g = grupo(tipo(l, juegos)); const s = String(l.socioId || "");
      const b = o[s] || (o[s] = { meta: { n: 0, nuevos: 0 }, ref: { n: 0, nuevos: 0 } });
      b[g].n++; if (l.status === "nuevo") b[g].nuevos++; });
    return o;
  }
  /* Programa del 4 en 14: link de un cliente (inscrito o desde una cita), no anuncio, no campaña, no link de amiga */
  const es4en14 = j => !!j && !esAd(j) && j.kind !== "campana" && j.kind !== "amiga";
  /* Anuncio activo (se está promocionando): no terminó (until), no está pausado en Meta (si Lunaya lo creó y sabe su estado)
     y tuvo movimiento en los últimos `dias` días (creado o con un prospecto nuevo). */
  function adActivo(code, j, ultimoLead, anuncios, now, dias) {
    if (!esAd(j)) return false;
    if (j.until && j.until < now) return false;
    const docs = Object.values(anuncios || {}).filter(a => a && a.code === code);
    if (docs.some(a => a.estado === "ACTIVE")) return true;
    if (docs.length) return false;
    const ult = Math.max(+j.createdAt || 0, +ultimoLead || 0);
    return now - ult <= (dias || 14) * 864e5;
  }
  /* Anuncios de Meta de UNA persona (socioId). El reporte del patrocinador no mezcla los de sus emprendedores. */
  function adsDe(juegos, uid) {
    return Object.entries(juegos || {}).filter(([, j]) => esAd(j) && j.socioId === uid)
      .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  }
  /* El resumen ajustado de Dirección (config.adResumen) solo aplica al reporte de Katerine, nunca al de un distribuidor o emprendedor. */
  function usarResumenAd(esDueña, vistaEmp) { return !!esDueña && !vistaEmp; }
  function aplicarResumenAd(T, GT, RS, usar) {
    const TS = Object.assign({}, T || {});
    let GS = GT;
    if (usar && RS) {
      ["leads", "citas", "demos", "ventas", "monto", "aprob", "montoAp", "refs"].forEach(k => {
        /* Lo escrito a mano es el punto de partida: se le suma lo que Lunaya contó desde que se guardó (RS.base = lo que
           Lunaya contaba en ese momento), y nunca queda por debajo de lo que Lunaya cuenta hoy. */
        if (RS[k] !== undefined && RS[k] !== null && RS[k] !== "") {
          const auto = +(T && T[k]) || 0, b = RS.base && RS.base[k] !== undefined ? +RS.base[k] : null;
          TS[k] = Math.max(+RS[k] + (b === null ? 0 : Math.max(0, auto - b)), auto);
        }
      });
      if (RS.gasto !== undefined && RS.gasto !== null && RS.gasto !== "") GS = +RS.gasto;
    }
    return { TS, GS };
  }
  /* ===== Fechas del reporte de anuncios =====
     El periodo se corta a medianoche, hora del Pacífico (America/Los_Angeles): quien llama a estas fechas las compara con ese rango.
     Citas, demostraciones y referidos cuentan el día de la CITA (when, o createdAt si no tiene día).
     Ventas hechas, volumen hecho, ventas aprobadas y volumen aprobado cuentan el día en que se REGISTRÓ la venta
     (resultAt; si no está, el día en que se aprobó, el de la cita o el de creación). */
  function fechaCita(a) { return +(a && (a.when || a.createdAt)) || 0; }
  function fechaVenta(a) { return +(a && (a.resultAt || a.saleStatusAt || a.when || a.createdAt)) || 0; }
  /* Lo invertido en un periodo, con el historial diario de gasto-meta.json.
     historial["AAAA-MM-DD"] = {código: acumulado de Meta a esa fecha}. ini y fin (fin no incluido) y hoy son "AAAA-MM-DD".
     cur = acumulado de hoy por anuncio.
     fijo(código, fecha) = true si ese anuncio no viene de Meta cada mañana y su monto a mano ya estaba puesto antes de esa fecha
     (no cambió: en el periodo suma 0).
     Devuelve {modo, desde, per, total}:
       "exacto"  hay corte al inicio del periodo: es lo gastado de verdad (corte final − corte inicial; si el periodo sigue abierto, el final es el acumulado de hoy).
       "parcial" no hay corte al inicio: es lo gastado desde el primer corte guardado (`desde`). No es todo el periodo.
       "sin"     no alcanza para calcularlo. per vacío y total null: en pantalla es «—», con el acumulado aparte.
     Un anuncio sin corte queda en null y no entra en el total: no esconde lo que sí se conoce ni presenta su acumulado como si fuera del periodo. */
  function gastoPeriodo(o) {
    const hist = (o && o.hist) || {}, codes = (o && o.codes) || [], cur = (o && o.cur) || {};
    const fijo = (o && o.fijo) || (() => false);
    const abierto = o.hoy < o.fin;
    const r2 = n => Math.round((+n || 0) * 100) / 100;
    const val = (d, c) => {
      const h = hist[d];
      if (h && h[c] !== undefined && h[c] !== null) return +h[c] || 0;
      if (fijo(c, d)) return +cur[c] || 0;
      return null;
    };
    const finDe = c => (abierto ? (+cur[c] || 0) : val(o.fin, c));
    const calc = ini => {
      const hayCorte = !!hist[ini];
      if (!hayCorte && !codes.every(c => fijo(c, ini))) return null;
      const per = {}; let total = 0, conCorte = 0;
      for (const c of codes) {
        const s = val(ini, c), e = finDe(c);
        if (s === null || e === null) { per[c] = null; continue; }
        per[c] = r2(Math.max(0, e - s)); total += per[c];
        if (hayCorte && hist[ini][c] !== undefined && hist[ini][c] !== null) conCorte++;
      }
      /* Corte de inicio sin poder cerrar ningún anuncio de ese corte (falta el corte final): no inventar un cero. */
      if (hayCorte && conCorte === 0) return null;
      return { per, total: r2(total) };
    };
    const completo = r => !!r && codes.every(c => r.per[c] !== null);
    let r = calc(o.ini);
    if (completo(r) || (r && hist[o.ini])) return { modo: "exacto", desde: o.ini, per: r.per, total: r.total };
    const tope = abierto ? o.hoy : o.fin;
    const E = Object.keys(hist).sort().find(d => d > o.ini && d < o.fin && d <= tope);
    if (E) { r = calc(E); if (r) return { modo: "parcial", desde: E, per: r.per, total: r.total }; }
    return { modo: "sin", desde: null, per: {}, total: null };
  }
  return { esAd, es4en14, adActivo, adsDe, usarResumenAd, aplicarResumenAd, fechaCita, fechaVenta, gastoPeriodo, tipo, grupo, raizRef, etiqueta, color, colorSocio, contar, ETQ };
});
