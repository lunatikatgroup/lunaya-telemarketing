/* Leads de Meta por campaña o zona.
   Solo usa los leads, citas y anuncios que ya están en memoria.
   No abre listeners ni hace lecturas nuevas de Firestore. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.LeadsZona = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const CUBOS = [["todos", "Todos"], ["pendiente", "Pendientes"], ["cita", "Con cita"], ["venta", "Ventas"]];

  function lecturasExtra() { return 0; }

  function fold(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function tel10(v) {
    const d = String(v || "").replace(/\D/g, "");
    return d.length >= 10 ? d.slice(-10) : "";
  }
  function esAnuncio(j) { return !!(j && (j.anuncio || j.sorteo)); }

  /* Zona para el filtro. Bronx, Queens y el resto de la ciudad quedan en «Nueva York».
     El nombre de la campaña (Raspa Bronx, etc.) se conserva aparte. */
  function normalizar(texto) {
    const t = fold(texto);
    if (!t) return "";
    const ny = ["staten island", "bronx", "queens", "brooklyn", "manhattan", "yonkers", "nueva york", "new york"];
    if (ny.some(k => new RegExp("\\b" + k + "\\b").test(t))) return "Nueva York";
    const ca = [
      ["chula vista", "Chula Vista"],
      ["national city", "National City"],
      ["el cajon", "El Cajon"],
      ["san marcos", "San Marcos"],
      ["spring valley", "Spring Valley"],
      ["san diego", "San Diego"],
      ["escondido", "Escondido"],
      ["oceanside", "Oceanside"],
      ["los angeles", "Los Ángeles"],
      ["santee", "Santee"],
      ["riverside", "Riverside"]
    ];
    for (const [k, label] of ca) if (new RegExp("\\b" + k + "\\b").test(t)) return label;
    if (/\bvista\b/.test(t) && !/vista previa/.test(t)) return "Vista";
    return "";
  }

  function zonaAnuncio(code, anuncios) {
    let z = "";
    Object.values(anuncios || {}).forEach(a => {
      if (!z && a && a.code === code && a.zona) z = String(a.zona).trim();
    });
    return z;
  }

  function entradas(leads) {
    if (!leads) return [];
    if (Array.isArray(leads)) return leads;
    return Object.entries(leads);
  }

  function citaDe(l, appts) {
    const A = appts || {};
    if (l && l.apptId && A[l.apptId] && A[l.apptId].tipoVisita !== "servicio") return { id: l.apptId, a: A[l.apptId] };
    const t = tel10(l && (l.tel || l.phone));
    if (!t) return null;
    const at = +(l && l.at) || 0;
    let mejor = null, cuando = -1;
    Object.entries(A).forEach(([id, a]) => {
      if (!a || a.tipoVisita === "servicio" || tel10(a.phone) !== t) return;
      const cr = +a.createdAt || +a.when || 0;
      if (at > cr + 864e5) return;
      if (cr >= cuando) { cuando = cr; mejor = { id, a }; }
    });
    return mejor;
  }

  /* Una venta aprobada anterior, con el mismo teléfono, que no es la cita de este lead.
     Solo avisa. No esconde el lead: sigue en Por llamar hasta que sea cita o no le interese. */
  function avisoCliente(tel, appts, propioId) {
    const t = tel10(tel);
    if (!t) return null;
    let hit = null;
    Object.entries(appts || {}).some(([id, a]) => {
      if (id === propioId || !a || a.tipoVisita === "servicio" || !a.sale) return false;
      if ((a.saleStatus || "") !== "aprobada") return false;
      if (tel10(a.phone) !== t) return false;
      hit = a;
      return true;
    });
    if (!hit) return null;
    return { cuenta: String(hit.cuenta || "").trim(), lugar: String(hit.city || "").trim() };
  }
  function yaEsCliente(tel, appts, propioId) { return !!avisoCliente(tel, appts, propioId); }

  /* La marca puede venir de una venta aprobada o de la nota («Ya es cliente · cuenta …»). */
  function marcaYaCliente(lead, appts, propioId) {
    const id = propioId !== undefined ? propioId : (lead && lead.apptId);
    const av = avisoCliente(lead && (lead.tel || lead.phone), appts, id);
    const enNota = /ya es cliente/i.test(String((lead && lead.notes) || ""));
    if (!av && !enNota) return null;
    return { yaCliente: true, cuenta: av ? av.cuenta : "", lugar: av ? av.lugar : "", enNota: !av && enNota };
  }

  function estadoDe(lead, appt, yaCliente) {
    const a = appt || null;
    const st = (lead && lead.status) || "nuevo";
    const intentos = (lead && lead.intentos) || [];
    const ult = intentos.length ? intentos[intentos.length - 1] : null;
    if (a && a.sale && a.tipoVisita !== "servicio") {
      const ss = a.saleStatus || "pendiente";
      if (ss === "cancelada") return { clave: "venta_cancelada", texto: "Venta cancelada", cubo: "venta" };
      if (ss === "aprobada") return { clave: "venta_aprobada", texto: "Venta aprobada", cubo: "venta" };
      return { clave: "venta", texto: "Venta", cubo: "venta" };
    }
    if (a && a.tipoVisita !== "servicio") {
      if (a.status === "cancelada") return { clave: "cita_cancelada", texto: "Cita cancelada", cubo: "otro" };
      if (a.status === "no_se_hizo") return { clave: "no_se_hizo", texto: "No se hizo", cubo: "otro" };
      if (a.status === "hecha") return { clave: "demo", texto: "Demostración hecha", cubo: "cita" };
      return { clave: "cita", texto: "Cita agendada", cubo: "cita" };
    }
    if (st === "cita") return { clave: "cita", texto: "Cita agendada", cubo: "cita" };
    if (st === "no_interesa") return { clave: "no_interesa", texto: "No le interesa", cubo: "otro" };
    /* Ya es cliente no saca al lead de Pendientes: la telemarketer tiene que poder volver a llamarlo. */
    void yaCliente;
    if ((ult && ult.r === "nc") || st === "no_contesta") return { clave: "no_contesta", texto: "No contesta", cubo: "pendiente" };
    if (st === "llamado" || intentos.length) return { clave: "llamado", texto: "Llamado / en seguimiento", cubo: "pendiente" };
    return { clave: "nuevo", texto: "Nuevo / pendiente", cubo: "pendiente" };
  }

  /* La pantalla de Leads abre en «nuevo»: solo los que todavía no se han llamado.
     «seguimiento» es el resto de Por llamar: ya se llamó (o no contesta) y todavía
     no es cita ni No le interesa. «Ya es cliente» no los quita de ninguna de las dos.
     «llamar» y «pendiente» siguen juntando nuevos + seguimiento (Por zona). */
  function pasaFiltro(lead, filtro) {
    const st = (lead && lead.status) || "nuevo";
    const f = filtro || "nuevo";
    if (!lead) return false;
    if (f === "todos") return true;
    if (f === "llamar" || f === "pendiente") return st !== "cita" && st !== "no_interesa" && !lead.apptId;
    if (f === "seguimiento") return st !== "nuevo" && st !== "cita" && st !== "no_interesa" && !lead.apptId;
    if (f === "nuevo") return st === "nuevo";
    return st === f;
  }

  /* Lo que la telemarketer puede hacer con el lead que ya está en memoria. */
  function seguimientoTele(lead, appts) {
    const marca = marcaYaCliente(lead, appts);
    const pendiente = pasaFiltro(lead, "llamar");
    return {
      pendiente,
      enNuevos: pasaFiltro(lead, "nuevo"),
      enSeguimiento: pasaFiltro(lead, "seguimiento"),
      yaSeLlamo: pasaFiltro(lead, "llamado"),
      yaCliente: !!(marca && marca.yaCliente),
      editable: !!lead,
      asignable: !!lead && pendiente
    };
  }

  /* Por llamar: primero lo atrasado o de hoy, luego los nuevos, luego el seguimiento sin fecha, luego una fecha futura. */
  function ordenPorLlamar(la, lb, hoy) {
    const rank = l => {
      const st = (l && l.status) || "nuevo";
      const v = String((l && l.volver) || "").slice(0, 10);
      if (v && hoy && v <= hoy && st !== "cita" && st !== "no_interesa") return 0;
      if (st === "nuevo") return 1;
      if (!v) return 2;
      return 3;
    };
    const ra = rank(la), rb = rank(lb);
    if (ra !== rb) return ra - rb;
    const va = String((la && la.volver) || "").slice(0, 10);
    const vb = String((lb && lb.volver) || "").slice(0, 10);
    if ((ra === 0 || ra === 3) && va !== vb) return va < vb ? -1 : 1;
    return (+(lb && lb.at) || 0) - (+(la && la.at) || 0);
  }

  function adsDeUid(juegos, uid) {
    return Object.entries(juegos || {}).filter(([, j]) => esAnuncio(j) && (!uid || j.socioId === uid));
  }

  function campanasDe(ads, anuncios) {
    return (ads || []).map(([code, j]) => {
      const nombre = (j && (j.ref || j.nombre)) || "Anuncio";
      const zona = normalizar(zonaAnuncio(code, anuncios)) || normalizar(nombre);
      return { code, nombre, zona };
    });
  }

  /* Movimiento del lead con la cita que ya está en memoria. No lee Firestore. */
  function movimiento(lead, appt) {
    const a = appt && appt.tipoVisita !== "servicio" ? appt : null;
    const intentos = (lead && lead.intentos) || [];
    const st = (lead && lead.status) || "nuevo";
    const respondio = intentos.some(x => x && x.r === "ok") || st === "no_interesa" || !!a;
    const citaCancelada = !!(a && a.status === "cancelada" && !a.sale);
    const demo = !!(a && (a.status === "hecha" || a.sale));
    const ventaCancelada = !!(a && a.sale && (a.saleStatus || "") === "cancelada");
    const venta = !!(a && a.sale && !ventaCancelada);
    return {
      respondio,
      respondioTxt: respondio ? "Sí respondió" : "No respondió",
      cita: !!a,
      citaCancelada,
      citaTxt: !a ? "No se sacó cita" : (citaCancelada ? "La cita se canceló" : "Sí se sacó cita"),
      demo,
      demoTxt: demo ? "Sí hubo demostración" : "No hubo demostración",
      venta,
      ventaCancelada,
      ventaTxt: !a || !a.sale ? "No se vendió" : (ventaCancelada ? "La venta se canceló" : "Sí se vendió"),
      monto: venta ? (+a.amount || 0) : 0
    };
  }

  function resumenDe(lista) {
    const r = { leads: lista.length, citas: 0, citasCanceladas: 0, demos: 0, ventas: 0, canceladas: 0, monto: 0 };
    (lista || []).forEach(f => {
      if (f.cita) r.citas++;
      if (f.citaCancelada) r.citasCanceladas++;
      if (f.demo) r.demos++;
      if (f.venta) { r.ventas++; r.monto += +f.monto || 0; }
      if (f.ventaCancelada) r.canceladas++;
    });
    r.monto = Math.round(r.monto * 100) / 100;
    return r;
  }

  function contar(lista) {
    const c = { todos: lista.length, pendiente: 0, cita: 0, venta: 0, otro: 0 };
    lista.forEach(f => { if (c[f.cubo] !== undefined) c[f.cubo]++; });
    return c;
  }

  /* Arma la lista de una persona. `uid` deja fuera las campañas de otros distribuidores.
     `camp` es "" (todas), el código de una campaña, o "z:Nombre de la zona".
     `cubo` es todos | pendiente | cita | venta. */
  function armar(o) {
    const opt = o || {};
    const uid = opt.uid || "";
    let ads = opt.ads;
    if (!ads) ads = adsDeUid(opt.juegos, uid);
    else if (uid) ads = ads.filter(([, j]) => j && esAnuncio(j) && j.socioId === uid);
    else ads = ads.filter(([, j]) => esAnuncio(j));
    const campanas = campanasDe(ads, opt.anuncios);
    const porCode = {};
    campanas.forEach(c => { porCode[c.code] = c; });
    const codes = new Set(campanas.map(c => c.code));
    const appts = opt.appts || {};
    const filas = [];
    entradas(opt.leads).forEach(([id, l]) => {
      if (!l || l.kind !== "jugador" || !codes.has(l.code)) return;
      const c = porCode[l.code];
      const ap = citaDe(l, appts);
      const marca = marcaYaCliente(l, appts, ap && ap.id);
      const ya = !!(marca && marca.yaCliente);
      const est = estadoDe(l, ap && ap.a, ya);
      const mov = movimiento(l, ap && ap.a);
      filas.push({
        id, nombre: l.name || "Sin nombre", tel: l.tel || l.phone || "", nota: String(l.notes || "").trim().slice(0, 300),
        llego: +l.at || 0, code: l.code, campana: c.nombre, zona: c.zona,
        estado: est.texto, clave: est.clave, cubo: est.cubo, yaCliente: !!ya,
        volver: String(l.volver || "").slice(0, 10),
        respondio: mov.respondio, respondioTxt: mov.respondioTxt,
        cita: mov.cita, citaCancelada: mov.citaCancelada, citaTxt: mov.citaTxt,
        demo: mov.demo, demoTxt: mov.demoTxt,
        venta: mov.venta, ventaCancelada: mov.ventaCancelada, ventaTxt: mov.ventaTxt, monto: mov.monto
      });
    });
    filas.sort((a, b) => b.llego - a.llego || String(a.nombre).localeCompare(String(b.nombre), "es"));

    const gruposMap = {};
    const grupos = [];
    campanas.forEach(c => {
      const key = c.zona ? "z:" + c.zona : c.code;
      let g = gruposMap[key];
      if (!g) {
        g = gruposMap[key] = { key, etiqueta: c.zona || c.nombre, zona: c.zona || "", campañas: [] };
        grupos.push(g);
      }
      g.campañas.push({ code: c.code, nombre: c.nombre, n: filas.filter(f => f.code === c.code).length });
    });
    grupos.forEach(g => {
      g.n = g.campañas.reduce((t, c) => t + c.n, 0);
      g.chip = g.zona ? g.key : g.campañas[0].code;
    });

    let camp = opt.camp || "";
    let elegidas = filas;
    let titulo = "Todas las campañas";
    if (camp && porCode[camp]) {
      elegidas = filas.filter(f => f.code === camp);
      titulo = porCode[camp].nombre;
    } else if (camp && String(camp).startsWith("z:")) {
      const z = String(camp).slice(2);
      if (campanas.some(c => c.zona === z)) {
        elegidas = filas.filter(f => f.zona === z);
        titulo = z;
      } else camp = "";
    } else camp = "";

    const cuentas = contar(elegidas);
    const cubo = ["pendiente", "cita", "venta"].includes(opt.cubo) ? opt.cubo : "todos";
    const lista = cubo === "todos" ? elegidas : elegidas.filter(f => f.cubo === cubo);
    const resumen = resumenDe(elegidas);
    return { campanas, grupos, filas, cuentas, lista, titulo, camp, cubo, total: filas.length, resumen };
  }

  function filaActiva(adCamp, code, nombre, anuncios) {
    if (!adCamp) return false;
    if (adCamp === code) return true;
    if (String(adCamp).startsWith("z:")) {
      const z = normalizar(zonaAnuncio(code, anuncios)) || normalizar(nombre);
      return !!z && adCamp === "z:" + z;
    }
    return false;
  }

  function nombreHtml(ro, code, nombre, esc) {
    const e = typeof esc === "function" ? esc : (s => String(s ?? ""));
    if (ro) return "<b>" + e(nombre) + "</b>";
    return '<button type="button" class="btn small ghost" data-adcamp="' + e(code) + '" title="Ver todos los leads que llegaron de esta campaña" style="padding:2px 8px;text-align:left">' + e(nombre) + "</button>";
  }

  return {
    CUBOS, lecturasExtra, normalizar, zonaAnuncio, estadoDe, movimiento, resumenDe, citaDe, armar, filaActiva, nombreHtml, adsDeUid,
    fold, yaEsCliente, avisoCliente, marcaYaCliente, pasaFiltro, seguimientoTele, ordenPorLlamar
  };
});
