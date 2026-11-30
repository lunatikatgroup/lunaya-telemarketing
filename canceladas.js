/* Ventas canceladas de RoyalOne. El parser no habla con Firebase. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Canceladas = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function norm(s) { return String(s == null ? "" : s).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""); }
  function texto(v) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim(); }
  function tel(v) {
    const d = texto(v).replace(/\D/g, "");
    if (d.length === 11 && d[0] === "1") return d.slice(1);
    return d.length >= 10 ? d.slice(-10) : d.slice(0, 20);
  }
  const MESES = { ene:1, enero:1, jan:1, january:1, feb:2, febrero:2, february:2, mar:3, marzo:3, march:3, abr:4, abril:4, apr:4, april:4, may:5, mayo:5, jun:6, junio:6, june:6, jul:7, julio:7, july:7, ago:8, agosto:8, aug:8, august:8, sep:9, sept:9, septiembre:9, september:9, oct:10, octubre:10, october:10, nov:11, noviembre:11, november:11, dic:12, diciembre:12, dec:12, december:12 };
  function iso(y, m, d) {
    y = +y; m = +m; d = +d;
    if (!y || m < 1 || m > 12 || d < 1 || d > 31) return "";
    return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }
  function fecha(v) {
    if (typeof v === "number" && v > 20000 && v < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
      return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
    }
    if (v instanceof Date && !isNaN(v.getTime())) {
      return v.getUTCFullYear() + "-" + String(v.getUTCMonth() + 1).padStart(2, "0") + "-" + String(v.getUTCDate()).padStart(2, "0");
    }
    const s = texto(v);
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + "-" + m[2] + "-" + m[3];
    m = s.match(/^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})/);
    if (m) return iso(m[1], m[2], m[3]);
    m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) {
      const a = +m[1], b = +m[2];
      if (a > 12 && b <= 12) return iso(m[3], b, a);
      return iso(m[3], a, b);
    }
    const n = s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    m = n.match(/^(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})$/);
    if (m && MESES[m[2]]) return iso(m[3], MESES[m[2]], m[1]);
    m = n.match(/^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
    if (m && MESES[m[1]]) return iso(m[3], MESES[m[1]], m[2]);
    m = n.match(/^(\d{1,2})[-\s]([a-z]+)[-\s](\d{4})$/);
    if (m && MESES[m[2]]) return iso(m[3], MESES[m[2]], m[1]);
    return "";
  }
  function monto(v) {
    const n = +String(v == null ? "" : v).replace(/[$,\s]/g, "");
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.round(n * 100) / 100;
  }
  function ordenId(v) { return texto(v).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40); }
  function mal(v) {
    const s = norm(v);
    return s === "si" || s === "yes" || s === "true" || s === "1" || s === "malcredito";
  }
  function addMonths(iso, n) {
    const p = String(iso || "").split("-").map(Number);
    if (p.length < 3 || !p[0] || !p[1] || !p[2]) return "";
    const dt = new Date(Date.UTC(p[0], p[1] - 1 + n, 1));
    const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    const day = Math.min(p[2], last);
    return dt.getUTCFullYear() + "-" + String(dt.getUTCMonth() + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }
  function fechaDe(v) {
    if (v && typeof v === "object") {
      if (typeof v.toDate === "function") return fecha(v.toDate());
      if (typeof v.seconds === "number") return fecha(new Date(v.seconds * 1000));
    }
    return fecha(v);
  }
  /* Se muestra cuando ya pasaron 2 meses desde la cancelación. Una fecha vacía no cuenta como reciente. */
  function visibleEn(fechaCancel, hoy) {
    const iso = fechaDe(fechaCancel);
    const lim = addMonths(iso, 2);
    return !!lim && !!hoy && lim <= String(hoy).slice(0, 10);
  }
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
      const orden = ordenId(pick(src, ["orden", "order", "order id"]));
      const cliente = texto(pick(src, ["cliente", "nombre", "name"])).slice(0, 120);
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(orden) || !cliente) {
        warnings.push("Fila " + (i + 1) + ": falta el cliente o la orden.");
        return;
      }
      const fechaRaw = pick(src, ["fecha_cancelacion", "fechacancelacion", "cancel date"]);
      const fechaIso = fecha(fechaRaw);
      if (fechaRaw !== "" && fechaRaw != null && !fechaIso) {
        warnings.push("Fila " + (i + 1) + ": no entendí la fecha de cancelación (" + texto(fechaRaw).slice(0, 40) + ").");
      }
      if (mal(pick(src, ["mal_credito", "malcredito", "credito"]))) {
        warnings.push("Fila " + (i + 1) + ": " + cliente + " tiene mal crédito y no se carga.");
        return;
      }
      by.set(orden, {
        orden: orden,
        cliente: cliente,
        telefono: tel(pick(src, ["telefono", "tel", "phone"])).slice(0, 20),
        direccion: texto(pick(src, ["direccion", "address"])).slice(0, 300),
        productos: texto(pick(src, ["productos", "producto", "products"])).slice(0, 500),
        total: monto(pick(src, ["total", "monto", "amount"])),
        fecha_cancelacion: fechaIso,
        razon: texto(pick(src, ["razon", "reason"])).slice(0, 300),
        emprendedor: texto(pick(src, ["emprendedor", "seller"])).slice(0, 80),
        mal_credito: false
      });
    });
    return { rows: [...by.values()], warnings: warnings };
  }
  /* La distribución de Katerine: ella y sus emprendedores directos. No Andrés ni su grupo. */
  function esDistribucionPrincipal(socioId, ownerId, members) {
    if (!socioId || !ownerId) return false;
    if (socioId === ownerId) return true;
    const m = (members || {})[socioId];
    if (!m || m.role !== "socio") return false;
    if (m.tipo === "Socio distribuidor") return false;
    const nom = String(m.name || "");
    const plano = nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (m.leadsPropios === true || /andr[eé]s\s+mantilla/i.test(nom) || /andres\s+mantilla/i.test(plano)) return false;
    if (m.upline && m.upline !== ownerId) return false;
    if (m.upline === ownerId) return true;
    return m.invitedBy === ownerId;
  }
  return { filas: filas, visibleEn: visibleEn, ordenId: ordenId, addMonths: addMonths, fechaDe: fechaDe, esMalCredito: mal, esDistribucionPrincipal: esDistribucionPrincipal };
});

