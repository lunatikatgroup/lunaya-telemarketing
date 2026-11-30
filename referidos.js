/* Conteos del reporte de referidos y origen de la base (nueva vs vieja).
   Cuenta lo reportado en el periodo: la cita, el reporte de la telemarketer,
   el prospecto y el abordaje. No mira si el teléfono ya existía.
   Solo cuentan como nuevos los de origenBase "nuevo".
   No cuenta la base vieja: origenBase "vieja", tipo "base", o la fuente
   "Clientes antiguos" / "Clientes del sistema" cuando no la marcaron como
   referencia nueva, abordaje o referencia vieja.
   Legacy sin origenBase: las listas o cantidades que anotó la telemarketer
   o el socio sin clasificar se tratan como vieja; las referencias de una
   cita (refsDemo), los que jugaron la ruleta, los de la hoja de un cliente
   (4 en 14) y los marcados nueva/abordaje/vieja (referencia, no base) se
   tratan como nuevo.
   Si el socio anota el número en la cita y la telemarketer anota esas mismas
   referencias el mismo día, cuenta una sola vez (la cifra mayor). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Referidos = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const FUENTE_VIEJA = /clientes antiguos|base vieja|base de datos vieja|clientes del sistema/;
  const FUENTE_NUEVA = /^(4\/14|abordajes?|anuncio meta|ruleta)$/;

  function fuenteDe(f) {
    return String((f && (f.source || f.fuente)) || "").toLowerCase().trim();
  }
  function origenDeBase(f) {
    if (!f) return "vieja";
    if (f.origenBase === "vieja" || f.origenBase === "nuevo") return f.origenBase;
    if (f.tipo === "base" || f.clase === "base") return "vieja";
    const s = fuenteDe(f);
    const fuenteVieja = FUENTE_VIEJA.test(s);
    if (fuenteVieja && f.tipo !== "nueva" && f.tipo !== "abordaje" && f.tipo !== "vieja") return "vieja";
    if (f.clase === "cita" || f.clase === "prospecto") return "nuevo";
    if (f.kind === "hoja" || f.kind === "jugador") return "nuevo";
    if (f.clase === "abordaje" || f.tipo === "nueva" || f.tipo === "abordaje" || f.tipo === "vieja") return "nuevo";
    /* Cantidad o lista cargada sin clasificar: no se asume nueva. */
    return "vieja";
  }
  function esBaseVieja(f) { return origenDeBase(f) === "vieja"; }

  /* Citas: heredan origenBase del prospecto o de la lista. Legacy sin campo:
     fuente de clientes antiguos/sistema → vieja; Meta, ruleta, 4/14, abordaje
     o lead de juego/hoja → nuevo; el resto queda "sin" (no se mezcla con las nuevas). */
  function origenCita(a, lead) {
    if (!a || a.tipoVisita === "servicio") return "sin";
    if (a.origenBase === "vieja" || a.origenBase === "nuevo") return a.origenBase;
    if (lead && (lead.origenBase === "vieja" || lead.origenBase === "nuevo")) return lead.origenBase;
    if (lead && (lead.kind === "jugador" || lead.kind === "hoja")) return "nuevo";
    if (a.lead === "meta") return "nuevo";
    const s = fuenteDe(a);
    if (FUENTE_VIEJA.test(s)) return "vieja";
    if (FUENTE_NUEVA.test(s) || /anuncio meta|ruleta|4\/14/.test(s)) return "nuevo";
    return "sin";
  }
  function partirCitas(filas, leadDe) {
    const out = { nueva: 0, vieja: 0, sin: 0, demosNueva: 0, demosVieja: 0, demosSin: 0, ventasNueva: 0, ventasVieja: 0, ventasSin: 0 };
    (filas || []).forEach(item => {
      const a = item && item.a ? item.a : item;
      const id = item && item.id;
      const lead = typeof leadDe === "function" ? leadDe(id, a) : (item && item.lead) || null;
      const o = origenCita(a, lead);
      const k = o === "vieja" ? "vieja" : o === "nuevo" ? "nueva" : "sin";
      out[k === "nueva" ? "nueva" : k === "vieja" ? "vieja" : "sin"]++;
      if (a && a.status === "hecha") out["demos" + (k === "nueva" ? "Nueva" : k === "vieja" ? "Vieja" : "Sin")]++;
      if (a && a.sale && (a.saleStatus || "pendiente") !== "cancelada") out["ventas" + (k === "nueva" ? "Nueva" : k === "vieja" ? "Vieja" : "Sin")]++;
    });
    return out;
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
  return { esBaseVieja, origenDeBase, origenCita, partirCitas, contar, FUENTE_VIEJA };
});
