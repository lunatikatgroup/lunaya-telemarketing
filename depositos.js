/* Depósitos que los clientes le deben a Katerine.
   El parser y el cálculo de abonos no hablan con Firebase. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Depositos = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function norm(s) { return String(s == null ? "" : s).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""); }
  function texto(v) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim(); }
  function tel(v) {
    const d = texto(v).replace(/\D/g, "");
    if (d.length === 11 && d[0] === "1") return d.slice(1);
    return d.length >= 10 ? d.slice(-10) : d.slice(0, 20);
  }
  function fecha(v) {
    const s = texto(v);
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + "-" + m[2] + "-" + m[3];
    m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (!m) return "";
    return m[3] + "-" + String(+m[1]).padStart(2, "0") + "-" + String(+m[2]).padStart(2, "0");
  }
  function monto(v) {
    const n = +String(v == null ? "" : v).replace(/[$,\s]/g, "");
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.round(n * 100) / 100;
  }
  function redondeo(n) { return Math.round((+n || 0) * 100) / 100; }
  function pick(obj, names) {
    const keys = Object.keys(obj || {});
    for (let i = 0; i < names.length; i++) {
      const want = norm(names[i]);
      const hit = keys.find(function (k) { return norm(k) === want; });
      if (hit != null && obj[hit] !== "" && obj[hit] != null) return obj[hit];
    }
    return "";
  }
  function parseTabla(raw) {
    const T = (typeof module === "object" && module.exports) ? require("./tabla.js") : (typeof globalThis !== "undefined" ? globalThis.Tabla : null);
    return T ? T.parseTabla(raw) : [];
  }
  function filas(raw) {
    const warnings = [];
    const by = new Map();
    parseTabla(raw).forEach(function (src, i) {
      const cuenta = texto(pick(src, ["cuenta", "customer no", "numero"])).replace(/\D/g, "");
      const cliente = texto(pick(src, ["cliente", "nombre", "name"])).slice(0, 120);
      if (!/^[0-9]{4,12}$/.test(cuenta) || !cliente) {
        warnings.push("Fila " + (i + 1) + ": falta el cliente o la cuenta (4 a 12 dígitos).");
        return;
      }
      by.set(cuenta, {
        cliente: cliente,
        cuenta: cuenta,
        telefono: tel(pick(src, ["telefono", "tel", "phone"])).slice(0, 20),
        monto: monto(pick(src, ["monto", "deposito", "amount"])),
        fecha: fecha(pick(src, ["fecha", "fecha_venta", "fechaventa", "fecha_compromiso", "fechacompromiso"])),
        emprendedor: texto(pick(src, ["emprendedor", "seller"])).slice(0, 80),
        notas: texto(pick(src, ["notas", "nota", "notes"])).slice(0, 1000)
      });
    });
    return { rows: [...by.values()], warnings: warnings };
  }
  function addDays(iso, n) {
    const p = String(iso || "").split("-").map(Number);
    if (p.length < 3 || !p[0] || !p[1] || !p[2]) return "";
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n, 12));
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  }
  function addMonths(iso, n) {
    const p = String(iso || "").split("-").map(Number);
    if (p.length < 3 || !p[0] || !p[1] || !p[2]) return "";
    const dt = new Date(Date.UTC(p[0], p[1] - 1 + n, 1));
    const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    const day = Math.min(p[2], last);
    return dt.getUTCFullYear() + "-" + String(dt.getUTCMonth() + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }
  function frecuencia(v) {
    const s = norm(v);
    if (s === "unico" || s === "unica") return "unico";
    if (s === "semanal") return "semanal";
    if (s === "quincenal") return "quincenal";
    if (s === "mensual") return "mensual";
    return "";
  }
  function abonoLimpio(a) {
    const src = a && typeof a === "object" ? a : {};
    return {
      fecha: fecha(src.fecha),
      monto: monto(src.monto),
      nota: texto(src.nota).slice(0, 200)
    };
  }
  function abonosDe(x) {
    if (!x || !Array.isArray(x.abonos)) return [];
    return x.abonos.map(abonoLimpio).filter(function (a) { return a.monto > 0; });
  }
  function montoOriginal(x) { return monto(x && x.monto); }
  function totalAbonado(x) {
    return redondeo(abonosDe(x).reduce(function (s, a) { return s + a.monto; }, 0));
  }
  function saldoPendiente(x) {
    return redondeo(montoOriginal(x) - totalAbonado(x));
  }
  function liquidado(x) {
    return saldoPendiente(x) <= 0 || ((x && x.estado) || "pendiente") === "pagado";
  }
  function resumen(x) {
    const original = montoOriginal(x);
    const abonado = totalAbonado(x);
    const saldo = redondeo(original - abonado);
    const pagado = ((x && x.estado) || "pendiente") === "pagado" || saldo <= 0;
    return {
      original: original,
      abonado: abonado,
      saldo: saldo,
      saldoVista: pagado && saldo > 0 && abonado === 0 ? 0 : Math.max(0, saldo),
      pagado: pagado,
      proximaFecha: fecha(x && x.proximaFecha),
      frecuencia: frecuencia(x && x.frecuencia),
      abonoAcordado: monto(x && x.abonoAcordado)
    };
  }
  function sugerirProxima(desde, freq) {
    const f = fecha(desde);
    const k = frecuencia(freq);
    if (!f) return "";
    if (k === "semanal") return addDays(f, 7);
    if (k === "quincenal") return addDays(f, 14);
    if (k === "mensual") return addMonths(f, 1);
    return "";
  }
  function grupoAgenda(proxima, hoy) {
    const p = fecha(proxima);
    const h = fecha(hoy);
    if (!p) return "sinfecha";
    if (!h) return "proximo";
    if (p < h) return "vencido";
    if (p === h) return "hoy";
    return "proximo";
  }
  function conAbonos(x, abonos) {
    const next = Object.assign({}, x || {}, { abonos: (abonos || []).map(abonoLimpio).filter(function (a) { return a.monto > 0; }).slice(0, 80) });
    if (saldoPendiente(next) <= 0) next.estado = "pagado";
    else if (((x && x.estado) || "pendiente") === "pagado" && saldoPendiente(x) <= 0) next.estado = "pendiente";
    else next.estado = ((x && x.estado) === "pagado") ? "pagado" : "pendiente";
    return next;
  }
  function agregarAbono(x, abono) {
    const a = abonoLimpio(abono);
    if (!(a.monto > 0) || !a.fecha) return null;
    return conAbonos(x, abonosDe(x).concat([a]));
  }
  function editarAbono(x, i, abono) {
    const list = abonosDe(x);
    if (i < 0 || i >= list.length) return null;
    const a = abonoLimpio(abono);
    if (!(a.monto > 0) || !a.fecha) return null;
    list[i] = a;
    return conAbonos(x, list);
  }
  function quitarAbono(x, i) {
    const list = abonosDe(x);
    if (i < 0 || i >= list.length) return null;
    list.splice(i, 1);
    return conAbonos(x, list);
  }
  return {
    filas: filas, parseTabla: parseTabla, fecha: fecha, monto: monto,
    addDays: addDays, addMonths: addMonths, frecuencia: frecuencia,
    abonosDe: abonosDe, montoOriginal: montoOriginal, totalAbonado: totalAbonado,
    saldoPendiente: saldoPendiente, liquidado: liquidado, resumen: resumen,
    sugerirProxima: sugerirProxima, grupoAgenda: grupoAgenda,
    agregarAbono: agregarAbono, editarAbono: editarAbono, quitarAbono: quitarAbono
  };
});

function veDepositos(){ return !!(S.isOwner || (typeof esBot === "function" && esBot()) || S.me?.role === "admin"); }
function nDepPend(){ return Object.values(S.depositos || {}).filter(x => (x.estado || "pendiente") === "pendiente").length; }
function depHoy(){ return typeof today === "function" ? today() : new Date().toISOString().slice(0, 10); }
function depMoney(n){ return typeof money === "function" ? money(n) : ("$" + (Math.round((+n || 0) * 100) / 100)); }
function depFechaCorta(iso){
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? ((+m[3]) + "/" + (+m[2]) + "/" + m[1]) : (iso || "");
}
function depFreqLab(f){ return ({ unico: "Único", semanal: "Semanal", quincenal: "Quincenal", mensual: "Mensual" })[f] || ""; }
function viewDepositos(){
  if (!veDepositos()) return `<div class="card empty">Esta lista es solo de Dirección.</div>`;
  const D = window.Depositos;
  const all = Object.entries(S.depositos || {});
  const pend = all.filter(([,x]) => (x.estado || "pendiente") === "pendiente" && D.saldoPendiente(x) > 0);
  const total = pend.reduce((s, [,x]) => s + Math.max(0, D.saldoPendiente(x)), 0);
  const vista = S.f.depVista || "lista";
  const est = S.f.depEst || "pendiente";
  const ord = S.f.depOrd || "monto";
  const emp = S.f.depEmp || "";
  const q = (S.f.depQ || "").trim().toLowerCase();
  const hoy = depHoy();
  const emps = [...new Set(all.map(([,x]) => x.emprendedor).filter(Boolean))].sort((a,b) => a.localeCompare(b, "es"));
  const match = ([,x]) => {
    if (emp && x.emprendedor !== emp) return false;
    if (!q) return true;
    return [x.cliente, x.cuenta, x.telefono, x.emprendedor, x.notas, x.proximaFecha].join(" ").toLowerCase().includes(q);
  };
  let rows = all.filter(pair => {
    const x = pair[1];
    if (!match(pair)) return false;
    if (vista === "agenda") return (x.estado || "pendiente") === "pendiente" && D.saldoPendiente(x) > 0;
    if (est === "todos") return true;
    if (est === "pagado") return (x.estado || "pendiente") === "pagado" || D.saldoPendiente(x) <= 0;
    return (x.estado || "pendiente") === "pendiente" && D.saldoPendiente(x) > 0;
  });
  rows.sort((a, b) => {
    if (vista === "agenda" || ord === "proximo") {
      const fa = D.fecha(a[1].proximaFecha) || "9999";
      const fb = D.fecha(b[1].proximaFecha) || "9999";
      return fa.localeCompare(fb) || String(a[1].cliente).localeCompare(String(b[1].cliente), "es");
    }
    if (ord === "fecha") return String(a[1].fecha || "9999").localeCompare(String(b[1].fecha || "9999")) || String(a[1].cliente).localeCompare(String(b[1].cliente), "es");
    return Math.max(0, D.saldoPendiente(b[1])) - Math.max(0, D.saldoPendiente(a[1])) || String(a[1].cliente).localeCompare(String(b[1].cliente), "es");
  });
  const telFmt = t => t && String(t).length === 10 ? `(${t.slice(0,3)}) ${t.slice(3,6)}-${t.slice(6)}` : (t || "sin teléfono");
  const vencidos = pend.filter(([,x]) => D.grupoAgenda(x.proximaFecha, hoy) === "vencido").length;
  const deHoy = pend.filter(([,x]) => D.grupoAgenda(x.proximaFecha, hoy) === "hoy").length;
  const item = ([id, x]) => {
    const r = D.resumen(x);
    const grupo = D.grupoAgenda(x.proximaFecha, hoy);
    const tagEst = r.pagado ? `<span class="tag tg-good">${r.saldo <= 0 && r.abonado > 0 ? "Liquidado" : "Pagado"}</span>` : `<span class="tag tg-warn">Pendiente</span>`;
    const tagAge = !r.pagado && r.proximaFecha ? `<span class="tag ${grupo==="vencido"?"tg-bad":grupo==="hoy"?"tg-warn":"tg-mute"}">${grupo==="vencido"?"Vencido":grupo==="hoy"?"Paga hoy":"Próximo"}</span>` : (!r.pagado ? `<span class="tag tg-mute">Sin fecha</span>` : "");
    const prox = r.pagado ? "Ya no queda saldo por cobrar." : (r.proximaFecha ? `Próximo pago: ${esc(depFechaCorta(r.proximaFecha))}${r.frecuencia?" · "+esc(depFreqLab(r.frecuencia)):""}${r.abonoAcordado?` · abono ${depMoney(r.abonoAcordado)}`:""}` : (r.frecuencia || r.abonoAcordado ? `${r.frecuencia?esc(depFreqLab(r.frecuencia)):""}${r.frecuencia&&r.abonoAcordado?" · ":""}${r.abonoAcordado?`abono ${depMoney(r.abonoAcordado)}`:""}` : "Sin fecha de próximo pago"));
    return `<div class="item" style="cursor:default;align-items:flex-start;flex-wrap:wrap"><div style="min-width:0;flex:1"><div class="t">${esc(x.cliente)} ${typeof marcaEstado==="function"?marcaEstado("", x.telefono):""} ${tagEst} ${tagAge}</div><div class="m">cuenta ${esc(x.cuenta)} · ${esc(telFmt(x.telefono))}${x.fecha?" · venta "+esc(depFechaCorta(x.fecha)):""}${x.emprendedor?" · "+esc(x.emprendedor):""}</div>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:8px">
        <div><div class="note">Original</div><b>${depMoney(r.original)}</b></div>
        <div><div class="note">Abonado</div><b>${depMoney(r.abonado)}</b></div>
        <div><div class="note">Pendiente</div><b>${depMoney(r.pagado ? 0 : Math.max(0, r.saldo))}</b></div>
      </div>
      <div class="m" style="margin-top:6px">${prox}</div>${x.notas?`<div class="m">${esc(x.notas)}</div>`:""}</div>
      <div class="row" style="flex:none;width:100%;margin-top:8px">${!r.pagado?`<button class="btn small" data-depabo="${esc(id)}">Registrar abono</button>`:""}<button class="btn small ghost" data-dephist="${esc(id)}">Historial${r.abonado?` (${D.abonosDe(x).length})`:""}</button>${!r.pagado?`<button class="btn small ghost" data-deppago="${esc(id)}">Pagado</button>`:""}<button class="btn small ghost" data-depedit="${esc(id)}">Editar</button></div></div>`;
  };
  const grupos = [["vencido","Vencidos"],["hoy","Hoy"],["proximo","Próximos"],["sinfecha","Sin fecha"]];
  const agendaHtml = grupos.map(([k, lab]) => {
    const g = rows.filter(([,x]) => D.grupoAgenda(x.proximaFecha, hoy) === k);
    if (!g.length) return "";
    return `<div class="card"><h2>${lab} <span class="note">${g.length}</span></h2><div class="list">${g.map(item).join("")}</div></div>`;
  }).join("");
  return `<div class="card"><h2>Depósitos pendientes</h2><p class="note" style="margin-top:-6px">Lo que los clientes le deben a Katerine. Se pueden anotar abonos en partes y el día en que toca el siguiente pago. Al volver a importar la misma cuenta se actualizan los datos y se conservan los abonos.</p>
    <div class="tiles"><div class="tile acc"><b>${depMoney(total)}</b><span>Total pendiente</span></div><div class="tile"><b>${pend.length}</b><span>Clientes con saldo</span></div><div class="tile ${vencidos?"alert":""}"><b>${vencidos}</b><span>Pagos vencidos</span></div><div class="tile ${deHoy?"alert":""}"><b>${deHoy}</b><span>Pagan hoy</span></div></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="dep-add">＋ Agregar</button><button class="btn ghost" id="dep-imp">Importar CSV o JSON</button></div></div>
    <div class="card"><div class="chips" style="margin-bottom:8px"><button class="chip ${vista==="lista"?"on":""}" data-depvista="lista">Lista</button><button class="chip ${vista==="agenda"?"on":""}" data-depvista="agenda">Agenda</button></div>
    <div class="row"><input class="i" id="dep-q" placeholder="Buscar cliente, cuenta o teléfono" value="${esc(q)}" style="flex:1"><select class="i" id="dep-emp"><option value="">Todos los emprendedores</option>${emps.map(n => `<option value="${esc(n)}" ${emp===n?"selected":""}>${esc(n)}</option>`).join("")}</select></div>
    ${vista==="lista"?`<div class="chips" style="margin-top:8px">${[["pendiente","Pendientes"],["pagado","Pagados"],["todos","Todos"]].map(([k,l]) => `<button class="chip ${est===k?"on":""}" data-depest="${k}">${l}</button>`).join("")}${[["monto","Por saldo"],["fecha","Por fecha"],["proximo","Por próximo pago"]].map(([k,l]) => `<button class="chip ${ord===k?"on":""}" data-depord="${k}">${l}</button>`).join("")}</div>`:`<p class="note" style="margin:8px 0 0">Ordenada por el día en que tiene que pagar. Así ves de un vistazo quién está vencido, quién paga hoy y quién sigue.</p>`}</div>
    ${vista==="agenda" ? (agendaHtml || `<div class="card"><div class="empty">${all.length?"Nadie con saldo en este filtro.":"Todavía no hay depósitos. Agrégalos a mano o importa la lista."}</div></div>`) : `<div class="card"><h2>Lista <span class="note">${rows.length}</span></h2>${rows.length?`<div class="list">${rows.map(item).join("")}</div>`:`<div class="empty">${all.length?"Nadie en este filtro.":"Todavía no hay depósitos. Agrégalos a mano o importa la lista."}</div>`}</div>`}`;
}
function bindDepositos(){
  const q = document.getElementById("dep-q"); if (q) q.oninput = () => { S.f.depQ = q.value; render(); };
  const emp = document.getElementById("dep-emp"); if (emp) emp.onchange = () => { S.f.depEmp = emp.value; render(); };
  document.querySelectorAll("[data-depvista]").forEach(b => b.onclick = () => { S.f.depVista = b.dataset.depvista; render(); });
  document.querySelectorAll("[data-depest]").forEach(b => b.onclick = () => { S.f.depEst = b.dataset.depest; render(); });
  document.querySelectorAll("[data-depord]").forEach(b => b.onclick = () => { S.f.depOrd = b.dataset.depord; render(); });
  document.querySelectorAll("[data-deppago]").forEach(b => b.onclick = () => marcarDeposito(b.dataset.deppago, "pagado"));
  document.querySelectorAll("[data-depedit]").forEach(b => b.onclick = () => openDeposito(b.dataset.depedit));
  document.querySelectorAll("[data-depabo]").forEach(b => b.onclick = () => openAbono(b.dataset.depabo));
  document.querySelectorAll("[data-dephist]").forEach(b => b.onclick = () => openHistorialAbonos(b.dataset.dephist));
  const add = document.getElementById("dep-add"); if (add) add.onclick = () => openDeposito("");
  const imp = document.getElementById("dep-imp"); if (imp) imp.onclick = () => openModal(`<h3>Importar depósitos</h3><p class="note">Columnas: cliente, cuenta, telefono, monto, fecha, emprendedor, notas. La fecha es la de la venta o del compromiso (AAAA-MM-DD o M/D/AAAA). Si la cuenta ya existe, se actualizan los datos y se conserva si ya estaba pagado. Los abonos y la agenda de esa cuenta no se borran.</p><textarea class="i" id="dep-txt" style="min-height:160px" placeholder="cliente,cuenta,telefono,monto,fecha,emprendedor,notas"></textarea><div class="row"><button class="btn" id="dep-ok">Importar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.getElementById("dep-ok").onclick = async () => {
      const D = window.Depositos; if (!D) return;
      let got; try { got = D.filas(document.getElementById("dep-txt").value); } catch (e) { return toast("No pude leer la tabla."); }
      if (!got.rows.length) return toast(got.warnings[0] || "No hay filas.");
      let n = 0;
      for (let i = 0; i < got.rows.length; i += 400) {
        const b = S.db.batch();
        got.rows.slice(i, i + 400).forEach(row => {
          const base = { cliente: row.cliente, cuenta: row.cuenta, telefono: row.telefono || "", monto: row.monto || 0, fecha: row.fecha || "", emprendedor: row.emprendedor || "", notas: row.notas || "", actualizado: Date.now(), by: S.uid };
          const prev = (S.depositos || {})[row.cuenta];
          if (prev) b.set(S.db.doc("depositospendientes/" + row.cuenta), base, { merge: true });
          else b.set(S.db.doc("depositospendientes/" + row.cuenta), Object.assign({ estado: "pendiente" }, base));
          n++;
        });
        await b.commit();
      }
      closeModal(); toast("Listas " + n + " cuentas." + (got.warnings.length ? " " + got.warnings[0] : ""));
    };
  });
}
function fichaDeposito(x){
  const D = window.Depositos;
  return {
    cliente: String(x.cliente || "").trim().slice(0, 120),
    cuenta: String(x.cuenta || "").replace(/\D/g, ""),
    telefono: String(x.telefono || "").replace(/\D/g, "").slice(0, 20),
    monto: Math.round((+x.monto || 0) * 100) / 100,
    fecha: String(x.fecha || "").slice(0, 12),
    emprendedor: String(x.emprendedor || "").trim().slice(0, 80),
    estado: x.estado === "pagado" ? "pagado" : "pendiente",
    notas: String(x.notas || "").trim().slice(0, 1000),
    proximaFecha: D ? (D.fecha(x.proximaFecha) || "") : String(x.proximaFecha || "").slice(0, 12),
    frecuencia: D ? D.frecuencia(x.frecuencia) : "",
    abonoAcordado: D ? D.monto(x.abonoAcordado) : Math.round((+x.abonoAcordado || 0) * 100) / 100,
    actualizado: Date.now(),
    by: S.uid
  };
}
function payloadDeposito(id, o){
  const prev = (id && (S.depositos || {})[id]) || (S.depositos || {})[o.cuenta] || {};
  const out = Object.assign({}, prev, o);
  if (Array.isArray(prev.abonos)) out.abonos = prev.abonos;
  else delete out.abonos;
  return out;
}
async function guardarDeposito(id, x){
  const o = fichaDeposito(x);
  if (!/^[0-9]{4,12}$/.test(o.cuenta) || !o.cliente) { toast("Hace falta el cliente y una cuenta de 4 a 12 dígitos."); return; }
  const D = window.Depositos;
  const payload = payloadDeposito(id, o);
  if (D && D.abonosDe(payload).length && D.saldoPendiente(payload) <= 0) payload.estado = "pagado";
  try {
    await S.db.doc("depositospendientes/" + o.cuenta).set(payload, { merge: true });
    if (id && id !== o.cuenta) await S.db.doc("depositospendientes/" + id).delete().catch(() => {});
    S.depositos = S.depositos || {};
    if (id && id !== o.cuenta) delete S.depositos[id];
    S.depositos[o.cuenta] = payload;
    closeModal(); toast("Guardado"); render();
  } catch (e) { console.log(e); toast("No se pudo guardar."); }
}
async function marcarDeposito(id, estado){
  const x = (S.depositos || {})[id]; if (!x) return;
  try {
    const o = fichaDeposito(Object.assign({}, x, { estado: estado, cuenta: x.cuenta || id }));
    await S.db.doc("depositospendientes/" + id).update({ estado: o.estado, actualizado: o.actualizado, by: S.uid });
    S.depositos[id] = Object.assign({}, x, { estado: o.estado, actualizado: o.actualizado, by: S.uid });
    toast(estado === "pagado" ? "Marcado como pagado" : "Quedó pendiente"); render();
  } catch (e) { console.log(e); toast("No se pudo guardar."); }
}
async function guardarAbonosDeposito(id, next, extra){
  const x = (S.depositos || {})[id]; if (!x || !next) return false;
  const D = window.Depositos;
  const o = {
    abonos: D.abonosDe(next),
    estado: next.estado === "pagado" || D.saldoPendiente(next) <= 0 ? "pagado" : "pendiente",
    actualizado: Date.now(),
    by: S.uid
  };
  if (extra && extra.proximaFecha != null) o.proximaFecha = D.fecha(extra.proximaFecha) || "";
  try {
    await S.db.doc("depositospendientes/" + id).update(o);
    S.depositos[id] = Object.assign({}, x, o);
    return true;
  } catch (e) { console.log(e); toast("No se pudo guardar."); return false; }
}
function openDeposito(id){
  const x = id ? (S.depositos || {})[id] : null;
  if (id && !x) return;
  const D = window.Depositos;
  const r = x ? D.resumen(x) : null;
  const v = x || { cliente: "", cuenta: "", telefono: "", monto: "", fecha: "", emprendedor: "", estado: "pendiente", notas: "", proximaFecha: "", frecuencia: "", abonoAcordado: "" };
  const puedeBorrar = !esBot() && (S.isOwner || S.me?.role === "admin");
  openModal(`<h3>${x ? "Editar depósito" : "Nuevo depósito"}</h3>
    ${r?`<p class="note">Original ${depMoney(r.original)} · abonado ${depMoney(r.abonado)} · pendiente ${depMoney(r.pagado?0:Math.max(0,r.saldo))}</p>`:""}
    <label class="f">Cliente<input class="i" id="dp-cli" value="${esc(v.cliente)}" maxlength="120"></label>
    <label class="f">Cuenta<input class="i" id="dp-cta" value="${esc(v.cuenta || id || "")}" inputmode="numeric"></label>
    <label class="f">Teléfono<input class="i" id="dp-tel" value="${esc(v.telefono || "")}"></label>
    <label class="f">Monto original<input class="i" id="dp-mon" type="number" min="0" step="0.01" value="${v.monto === "" ? "" : v.monto}"></label>
    <label class="f">Fecha de venta o compromiso<input class="i" id="dp-fec" type="date" value="${esc(v.fecha || "")}"></label>
    <label class="f">Próxima fecha de pago<input class="i" id="dp-prox" type="date" value="${esc(v.proximaFecha || "")}"></label>
    <label class="f">Frecuencia<select class="i" id="dp-freq"><option value="">Sin frecuencia</option>${[["unico","Único"],["semanal","Semanal"],["quincenal","Quincenal"],["mensual","Mensual"]].map(([k,l]) => `<option value="${k}" ${D.frecuencia(v.frecuencia)===k?"selected":""}>${l}</option>`).join("")}</select></label>
    <label class="f">Abono acordado (opcional)<input class="i" id="dp-aco" type="number" min="0" step="0.01" value="${v.abonoAcordado === "" || v.abonoAcordado == null ? "" : v.abonoAcordado}"></label>
    <label class="f">Emprendedor<input class="i" id="dp-emp" value="${esc(v.emprendedor || "")}" maxlength="80"></label>
    <label class="f">Estado<select class="i" id="dp-est"><option value="pendiente" ${(v.estado||"pendiente")==="pendiente"?"selected":""}>Pendiente</option><option value="pagado" ${v.estado==="pagado"?"selected":""}>Pagado</option></select></label>
    <label class="f">Notas<textarea class="i" id="dp-not">${esc(v.notas || "")}</textarea></label>
    <div class="row"><button class="btn" id="dp-save">Guardar</button>${x && !D.resumen(v).pagado?`<button class="btn dark" id="dp-pay">Marcar pagado</button>`:""}${x?`<button class="btn ghost" id="dp-hist">Historial de abonos</button>`:""}${puedeBorrar && x?`<button class="btn ghost" id="dp-del">Borrar</button>`:""}<button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    const leer = () => ({ cliente: document.getElementById("dp-cli").value, cuenta: document.getElementById("dp-cta").value, telefono: document.getElementById("dp-tel").value, monto: document.getElementById("dp-mon").value, fecha: document.getElementById("dp-fec").value, proximaFecha: document.getElementById("dp-prox").value, frecuencia: document.getElementById("dp-freq").value, abonoAcordado: document.getElementById("dp-aco").value, emprendedor: document.getElementById("dp-emp").value, estado: document.getElementById("dp-est").value, notas: document.getElementById("dp-not").value });
    document.getElementById("dp-save").onclick = () => guardarDeposito(id, leer());
    const pay = document.getElementById("dp-pay"); if (pay) pay.onclick = () => guardarDeposito(id, Object.assign(leer(), { estado: "pagado" }));
    const hist = document.getElementById("dp-hist"); if (hist) hist.onclick = () => openHistorialAbonos(id);
    const del = document.getElementById("dp-del"); if (del) del.onclick = async () => {
      try { await S.db.doc("depositospendientes/" + id).delete(); delete S.depositos[id]; closeModal(); toast("Borrado"); render(); }
      catch (e) { console.log(e); toast("No se pudo borrar."); }
    };
  });
}
function openAbono(id, idx){
  const x = (S.depositos || {})[id]; if (!x) return;
  const D = window.Depositos;
  const r = D.resumen(x);
  const edit = idx != null && idx !== "";
  const prev = edit ? D.abonosDe(x)[+idx] : null;
  if (edit && !prev) return;
  const hoy = depHoy();
  const fecha0 = prev ? prev.fecha : hoy;
  const sug = D.sugerirProxima(x.proximaFecha || fecha0, x.frecuencia) || x.proximaFecha || "";
  const saldoAhora = Math.max(0, r.saldo);
  openModal(`<h3>${edit ? "Editar abono" : "Registrar abono"}</h3>
    <p class="note">${esc(x.cliente)} · pendiente ${depMoney(saldoAhora)}${r.abonoAcordado?` · acordado ${depMoney(r.abonoAcordado)}`:""}</p>
    <label class="f">Monto<input class="i" id="ab-mon" type="number" min="0.01" step="0.01" inputmode="decimal" value="${prev ? prev.monto : (r.abonoAcordado || "")}"></label>
    ${edit?"":`<div class="row"><button type="button" class="btn small ghost" id="ab-saldo">Usar saldo pendiente (${depMoney(saldoAhora)})</button></div>`}
    <label class="f">Fecha<input class="i" id="ab-fec" type="date" value="${esc(fecha0)}"></label>
    <label class="f">Nota (opcional)<input class="i" id="ab-not" maxlength="200" value="${esc(prev ? prev.nota : "")}" placeholder="Efectivo, transferencia…"></label>
    ${edit?"":`<label class="f" style="display:flex;align-items:center;gap:8px;font-weight:700"><input type="checkbox" id="ab-upd" ${sug||x.frecuencia?"checked":""}> Actualizar la próxima fecha de pago</label>
    <div id="ab-prox-box"><label class="f">Próximo pago<input class="i" id="ab-prox" type="date" value="${esc(sug)}"></label>
    <p class="note">${x.frecuencia==="mensual"?"Como es mensual, se sugiere un mes después. Puedes cambiar la fecha.":x.frecuencia==="semanal"?"Como es semanal, se sugiere 7 días después.":x.frecuencia==="quincenal"?"Como es quincenal, se sugiere 14 días después.":"Si quieres, deja aquí el día del siguiente pago."}</p></div>`}
    <div class="row"><button class="btn" id="ab-ok">${edit?"Guardar cambio":"Guardar abono"}</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    const mon = document.getElementById("ab-mon");
    const upd = document.getElementById("ab-upd");
    const box = document.getElementById("ab-prox-box");
    const syncLiq = () => {
      if (upd && mon && +mon.value >= saldoAhora && saldoAhora > 0) upd.checked = false;
      if (box && upd) box.hidden = !upd.checked;
    };
    if (mon) mon.oninput = syncLiq;
    if (upd) upd.onchange = syncLiq;
    const usar = document.getElementById("ab-saldo"); if (usar) usar.onclick = () => { mon.value = String(saldoAhora); syncLiq(); };
    document.getElementById("ab-ok").onclick = async () => {
      const abono = { monto: mon.value, fecha: document.getElementById("ab-fec").value || hoy, nota: document.getElementById("ab-not").value };
      const next = edit ? D.editarAbono(x, +idx, abono) : D.agregarAbono(x, abono);
      if (!next) return toast("Pon un monto mayor a cero y una fecha.");
      let extra = null;
      if (!edit && upd && upd.checked) extra = { proximaFecha: document.getElementById("ab-prox").value || "" };
      const ok = await guardarAbonosDeposito(id, next, extra);
      if (!ok) return;
      const queda = D.saldoPendiente(S.depositos[id]);
      closeModal(); toast(queda <= 0 ? "Quedó liquidado" : (edit ? "Abono actualizado" : "Abono guardado")); render();
    };
  });
}
function openHistorialAbonos(id){
  const x = (S.depositos || {})[id]; if (!x) return;
  const D = window.Depositos;
  const r = D.resumen(x);
  const list = D.abonosDe(x);
  const filas = list.length ? list.map((a, i) => `<div class="item" style="cursor:default"><div style="min-width:0;flex:1"><div class="t">${depMoney(a.monto)}</div><div class="m">${esc(depFechaCorta(a.fecha))}${a.nota?" · "+esc(a.nota):""}</div></div><div class="row" style="flex-wrap:nowrap;flex:none"><button class="btn small ghost" data-abedit="${i}">Editar</button><button class="btn small ghost" data-abdel="${i}">Quitar</button></div></div>`).join("") : `<div class="empty">Todavía no hay abonos anotados. El saldo pendiente es el monto original.</div>`;
  openModal(`<h3>Historial de abonos</h3>
    <p class="note">${esc(x.cliente)} · original ${depMoney(r.original)} · abonado ${depMoney(r.abonado)} · pendiente ${depMoney(r.pagado?0:Math.max(0,r.saldo))}</p>
    <div class="list">${filas}</div>
    <div class="row">${!r.pagado?`<button class="btn" id="ab-nuevo">Registrar abono</button>`:""}<button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.querySelectorAll("[data-abedit]").forEach(b => b.onclick = () => openAbono(id, b.dataset.abedit));
    document.querySelectorAll("[data-abdel]").forEach(b => b.onclick = async () => {
      if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Toca otra vez"; b.classList.add("danger"); return; }
      const next = D.quitarAbono(x, +b.dataset.abdel);
      if (!next) return;
      const ok = await guardarAbonosDeposito(id, next);
      if (!ok) return;
      closeModal(); toast("Abono quitado"); render();
    });
    const neu = document.getElementById("ab-nuevo"); if (neu) neu.onclick = () => openAbono(id);
  });
}