const VC_ST = {pendiente:"Pendiente", contactado:"Contactado", cita:"Cita", no_interesado:"No interesado"};
function esDirectorPropio(m){ return !!(m && (m.leadsPropios===true || /andr[eé]s\s+mantilla/i.test(m.name||""))); }
/* Cada distribuidor, emprendedor o director (menos Katerine) tiene sus propias canceladas, nunca las de Katerine.
   El equipo de Andrés (o de quien tenga leadsPropios) sigue viendo las de él, como antes. */
function distCancelDe(){
  if (S.isOwner || (typeof esBot==="function" && esBot())) return "";
  const up = S.me?.upline || "";
  if (up && !esDirectorPropio(S.me) && S.me?.tipo!=="Socio distribuidor" && esDirectorPropio(S.members && S.members[up])) return up;
  if (typeof leadsPropios==="function" && leadsPropios()) return S.uid;
  return "";
}
function cancelRef(id){
  const dist = distCancelDe();
  return dist ? S.db.doc("members/"+dist+"/ventascanceladas/"+id) : S.db.doc("ventascanceladas/"+id);
}
function veCanceladas(r){
  if (distCancelDe()) return true;
  return !!(S.isOwner || (typeof esBot==="function" && esBot()) || S.me?.role==="admin" || ((r|| (typeof role==="function" ? role() : ""))==="tele" && !S.me?.upline));
}
function duenaCancelId(){
  const k = typeof ownerUid==="function" ? ownerUid() : "";
  if (k) return k;
  return S.isOwner ? S.uid : "";
}
function citasCanceladasKat(){
  if (distCancelDe()) return [];
  const C = window.Canceladas;
  const K = duenaCancelId();
  if (!C || !C.esDistribucionPrincipal || !K) return [];
  return Object.entries(S.appts||{}).filter(([,a]) => a && a.sale && a.saleStatus==="cancelada" && a.tipoVisita!=="servicio" && C.esDistribucionPrincipal(a.socioId, K, S.members||{}))
    .sort((a,b) => (b[1].when||0) - (a[1].when||0));
}
function nCancelPend(){
  const hoy = typeof today==="function" ? today() : "";
  const C = window.Canceladas;
  const mala = x => C && C.esMalCredito ? C.esMalCredito(x.mal_credito) : !!x.mal_credito;
  const royal = Object.values(S.canceladas||{}).filter(x => !mala(x) && (x.estado_seguimiento||"pendiente")==="pendiente" && C && C.visibleEn(x.fecha_cancelacion, hoy)).length;
  return royal + citasCanceladasKat().length;
}
function viewCanceladas(){
  if (!veCanceladas()) return `<div class="card empty">Esta lista es de Dirección y de las telemarketers del programa.</div>`;
  const C = window.Canceladas;
  const hoy = today();
  const mala = x => C && C.esMalCredito ? C.esMalCredito(x.mal_credito) : !!x.mal_credito;
  const all = Object.entries(S.canceladas||{}).filter(([,x]) => !mala(x));
  const isoDe = x => C && C.fechaDe ? C.fechaDe(x.fecha_cancelacion) : "";
  const listas = all.filter(([,x]) => C && C.visibleEn(x.fecha_cancelacion, hoy));
  const sinFecha = all.filter(([,x]) => !isoDe(x)).length;
  const recientes = all.length - listas.length - sinFecha;
  const anio = S.f.vcAnio || "todos";
  const est = S.f.vcEst || "pendiente";
  const q = (S.f.vcQ||"").trim().toLowerCase();
  const anos = [...new Set(listas.map(([,x]) => isoDe(x).slice(0,4)).filter(Boolean))].sort();
  let rows = listas.filter(([,x]) => {
    if (anio!=="todos" && isoDe(x).slice(0,4)!==anio) return false;
    if (est!=="todos" && (x.estado_seguimiento||"pendiente")!==est) return false;
    if (!q) return true;
    return [x.cliente, x.orden, x.telefono, x.direccion, x.emprendedor, x.productos, x.razon].join(" ").toLowerCase().includes(q);
  });
  const pend = x => (x.estado_seguimiento||"pendiente")==="pendiente" ? 0 : 1;
  rows.sort((a,b) => pend(a[1]) - pend(b[1]) || (isoDe(a[1]) || "9999").localeCompare(isoDe(b[1]) || "9999") || String(a[1].cliente).localeCompare(String(b[1].cliente), "es"));
  const telFmt = t => t && String(t).length===10 ? `(${t.slice(0,3)}) ${t.slice(3,6)}-${t.slice(6)}` : (t||"sin teléfono");
  const dist = distCancelDe();
  const importaKat = !dist && (S.isOwner || esBot() || S.me?.role==="admin");
  const item = ([id,x]) => `<button class="item" data-vc="${esc(id)}" style="display:block"><div class="t">${esc(x.cliente)} ${typeof marcaEstado==="function"?marcaEstado(x.direccion, x.telefono):""} <span class="tag ${(x.estado_seguimiento&&x.estado_seguimiento!=="pendiente")?"tg-good":"tg-warn"}">${esc(VC_ST[x.estado_seguimiento]||"Pendiente")}</span></div><div class="m">Orden ${esc(x.orden)} · ${esc(telFmt(x.telefono))} · cancelada ${esc(isoDe(x)||"sin fecha")}${x.total?" · "+money(x.total):""}${x.emprendedor?" · "+esc(x.emprendedor):""}</div><div class="m">${esc([x.productos, x.direccion, x.razon].filter(Boolean).join(" · "))}</div>${x.notas?`<div class="m">${esc(x.notas)}</div>`:""}</button>`;
  const lunaya = citasCanceladasKat().filter(([,a]) => {
    if (!q) return true;
    const nombre = typeof cName==="function" ? cName(a) : "";
    return [nombre, a.client, a.city, typeof memberName==="function" ? memberName(a.socioId) : ""].join(" ").toLowerCase().includes(q);
  });
  const bloqueLunaya = dist ? "" : `<div class="card"><h2>Canceladas en Lunaya <span class="note">${lunaya.length}</span></h2><p class="note" style="margin-top:-6px">Ventas de Katerine y de sus emprendedores directos que aquí se marcaron canceladas. No incluyen la distribución de Andrés.</p>${lunaya.length?`<div class="list">${lunaya.map(([id,a]) => `<button class="item" data-appt="${esc(id)}" style="display:block"><div class="t">${esc(typeof cName==="function"?cName(a):"Cliente")} ${typeof marcaEstado==="function"?marcaEstado(a.address||a.city, a.phone):""} <span class="tag tg-bad">Cancelada</span></div><div class="m">${fmt(a.when||0,{day:"numeric",month:"short"})}${a.amount?" · "+money(+a.amount||0):""} · vendió ${esc(memberName(a.socioId))}</div></button>`).join("")}</div>`:`<div class="empty">Todavía no hay ventas marcadas como canceladas de Katerine ni de sus emprendedores directos.</div>`}</div>`;
  const volver = S.view!=="cancel" ? `<button class="btn ghost small" id="la-back">← Áreas</button>` : "";
  const subir = dist ? `<label class="btn small">Subir CSV, Excel o JSON<input id="vc-file" type="file" accept=".csv,.xlsx,.xls,.json,text/csv,application/json" hidden></label><button class="btn small ghost" id="vc-imp">Pegar tabla</button>` : (importaKat ? `<button class="btn small" id="vc-imp">Importar CSV o JSON</button>` : "");
  const nota = dist
    ? "Cancelaciones de tu distribución. No incluyen las de Katerine."
    : "De tu distribución: las tuyas y las de tus emprendedores directos. No salen las de Andrés. El archivo de RoyalOne, si falta, lo sube la dueña o la cuenta de bots.";
  return `<div class="card"><div class="row" style="justify-content:space-between">${volver}${subir}</div>
    <h2>Ventas canceladas</h2>
    <p class="note">${nota} ${dist?"Se llaman para volver a sacar cita. ":""}Las de RoyalOne solo salen cuando ya pasaron 2 meses de la cancelación.${recientes?` Hay ${recientes} más reciente${recientes===1?"":"s"} guardada${recientes===1?"":"s"} que todavía no se muestra${recientes===1?"":"n"}.`:""}${sinFecha?` Hay ${sinFecha} sin fecha de cancelación: hay que volver a importar el archivo para que se lea la columna fecha_cancelacion.`:""}</p>
    <input class="i" id="vc-q" placeholder="Buscar cliente, orden o teléfono" value="${esc(q)}">
    <div class="chips" style="margin-top:8px"><button class="chip ${anio==="todos"?"on":""}" data-vcanio="todos">Todos los años</button>${anos.map(a => `<button class="chip ${anio===a?"on":""}" data-vcanio="${a}">${a}</button>`).join("")}</div>
    <div class="chips">${[["pendiente","Pendiente"],["contactado","Contactado"],["cita","Cita"],["no_interesado","No interesado"],["todos","Todos"]].map(([k,l]) => `<button class="chip ${est===k?"on":""}" data-vcest="${k}">${l}</button>`).join("")}</div></div>
    ${bloqueLunaya}
    <div class="card"><h2>Para volver a llamar <span class="note">${rows.length}</span></h2>${rows.length?`<div class="list">${rows.map(item).join("")}</div>`:`<div class="empty">${S.cancelErr?"No se pudieron cargar las órdenes de RoyalOne. Recarga la página.":(listas.length?"Nadie en este filtro.":(dist?"No hay cancelaciones con 2 meses o más.":"No hay órdenes de RoyalOne con 2 meses o más. Si el archivo todavía no se subió, lo sube la dueña o la cuenta de bots."))}</div>`}</div>`;
}
function bindCanceladas(){
  const q = document.getElementById("vc-q"); if (q) q.oninput = () => { S.f.vcQ = q.value; render(); };
  document.querySelectorAll("[data-vcanio]").forEach(b => b.onclick = () => { S.f.vcAnio = b.dataset.vcanio; render(); });
  document.querySelectorAll("[data-vcest]").forEach(b => b.onclick = () => { S.f.vcEst = b.dataset.vcest; render(); });
  document.querySelectorAll("[data-vc]").forEach(b => b.onclick = () => openCancelada(b.dataset.vc));
  const imp = document.getElementById("vc-imp"); if (imp) imp.onclick = () => abrirImportCancel("");
  const file = document.getElementById("vc-file"); if (file) file.onchange = async () => { const f = file.files && file.files[0]; file.value = ""; if (f) abrirImportCancel(f); };
}
async function leerArchivoCancel(file){
  const C = window.Canceladas; if (!C) throw new Error("sin parser");
  const buf = await file.arrayBuffer();
  const name = String(file.name||"").toLowerCase();
  const head = new TextDecoder().decode(buf.slice(0, 80)).trim();
  if (name.endsWith(".json") || name.endsWith(".csv") || name.endsWith(".txt") || head.startsWith("[") || head.startsWith("{") || /^[A-Za-z]/.test(head)) return C.filas(new TextDecoder().decode(buf));
  await new Promise((ok, no) => { if (window.XLSX) return ok(); const s = document.createElement("script"); s.src = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js"; s.onload = ok; s.onerror = () => no(new Error("xlsx")); document.head.appendChild(s); });
  const wb = XLSX.read(buf, {type:"array"});
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header:1, raw:true, defval:""});
  const heads = aoa[0] || [];
  const objs = aoa.slice(1).filter(r => (r||[]).some(c => c!=="" && c!=null)).map(r => { const o = {}; heads.forEach((h,i) => { o[h] = r[i]; }); return o; });
  return C.filas(JSON.stringify(objs));
}
function resumenCancel(got, res){
  const lineas = ["Nuevas: "+res.nuevas, "Actualizadas: "+res.actualizadas, "Omitidas: "+(got.warnings||[]).length];
  (got.warnings||[]).forEach(w => lineas.push(w));
  return lineas.map(l => `<p class="note" style="margin:2px 0">${esc(l)}</p>`).join("");
}
async function guardarCanceladas(rows){
  const dist = distCancelDe();
  let nuevas = 0, actualizadas = 0;
  for (let i = 0; i < rows.length; i += 400) {
    const b = S.db.batch();
    rows.slice(i, i+400).forEach(row => {
      const base = { orden: row.orden, cliente: row.cliente, telefono: row.telefono||"", direccion: row.direccion||"", productos: row.productos||"", total: row.total||0, fecha_cancelacion: row.fecha_cancelacion||"", razon: row.razon||"", emprendedor: row.emprendedor||"", mal_credito: false, actualizado: Date.now(), by: S.uid };
      if (dist) base.dist = dist;
      const prev = (S.canceladas||{})[row.orden];
      if (prev) { b.set(cancelRef(row.orden), base, {merge:true}); actualizadas++; }
      else { b.set(cancelRef(row.orden), Object.assign({ estado_seguimiento: "pendiente", notas: "" }, base)); nuevas++; }
    });
    await b.commit();
  }
  return { nuevas: nuevas, actualizadas: actualizadas };
}
function abrirImportCancel(file){
  openModal(`<h3>${file?"Subir ventas canceladas":"Importar ventas canceladas"}</h3><p class="note">Columnas: orden, cliente, telefono, direccion, productos, total, fecha_cancelacion, razon, emprendedor. Opcional: mal_credito (sí se omite). La misma orden se actualiza y no se borra el seguimiento. Sirve CSV, Excel o JSON.</p>${file?`<p class="note">Archivo: ${esc(file.name)}</p>`:`<textarea class="i" id="vc-txt" style="min-height:160px" placeholder="orden,cliente,telefono,direccion,productos,total,fecha_cancelacion,razon,emprendedor"></textarea>`}<div id="vc-res"></div><div class="row"><button class="btn" id="vc-ok">${file?"Subir":"Importar"}</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.getElementById("vc-ok").onclick = async () => {
      const C = window.Canceladas; if (!C) return;
      let got;
      try { got = file ? await leerArchivoCancel(file) : C.filas(document.getElementById("vc-txt").value); }
      catch (e) { return toast("No pude leer el archivo."); }
      const box = document.getElementById("vc-res");
      if (!got.rows.length) { if (box) box.innerHTML = resumenCancel(got, {nuevas:0, actualizadas:0}); return toast(got.warnings[0] || "No hay filas."); }
      try {
        const res = await guardarCanceladas(got.rows);
        if (box) box.innerHTML = resumenCancel(got, res);
        document.getElementById("vc-ok").disabled = true;
        toast("Listo: "+res.nuevas+" nuevas, "+res.actualizadas+" actualizadas.");
      } catch (e) { console.log(e); toast("No se pudo guardar."); }
    };
    if (file) document.getElementById("vc-ok").click();
  });
}
function openCancelada(id){
  const x = (S.canceladas||{})[id]; if (!x) return;
  const tel = x.telefono || "";
  openModal(`<h3>${esc(x.cliente)} ${typeof marcaEstado==="function"?marcaEstado(x.direccion, x.telefono):""}</h3>
    <p class="note" style="margin:0">Orden ${esc(x.orden)} · cancelada ${esc(x.fecha_cancelacion||"sin fecha")}${x.total?" · "+money(x.total):""}${x.emprendedor?" · "+esc(x.emprendedor):""}</p>
    ${x.productos?`<p class="note" style="margin:0">${esc(x.productos)}</p>`:""}
    ${x.direccion?`<p class="note" style="margin:0">${esc(x.direccion)}</p>`:""}
    ${x.razon?`<p class="note" style="margin:0">${esc(x.razon)}</p>`:""}
    <div class="row">${tel?`<a class="btn" href="tel:+1${esc(tel)}">📞 Llamar</a><a class="btn dark" target="_blank" rel="noopener" href="https://wa.me/1${esc(tel)}">WhatsApp</a><a class="btn ghost" href="sms:+1${esc(tel)}">Mensaje</a>`:`<span class="note">Sin teléfono</span>`}</div>
    <label class="f">Seguimiento<select class="i" id="vc-st">${Object.entries(VC_ST).map(([k,v]) => `<option value="${k}" ${(x.estado_seguimiento||"pendiente")===k?"selected":""}>${v}</option>`).join("")}</select></label>
    <label class="f">Notas<textarea class="i" id="vc-n">${esc(x.notas||"")}</textarea></label>
    <div class="row"><button class="btn" id="vc-save">Guardar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.getElementById("vc-save").onclick = async () => {
      const o = { estado_seguimiento: document.getElementById("vc-st").value, notas: document.getElementById("vc-n").value.trim().slice(0,1000), actualizado: Date.now() };
      try { await cancelRef(id).update(o); Object.assign(S.canceladas[id], o); toast("Guardado"); closeModal(); render(); }
      catch (e) { console.log(e); toast("No se pudo guardar."); }
    };
  });
}
