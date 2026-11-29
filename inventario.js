/* Inventario compartido de Katerine (lunatikat) y Andrés Mantilla.
   No vive dentro de un miembro. Lo leen y lo escriben solo ellos dos y la cuenta
   de bots (Iker habla con Katerine y anota aquí). Las telemarketers y los
   vendedores no lo ven.

   Colecciones (las tres al nivel de la base, no en members/{uid}):

   inventario/{codigo}
     codigo      igual al id. Letras, números, _ o -. Ejemplo: FP3K
     nombre      nombre del producto
     cantidad    piezas que hay ahora (entero, 0 o más)
     ubicacion   lugar o nota
     actualizado milisegundos
     by          uid de quien lo tocó por última vez

   inventarioMov/{id}   un movimiento. El id lo pone Firestore.
     fecha     AAAA-MM-DD
     codigo, nombre
     cantidad  piezas que entran, que salen, o el conteo nuevo si es ajuste
     tipo      entrada | salida | ajuste
     razon     por qué
     cliente   cliente o pedido, si hay. Vacío si no aplica
     pedido    id del pedido a Hy Cite, si este movimiento nació al marcarlo recibido
     anterior  existencia antes
     queda     existencia después
     by        uid
     byName    nombre de quien lo anotó (Iker, Katerine, Andrés)
     at        milisegundos

   La existencia cambia así, y las reglas exigen la misma cuenta:
     entrada: queda = anterior + cantidad   (cantidad > 0)
     salida:  queda = anterior - cantidad   (no baja de 0)
     ajuste:  queda = cantidad              (el número es lo que quedó contado)

   Iker escribe el movimiento Y inventario/{codigo}.cantidad en el mismo lote.
   Borrar un movimiento no devuelve las piezas: para corregir se anota otro
   movimiento (la salida contraria, o un ajuste).

   inventarioPed/{id}   pedido a Hy Cite
     estado      borrador | enviado | recibido
     items       lista de { codigo, nombre, cantidad }
     notas
     creado, actualizado   milisegundos
     by          uid
     recibidoAt  milisegundos, o 0 si todavía no llega

   Al pasar a recibido, cada ítem genera una entrada y sube la existencia.
   Solo una vez.

   inventarioPrestamo/{id}   mercancía prestada
     codigo, nombre, cantidad
     quien       a quién se le prestó
     fecha       AAAA-MM-DD, el día del préstamo
     nota
     estado      pendiente | devuelto | no_regreso
     creado, actualizado
     by, byName
     cerradoAt   milisegundos, o 0 si sigue pendiente
     cerradoPor  uid de quien lo cerró, o vacío

   Al registrarlo se anota una salida y baja la existencia. Devuelto anota
   una entrada y las piezas vuelven. No regresó / se vendió solo cierra el
   préstamo: las piezas no vuelven.
*/
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Inventario = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function norm(s) { return String(s == null ? "" : s).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""); }
  function texto(v) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim(); }
  function codigoDe(v) { return texto(v).toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40); }
  function entero(v) {
    if (v === "" || v == null) return null;
    const n = Math.round(+String(v).replace(/[$,\s]/g, ""));
    if (!Number.isFinite(n) || n < 0) return null;
    return n;
  }
  function fecha(v) {
    const s = texto(v);
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + "-" + m[2] + "-" + m[3];
    m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (!m) return "";
    return m[3] + "-" + String(+m[1]).padStart(2, "0") + "-" + String(+m[2]).padStart(2, "0");
  }
  function tipoDe(v) {
    const s = norm(v);
    if (s === "entrada" || s === "in" || s === "entra") return "entrada";
    if (s === "salida" || s === "out" || s === "sale") return "salida";
    if (s === "ajuste" || s === "ajustar" || s === "conteo") return "ajuste";
    return "";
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
  /* anterior es lo que hay. cantidad es lo que entra, sale, o el conteo nuevo. */
  function aplicar(anterior, tipo, cantidad) {
    const antes = Math.max(0, Math.round(+anterior) || 0);
    const n = Math.round(+cantidad);
    const tipoOk = tipo === "entrada" || tipo === "salida" || tipo === "ajuste";
    if (!tipoOk || !Number.isFinite(n) || n < 0) return { ok: false, anterior: antes, cantidad: 0, queda: antes, motivo: "Revisa el tipo y la cantidad." };
    if (tipo === "entrada") {
      if (n <= 0) return { ok: false, anterior: antes, cantidad: n, queda: antes, motivo: "La entrada tiene que ser mayor a 0." };
      return { ok: true, anterior: antes, cantidad: n, queda: antes + n, motivo: "" };
    }
    if (tipo === "salida") {
      if (n <= 0) return { ok: false, anterior: antes, cantidad: n, queda: antes, motivo: "La salida tiene que ser mayor a 0." };
      if (n > antes) return { ok: false, anterior: antes, cantidad: n, queda: antes, motivo: "No hay tantas piezas (hay " + antes + ")." };
      return { ok: true, anterior: antes, cantidad: n, queda: antes - n, motivo: "" };
    }
    return { ok: true, anterior: antes, cantidad: n, queda: n, motivo: "" };
  }
  function filasExistencia(raw) {
    const warnings = [];
    const by = new Map();
    parseTabla(raw).forEach(function (src, i) {
      const codigo = codigoDe(pick(src, ["codigo", "modelo", "model", "sku"]));
      const nombre = texto(pick(src, ["nombre", "producto", "name"])).slice(0, 120);
      const cantidad = entero(pick(src, ["cantidad", "qty", "quantity", "stock"]));
      if (!codigo || !nombre || cantidad == null) { warnings.push("Fila " + (i + 1) + ": falta código, nombre o cantidad."); return; }
      by.set(codigo, { codigo: codigo, nombre: nombre, cantidad: cantidad, ubicacion: texto(pick(src, ["ubicacion", "location", "notas", "nota", "notes"])).slice(0, 200) });
    });
    return { kind: "existencias", rows: [...by.values()], warnings: warnings };
  }
  function filasMovimiento(raw) {
    const warnings = [];
    const rows = [];
    parseTabla(raw).forEach(function (src, i) {
      const codigo = codigoDe(pick(src, ["codigo", "modelo", "model", "sku"]));
      const nombre = texto(pick(src, ["nombre", "producto", "name"])).slice(0, 120);
      const cantidad = entero(pick(src, ["cantidad", "qty", "quantity"]));
      const tipo = tipoDe(pick(src, ["tipo", "type"]));
      if (!codigo || !tipo || cantidad == null) { warnings.push("Fila " + (i + 1) + ": falta código, tipo (entrada, salida o ajuste) o cantidad."); return; }
      rows.push({
        fecha: fecha(pick(src, ["fecha", "date"])),
        codigo: codigo,
        nombre: nombre,
        cantidad: cantidad,
        tipo: tipo,
        razon: texto(pick(src, ["razon", "motivo", "reason"])).slice(0, 300),
        cliente: texto(pick(src, ["cliente", "pedido", "orden", "order", "client"])).slice(0, 120)
      });
    });
    return { kind: "movimientos", rows: rows, warnings: warnings };
  }
  function filasPedido(raw) {
    const warnings = [];
    const rows = [];
    parseTabla(raw).forEach(function (src, i) {
      const codigo = codigoDe(pick(src, ["codigo", "modelo", "model", "sku"]));
      const nombre = texto(pick(src, ["nombre", "producto", "name"])).slice(0, 120);
      const cantidad = entero(pick(src, ["cantidad", "qty", "quantity"]));
      if (!codigo || !nombre || !cantidad) { warnings.push("Fila " + (i + 1) + ": falta código, nombre o cantidad."); return; }
      rows.push({ codigo: codigo, nombre: nombre, cantidad: cantidad });
    });
    return { kind: "pedido", rows: rows, warnings: warnings };
  }
  function filas(raw) {
    const tabla = parseTabla(raw);
    const esMov = tabla.some(function (src) { return pick(src, ["tipo", "type"]) !== ""; });
    return esMov ? filasMovimiento(raw) : filasExistencia(raw);
  }
  /* Busca por nombre o código, sin acentos ni espacios. "cafetera" encuentra "Cafetera 12 tazas". */
  function buscar(lista, q) {
    const n = norm(q);
    if (!n) return [];
    return (lista || []).filter(function (p) {
      if (!p) return false;
      return norm(p.nombre).indexOf(n) >= 0 || norm(p.codigo).indexOf(n) >= 0;
    }).slice(0, 12);
  }
  function fichaPrestamo(p) {
    const codigo = codigoDe(p && p.codigo);
    const nombre = texto(p && p.nombre).slice(0, 120);
    const cantidad = entero(p && p.cantidad);
    const quien = texto(p && p.quien).slice(0, 80);
    const dia = fecha(p && p.fecha);
    const nota = texto(p && p.nota).slice(0, 300);
    if (!codigo || !nombre) return { ok: false, motivo: "Elige el producto.", row: null };
    if (!cantidad) return { ok: false, motivo: "La cantidad tiene que ser mayor a 0.", row: null };
    if (!quien) return { ok: false, motivo: "Escribe a quién se lo prestaste.", row: null };
    if (!dia) return { ok: false, motivo: "La fecha no se entendió.", row: null };
    return { ok: true, motivo: "", row: { codigo: codigo, nombre: nombre, cantidad: cantidad, quien: quien, fecha: dia, nota: nota, estado: "pendiente" } };
  }
  return { codigoDe: codigoDe, aplicar: aplicar, buscar: buscar, fichaPrestamo: fichaPrestamo, filas: filas, filasExistencia: filasExistencia, filasMovimiento: filasMovimiento, filasPedido: filasPedido, parseTabla: parseTabla, tipoDe: tipoDe, fecha: fecha };
});

function veInventario(){
  if (typeof S === "undefined" || !S) return false;
  if (S.isOwner || (typeof esBot === "function" && esBot())) return true;
  const m = S.me || {};
  return !!(m.leadsPropios === true || /andr[eé]s\s+mantilla/i.test(m.name || ""));
}
function viewInventario(){
  if (!veInventario()) return `<div class="card empty">El inventario es solo de Katerine y Andrés.</div>`;
  const sec = S.f.inv || "stock";
  const chips = [["stock","Existencias"],["salida","Salida de producto"],["pre","Préstamos"],["mov","Movimientos"],["ped","Pedidos a Hy Cite"]];
  const cabeza = `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Inventario</h2></div>
    <p class="note">Mercancía de Katerine y Andrés. Lo anotan ellos o Iker, con la cuenta de bots. Una entrada suma, una salida resta y un ajuste deja el conteo que se escribe.</p>
    <div class="chips">${chips.map(([k,l]) => `<button class="chip ${sec===k?"on":""}" data-inv="${k}">${l}</button>`).join("")}</div></div>`;
  if (sec === "salida") return cabeza + vistaSalida();
  if (sec === "pre") return cabeza + vistaPrestamos();
  if (sec === "mov") return cabeza + vistaMovimientos();
  if (sec === "ped") return cabeza + vistaPedidos();
  return cabeza + vistaExistencias();
}
function vistaSalida(){
  const I = window.Inventario;
  const q = S.f.invSalQ || "";
  const lista = Object.entries(S.inventario || {}).map(([id,x]) => ({ codigo: x.codigo || id, nombre: x.nombre || id, cantidad: Math.max(0, Math.round(+x.cantidad || 0)) }));
  const hits = I ? I.buscar(lista, q) : [];
  if (S.f.invSalCod && !hits.some(p => p.codigo === S.f.invSalCod)) S.f.invSalCod = "";
  if (!S.f.invSalCod && hits.length === 1) S.f.invSalCod = hits[0].codigo;
  const sel = hits.find(p => p.codigo === S.f.invSalCod) || null;
  const cant = Math.max(0, Math.round(+S.f.invSalN || 0));
  const nota = S.f.invSalNota || "";
  const r = sel && cant > 0 && I ? I.aplicar(sel.cantidad, "salida", cant) : null;
  const aviso = r && !r.ok ? r.motivo : "";
  const quedaTxt = !sel ? "" : (r && r.ok ? "Si la registras, quedan " + r.queda + "." : "Hay " + sel.cantidad + ".");
  const opcion = p => `<button type="button" class="item" data-invsal="${esc(p.codigo)}" style="display:block;text-align:left"><div class="t">${esc(p.nombre)} ${p.codigo===S.f.invSalCod?'<span class="tag tg-good">Elegido</span>':""}</div><div class="m">${esc(p.codigo)} · hay ${p.cantidad}</div></button>`;
  const hist = Object.entries(S.invMov || {}).filter(([,x]) => x && x.tipo === "salida").sort((a,b) => (b[1].at||0) - (a[1].at||0)).slice(0, 80);
  const fila = ([,x]) => `<div class="item" style="cursor:default"><div><div class="t">${esc(x.nombre || x.codigo)} <b>−${x.cantidad}</b></div><div class="m">${esc(x.fecha||"")} · lo anotó ${esc(x.byName || "—")} · quedan ${x.queda}${x.razon&&x.razon!=="Salida de producto"?" · "+esc(x.razon):""}${x.cliente&&x.cliente!==x.razon?" · "+esc(x.cliente):""}</div></div></div>`;
  return `<div class="card"><h2>Salida de producto</h2>
    <p class="note" style="margin-top:-6px">Escribe el nombre (por ejemplo, cafetera), cuántas salieron y, si quieres, para qué cliente o vendedor. Lunaya las resta y dice cuántas quedan.</p>
    <label class="f">Producto<input class="i" id="inv-sal-q" value="${esc(q)}" placeholder="cafetera" autocomplete="off"></label>
    ${q && !hits.length ? `<div class="empty">No hay un producto con ese nombre. Agrégalo en Existencias.</div>` : (hits.length ? `<div class="list">${hits.map(opcion).join("")}</div>` : `<p class="note">Escribe al menos una letra del nombre.</p>`)}
    ${sel?`<p class="note" style="margin-bottom:0"><b>${esc(sel.nombre)}</b>. ${quedaTxt}</p>`:""}
    ${aviso?`<div class="banner bad">${esc(aviso)} No se anota y el inventario no baja de 0.</div>`:""}
    <div class="grid2">
      <label class="f">Cuántas salieron<input class="i" id="inv-sal-n" type="number" min="1" step="1" value="${cant||""}" placeholder="1"></label>
      <label class="f">Nota (opcional)<input class="i" id="inv-sal-nota" maxlength="120" value="${esc(nota)}" placeholder="Cliente o vendedor"></label>
    </div>
    <button class="btn" id="inv-sal-ok" ${sel&&r&&r.ok?"":"disabled"}>Registrar salida</button></div>
    <div class="card"><h2>Historial de salidas <span class="note">${hist.length}</span></h2>${hist.length?`<div class="list">${hist.map(fila).join("")}</div>`:`<div class="empty">Todavía no hay salidas.</div>`}</div>`;
}
function vistaPrestamos(){
  const I = window.Inventario;
  const q = S.f.invPreQ || "";
  const lista = Object.entries(S.inventario || {}).map(([id,x]) => ({ codigo: x.codigo || id, nombre: x.nombre || id, cantidad: Math.max(0, Math.round(+x.cantidad || 0)) }));
  const hits = I ? I.buscar(lista, q) : [];
  if (S.f.invPreCod && !hits.some(p => p.codigo === S.f.invPreCod)) S.f.invPreCod = "";
  if (!S.f.invPreCod && hits.length === 1) S.f.invPreCod = hits[0].codigo;
  const sel = hits.find(p => p.codigo === S.f.invPreCod) || null;
  const cant = Math.max(0, Math.round(+S.f.invPreN || 0));
  const quien = S.f.invPreQuien || "";
  const nota = S.f.invPreNota || "";
  const dia = S.f.invPreFecha || (typeof today === "function" ? today() : "");
  const r = sel && cant > 0 && I ? I.aplicar(sel.cantidad, "salida", cant) : null;
  const aviso = r && !r.ok ? r.motivo : "";
  const quedaTxt = !sel ? "" : (r && r.ok ? "Si lo prestas, quedan " + r.queda + " disponibles." : "Hay " + sel.cantidad + " disponibles.");
  const opcion = p => `<button type="button" class="item" data-invpre="${esc(p.codigo)}" style="display:block;text-align:left"><div class="t">${esc(p.nombre)} ${p.codigo===S.f.invPreCod?'<span class="tag tg-good">Elegido</span>':""}</div><div class="m">${esc(p.codigo)} · hay ${p.cantidad}</div></button>`;
  const todos = Object.entries(S.invPre || {});
  const pend = todos.filter(([,x]) => (x.estado || "pendiente") === "pendiente").sort((a,b) => String(a[1].fecha||"").localeCompare(String(b[1].fecha||"")) || String(a[1].quien||"").localeCompare(String(b[1].quien||""), "es"));
  const cerr = todos.filter(([,x]) => x.estado && x.estado !== "pendiente").sort((a,b) => (b[1].cerradoAt||0) - (a[1].cerradoAt||0)).slice(0, 80);
  const etiq = { devuelto: "Devuelto", no_regreso: "No regresó / se vendió" };
  const itemP = ([id,x]) => `<div class="item" style="cursor:default"><div style="min-width:0;flex:1"><div class="t">${esc(x.nombre || x.codigo)} <b>${x.cantidad}</b></div><div class="m">Lo tiene ${esc(x.quien)} · desde ${esc(x.fecha||"")}${x.nota?" · "+esc(x.nota):""}</div></div><div class="row" style="flex-wrap:nowrap;flex:none"><button class="btn small" data-predev="${esc(id)}">Devuelto</button><button class="btn small ghost" data-prenov="${esc(id)}">No regresó / se vendió</button></div></div>`;
  const itemC = ([,x]) => `<div class="item" style="cursor:default"><div><div class="t">${esc(x.nombre || x.codigo)} <b>${x.cantidad}</b> <span class="tag ${x.estado==="devuelto"?"tg-good":"tg-warn"}">${etiq[x.estado]||esc(x.estado)}</span></div><div class="m">${esc(x.quien)} · prestado ${esc(x.fecha||"")}${x.nota?" · "+esc(x.nota):""}</div></div></div>`;
  const listo = !!(sel && r && r.ok && quien.trim() && dia);
  return `<div class="card"><h2>Préstamos</h2>
    <p class="note" style="margin-top:-6px">Mercancía que se le presta a alguien. Al registrarlo sale del inventario disponible. Si lo devuelven, las piezas vuelven. Si no regresó o se vendió, se cierra y no vuelven.</p>
    <label class="f">Producto<input class="i" id="inv-pre-q" value="${esc(q)}" placeholder="cafetera" autocomplete="off"></label>
    ${q && !hits.length ? `<div class="empty">No hay un producto con ese nombre. Agrégalo en Existencias.</div>` : (hits.length ? `<div class="list">${hits.map(opcion).join("")}</div>` : `<p class="note">Escribe al menos una letra del nombre.</p>`)}
    ${sel?`<p class="note" style="margin-bottom:0"><b>${esc(sel.nombre)}</b>. ${quedaTxt}</p>`:""}
    ${aviso?`<div class="banner bad">${esc(aviso)} No se presta y el inventario no baja de 0.</div>`:""}
    <div class="grid2">
      <label class="f">Cuántas<input class="i" id="inv-pre-n" type="number" min="1" step="1" value="${cant||""}" placeholder="1"></label>
      <label class="f">A quién<input class="i" id="inv-pre-quien" maxlength="80" value="${esc(quien)}" placeholder="Nombre"></label>
      <label class="f">Fecha<input class="i" id="inv-pre-fecha" type="date" value="${esc(dia)}"></label>
      <label class="f">Nota (opcional)<input class="i" id="inv-pre-nota" maxlength="300" value="${esc(nota)}" placeholder="Para qué o algún detalle"></label>
    </div>
    <button class="btn" id="inv-pre-ok" ${listo?"":"disabled"}>Registrar préstamo</button></div>
    <div class="card"><h2>Pendientes <span class="note">${pend.length}</span></h2>${pend.length?`<div class="list">${pend.map(itemP).join("")}</div>`:`<div class="empty">Nadie tiene mercancía prestada.</div>`}</div>
    <div class="card"><h2>Préstamos cerrados <span class="note">${cerr.length}</span></h2>${cerr.length?`<div class="list">${cerr.map(itemC).join("")}</div>`:`<div class="empty">Todavía no hay préstamos cerrados.</div>`}</div>`;
}
function vistaExistencias(){
  const q = (S.f.invQ || "").trim().toLowerCase();
  const all = Object.entries(S.inventario || {}).sort((a,b) => String(a[1].nombre||a[0]).localeCompare(String(b[1].nombre||b[0]), "es"));
  const rows = all.filter(([,x]) => !q || [x.codigo, x.nombre, x.ubicacion].join(" ").toLowerCase().includes(q));
  const piezas = all.reduce((s, [,x]) => s + (+x.cantidad || 0), 0);
  const item = ([id,x]) => `<div class="item" style="cursor:default"><div style="min-width:0;flex:1"><div class="t">${esc(x.nombre || id)} <span class="tag tg-mute">${esc(x.codigo || id)}</span></div><div class="m">${x.cantidad} piezas${x.ubicacion?" · "+esc(x.ubicacion):""}${x.actualizado?" · "+esc(fmt(x.actualizado,{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})):""}</div></div><button class="btn small ghost" data-invprod="${esc(id)}">Editar</button></div>`;
  return `<div class="card"><div class="tiles"><div class="tile"><b>${all.length}</b><span>Productos</span></div><div class="tile"><b>${piezas}</b><span>Piezas</span></div></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="inv-prod">＋ Producto</button><button class="btn" id="inv-mov">＋ Movimiento</button><button class="btn ghost" id="inv-imp">Pegar tabla</button></div></div>
    <div class="card"><input class="i" id="inv-q" placeholder="Buscar código o nombre" value="${esc(q)}">${rows.length?`<div class="list" style="margin-top:8px">${rows.map(item).join("")}</div>`:`<div class="empty">${all.length?"Nada con esa búsqueda.":"Todavía no hay productos. Agrégalos o pega la lista."}</div>`}</div>`;
}
function vistaMovimientos(){
  const rows = Object.entries(S.invMov || {}).sort((a,b) => (b[1].at||0) - (a[1].at||0)).slice(0, 200);
  const tag = t => t==="entrada"?"tg-good":t==="salida"?"tg-bad":"tg-warn";
  const etiq = {entrada:"Entrada", salida:"Salida", ajuste:"Ajuste"};
  const item = ([,x]) => `<div class="item" style="cursor:default"><div><div class="t">${esc(x.nombre || x.codigo)} <span class="tag ${tag(x.tipo)}">${etiq[x.tipo]||esc(x.tipo)}</span> <b>${x.tipo==="ajuste"?x.queda:x.cantidad}</b></div><div class="m">${esc(x.fecha||"")} · ${esc(x.codigo)} · había ${x.anterior} → quedan ${x.queda}${x.razon?" · "+esc(x.razon):""}${x.cliente?" · "+esc(x.cliente):""}</div><div class="m">Lo anotó ${esc(x.byName || "—")}</div></div></div>`;
  return `<div class="card"><div class="row"><button class="btn" id="inv-mov">＋ Movimiento</button><button class="btn ghost" id="inv-imp">Pegar movimientos</button></div>
    <p class="note" style="margin-bottom:0">Para corregir un error no se borra: se anota la salida contraria o un ajuste con el conteo real.</p></div>
    <div class="card"><h2>Movimientos <span class="note">${rows.length}</span></h2>${rows.length?`<div class="list">${rows.map(item).join("")}</div>`:`<div class="empty">Todavía no hay movimientos.</div>`}</div>`;
}
function vistaPedidos(){
  const rows = Object.entries(S.invPed || {}).sort((a,b) => (b[1].actualizado||b[1].creado||0) - (a[1].actualizado||a[1].creado||0));
  const etiq = {borrador:"Borrador", enviado:"Enviado", recibido:"Recibido"};
  const tag = e => e==="recibido"?"tg-good":e==="enviado"?"tg-warn":"tg-mute";
  const item = ([id,x]) => { const n = (x.items||[]).reduce((s,it) => s + (+it.cantidad||0), 0);
    return `<button class="item" data-invped="${esc(id)}" style="display:block"><div class="t">Pedido <span class="tag ${tag(x.estado)}">${etiq[x.estado]||esc(x.estado)}</span></div><div class="m">${(x.items||[]).length} productos · ${n} piezas${x.notas?" · "+esc(x.notas):""}</div></button>`; };
  return `<div class="card"><div class="row"><button class="btn" id="inv-ped">＋ Pedido</button><button class="btn ghost" id="inv-imp">Pegar ítems de un pedido</button></div>
    <p class="note" style="margin-bottom:0">Borrador, enviado o recibido. Al marcarlo recibido, esas piezas entran al inventario.</p></div>
    <div class="card"><h2>Pedidos <span class="note">${rows.length}</span></h2>${rows.length?`<div class="list">${rows.map(item).join("")}</div>`:`<div class="empty">Todavía no hay pedidos a Hy Cite.</div>`}</div>`;
}
function bindInventario(){
  document.querySelectorAll("[data-inv]").forEach(b => b.onclick = () => { S.f.inv = b.dataset.inv; render(); });
  const q = document.getElementById("inv-q"); if (q) q.oninput = () => { S.f.invQ = q.value; render(); };
  const sq = document.getElementById("inv-sal-q"); if (sq) sq.oninput = () => { S.f.invSalQ = sq.value; S.f.invSalCod = ""; render(); };
  const sn = document.getElementById("inv-sal-n"); if (sn) sn.oninput = () => { S.f.invSalN = sn.value; render(); };
  const snota = document.getElementById("inv-sal-nota"); if (snota) snota.oninput = () => { S.f.invSalNota = snota.value; render(); };
  document.querySelectorAll("[data-invsal]").forEach(b => b.onclick = () => { S.f.invSalCod = b.dataset.invsal; render(); });
  const sok = document.getElementById("inv-sal-ok"); if (sok) sok.onclick = () => registrarSalida();
  const pq = document.getElementById("inv-pre-q"); if (pq) pq.oninput = () => { S.f.invPreQ = pq.value; S.f.invPreCod = ""; render(); };
  const pn = document.getElementById("inv-pre-n"); if (pn) pn.oninput = () => { S.f.invPreN = pn.value; render(); };
  const pquien = document.getElementById("inv-pre-quien"); if (pquien) pquien.oninput = () => { S.f.invPreQuien = pquien.value; render(); };
  const pfecha = document.getElementById("inv-pre-fecha"); if (pfecha) pfecha.onchange = () => { S.f.invPreFecha = pfecha.value; render(); };
  const pnota = document.getElementById("inv-pre-nota"); if (pnota) pnota.oninput = () => { S.f.invPreNota = pnota.value; render(); };
  document.querySelectorAll("[data-invpre]").forEach(b => b.onclick = () => { S.f.invPreCod = b.dataset.invpre; render(); });
  const pok = document.getElementById("inv-pre-ok"); if (pok) pok.onclick = () => registrarPrestamo();
  document.querySelectorAll("[data-predev]").forEach(b => b.onclick = () => cerrarPrestamo(b.dataset.predev, "devuelto"));
  document.querySelectorAll("[data-prenov]").forEach(b => b.onclick = () => cerrarPrestamo(b.dataset.prenov, "no_regreso"));
  const prod = document.getElementById("inv-prod"); if (prod) prod.onclick = () => openProducto("");
  const mov = document.getElementById("inv-mov"); if (mov) mov.onclick = () => openMovimiento();
  const ped = document.getElementById("inv-ped"); if (ped) ped.onclick = () => openPedido("");
  document.querySelectorAll("[data-invprod]").forEach(b => b.onclick = () => openProducto(b.dataset.invprod));
  document.querySelectorAll("[data-invped]").forEach(b => b.onclick = () => openPedido(b.dataset.invped));
  const imp = document.getElementById("inv-imp"); if (imp) imp.onclick = () => abrirPegado(S.f.inv || "stock");
}
function nombreDe(uid){ return (S.me && S.me.name) || (typeof memberName === "function" ? memberName(uid) : "") || ""; }
function fichaProducto(cod, extra){
  const prev = (S.inventario || {})[cod] || {};
  return { codigo: cod, nombre: String(extra.nombre || prev.nombre || cod).slice(0, 120), cantidad: Math.max(0, Math.round(+extra.cantidad || 0)), ubicacion: String(extra.ubicacion != null ? extra.ubicacion : (prev.ubicacion || "")).slice(0, 200), actualizado: Date.now(), by: S.uid };
}
async function loteMovimientos(lista){
  const I = window.Inventario;
  const cache = {};
  const antesDe = cod => { if (cache[cod] != null) return cache[cod]; const n = Math.max(0, Math.round(+(((S.inventario||{})[cod]||{}).cantidad) || 0)); cache[cod] = n; return n; };
  const warnings = [];
  let n = 0;
  for (let i = 0; i < lista.length; i += 200) {
    const bt = S.db.batch();
    let usados = 0;
    lista.slice(i, i + 200).forEach(row => {
      const antes = antesDe(row.codigo);
      const r = I.aplicar(antes, row.tipo, row.cantidad);
      if (!r.ok) { warnings.push(row.codigo + ": " + r.motivo); return; }
      cache[row.codigo] = r.queda;
      const prev = (S.inventario || {})[row.codigo] || {};
      bt.set(S.db.collection("inventarioMov").doc(), { fecha: row.fecha || (typeof today === "function" ? today() : ""), codigo: row.codigo, nombre: (row.nombre || prev.nombre || row.codigo).slice(0, 120), cantidad: r.cantidad, tipo: row.tipo, razon: String(row.razon || "").slice(0, 300), cliente: String(row.cliente || "").slice(0, 120), pedido: String(row.pedido || "").slice(0, 40), anterior: r.anterior, queda: r.queda, by: S.uid, byName: String(row.byName || nombreDe(S.uid)).slice(0, 80), at: Date.now() });
      bt.set(S.db.doc("inventario/" + row.codigo), fichaProducto(row.codigo, { nombre: row.nombre || prev.nombre, cantidad: r.queda, ubicacion: row.ubicacion != null ? row.ubicacion : prev.ubicacion }), { merge: true });
      usados++; n++;
    });
    if (usados) await bt.commit();
  }
  return { n: n, warnings: warnings };
}
function docPrestamo(row){
  const ahora = Date.now();
  return { codigo: row.codigo, nombre: row.nombre, cantidad: row.cantidad, quien: row.quien, fecha: row.fecha, nota: row.nota || "", estado: "pendiente", creado: ahora, actualizado: ahora, by: S.uid, byName: String(nombreDe(S.uid)).slice(0, 80), cerradoAt: 0, cerradoPor: "" };
}
async function registrarPrestamo(){
  const I = window.Inventario;
  const cod = S.f.invPreCod || "";
  const p = (S.inventario || {})[cod];
  const cant = Math.round(+S.f.invPreN || 0);
  const quien = String(S.f.invPreQuien || "").trim();
  const dia = S.f.invPreFecha || (typeof today === "function" ? today() : "");
  const nota = String(S.f.invPreNota || "").trim();
  if (!p) return toast("Elige el producto de la lista.");
  const ficha = I.fichaPrestamo({ codigo: cod, nombre: p.nombre || cod, cantidad: cant, quien: quien, fecha: dia, nota: nota });
  if (!ficha.ok) return toast(ficha.motivo);
  const stock = I.aplicar(p.cantidad, "salida", ficha.row.cantidad);
  if (!stock.ok) return toast(stock.motivo + " No se anota.");
  try {
    const ref = S.db.collection("inventarioPrestamo").doc();
    const bt = S.db.batch();
    bt.set(S.db.collection("inventarioMov").doc(), { fecha: ficha.row.fecha, codigo: cod, nombre: ficha.row.nombre, cantidad: stock.cantidad, tipo: "salida", razon: ("Préstamo a " + ficha.row.quien).slice(0, 300), cliente: ficha.row.quien, pedido: ref.id.slice(0, 40), anterior: stock.anterior, queda: stock.queda, by: S.uid, byName: String(nombreDe(S.uid)).slice(0, 80), at: Date.now() });
    bt.set(S.db.doc("inventario/" + cod), fichaProducto(cod, { nombre: ficha.row.nombre, cantidad: stock.queda }), { merge: true });
    bt.set(ref, docPrestamo(ficha.row));
    await bt.commit();
    S.f.invPreN = "";
    S.f.invPreNota = "";
    toast("Prestado. Quedan " + stock.queda + " disponibles.");
    render();
  } catch (e) { console.log(e); toast("No se pudo anotar el préstamo."); }
}
async function cerrarPrestamo(id, estado){
  const x = (S.invPre || {})[id];
  if (!x || (x.estado || "pendiente") !== "pendiente") return;
  if (estado !== "devuelto" && estado !== "no_regreso") return;
  if (estado === "no_regreso" && !confirm("¿Cerrar este préstamo sin regresar las piezas? El inventario no sube.")) return;
  const ahora = Date.now();
  const cierre = { estado: estado, actualizado: ahora, cerradoAt: ahora, cerradoPor: S.uid };
  try {
    if (estado === "devuelto") {
      const I = window.Inventario;
      const antes = Math.max(0, Math.round(+(((S.inventario || {})[x.codigo] || {}).cantidad) || 0));
      const stock = I.aplicar(antes, "entrada", x.cantidad);
      if (!stock.ok) return toast(stock.motivo);
      const bt = S.db.batch();
      bt.set(S.db.collection("inventarioMov").doc(), { fecha: typeof today === "function" ? today() : x.fecha, codigo: x.codigo, nombre: x.nombre || x.codigo, cantidad: stock.cantidad, tipo: "entrada", razon: ("Devolución de " + (x.quien || "")).slice(0, 300), cliente: String(x.quien || "").slice(0, 120), pedido: String(id).slice(0, 40), anterior: stock.anterior, queda: stock.queda, by: S.uid, byName: String(nombreDe(S.uid)).slice(0, 80), at: ahora });
      bt.set(S.db.doc("inventario/" + x.codigo), fichaProducto(x.codigo, { nombre: x.nombre, cantidad: stock.queda }), { merge: true });
      bt.update(S.db.doc("inventarioPrestamo/" + id), cierre);
      await bt.commit();
      toast("Devuelto. Quedan " + stock.queda + ".");
    } else {
      await S.db.doc("inventarioPrestamo/" + id).update(cierre);
      toast("Cerrado. Las piezas no volvieron al inventario.");
    }
    render();
  } catch (e) { console.log(e); toast("No se pudo cerrar el préstamo."); }
}
async function registrarSalida(){
  const I = window.Inventario;
  const cod = S.f.invSalCod || "";
  const p = (S.inventario || {})[cod];
  const cant = Math.round(+S.f.invSalN || 0);
  const nota = String(S.f.invSalNota || "").trim().slice(0, 120);
  if (!p) return toast("Elige el producto de la lista.");
  const r = I.aplicar(p.cantidad, "salida", cant);
  if (!r.ok) return toast(r.motivo + " No se anota.");
  try {
    await loteMovimientos([{ fecha: typeof today === "function" ? today() : "", codigo: cod, nombre: p.nombre || cod, tipo: "salida", cantidad: cant, razon: nota || "Salida de producto", cliente: nota }]);
    S.f.invSalN = "";
    S.f.invSalNota = "";
    toast("Salieron " + r.cantidad + ". Quedan " + r.queda + ".");
    render();
  } catch (e) { console.log(e); toast("No se pudo anotar la salida."); }
}
function openProducto(id){
  const x = id ? (S.inventario || {})[id] : null;
  openModal(`<h3>${x ? "Editar producto" : "Nuevo producto"}</h3>
    <label class="f">Código o modelo<input class="i" id="ip-cod" value="${esc(x ? (x.codigo||id) : "")}" ${x?"readonly":""} maxlength="40"></label>
    <label class="f">Nombre<input class="i" id="ip-nom" value="${esc(x ? x.nombre : "")}" maxlength="120"></label>
    <label class="f">Cantidad que hay<input class="i" id="ip-can" type="number" min="0" step="1" value="${x ? x.cantidad : 0}"></label>
    <label class="f">Lugar o nota<input class="i" id="ip-ubi" value="${esc(x ? (x.ubicacion||"") : "")}" maxlength="200"></label>
    <p class="note">Si cambias la cantidad, se anota un ajuste.</p>
    <div class="row"><button class="btn" id="ip-ok">Guardar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.getElementById("ip-ok").onclick = async () => {
      const I = window.Inventario;
      const cod = I.codigoDe(document.getElementById("ip-cod").value);
      const nombre = document.getElementById("ip-nom").value.trim().slice(0, 120);
      const cantidad = Math.round(+document.getElementById("ip-can").value || 0);
      const ubicacion = document.getElementById("ip-ubi").value.trim().slice(0, 200);
      if (!cod || !nombre || cantidad < 0) return toast("Escribe código, nombre y cantidad.");
      const antes = x ? (+x.cantidad || 0) : 0;
      try {
        if (!x || antes !== cantidad) await loteMovimientos([{ codigo: cod, nombre: nombre, tipo: "ajuste", cantidad: cantidad, razon: x ? "Conteo" : "Alta de producto", cliente: "", ubicacion: ubicacion }]);
        else { await S.db.doc("inventario/"+cod).set(fichaProducto(cod, { nombre: nombre, cantidad: cantidad, ubicacion: ubicacion }), { merge: true }); S.inventario[cod] = fichaProducto(cod, { nombre: nombre, cantidad: cantidad, ubicacion: ubicacion }); }
        toast("Guardado"); closeModal(); render();
      } catch (e) { console.log(e); toast("No se pudo guardar."); }
    };
  });
}
function openMovimiento(){
  const prods = Object.values(S.inventario || {}).sort((a,b) => String(a.nombre).localeCompare(String(b.nombre), "es"));
  openModal(`<h3>Movimiento</h3>
    <label class="f">Fecha<input class="i" id="im-fec" type="date" value="${typeof today==="function"?today():""}"></label>
    <label class="f">Código o modelo<input class="i" id="im-cod" list="im-list" maxlength="40"></label><datalist id="im-list">${prods.map(p => `<option value="${esc(p.codigo)}">${esc(p.nombre)}</option>`).join("")}</datalist>
    <label class="f">Nombre<input class="i" id="im-nom" maxlength="120"></label>
    <label class="f">Tipo<select class="i" id="im-tipo"><option value="entrada">Entrada</option><option value="salida">Salida</option><option value="ajuste">Ajuste (dejar el conteo en…)</option></select></label>
    <label class="f">Cantidad<input class="i" id="im-can" type="number" min="0" step="1" value="1"></label>
    <label class="f">Razón<input class="i" id="im-raz" maxlength="300" placeholder="Llegó de Hy Cite, se entregó, conteo…"></label>
    <label class="f">Cliente o pedido, si hay<input class="i" id="im-cli" maxlength="120"></label>
    <div class="row"><button class="btn" id="im-ok">Anotar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    const codIn = document.getElementById("im-cod");
    codIn.onchange = () => { const p = (S.inventario||{})[window.Inventario.codigoDe(codIn.value)]; if (p && !document.getElementById("im-nom").value) document.getElementById("im-nom").value = p.nombre || ""; };
    document.getElementById("im-ok").onclick = async () => {
      const I = window.Inventario;
      const cod = I.codigoDe(codIn.value);
      const nombre = document.getElementById("im-nom").value.trim();
      const tipo = document.getElementById("im-tipo").value;
      const cantidad = Math.round(+document.getElementById("im-can").value || 0);
      if (!cod) return toast("Escribe el código.");
      const antes = ((S.inventario||{})[cod]||{}).cantidad || 0;
      const r = I.aplicar(antes, tipo, cantidad);
      if (!r.ok) return toast(r.motivo);
      try {
        await loteMovimientos([{ fecha: document.getElementById("im-fec").value, codigo: cod, nombre: nombre || ((S.inventario||{})[cod]||{}).nombre || cod, tipo: tipo, cantidad: cantidad, razon: document.getElementById("im-raz").value.trim(), cliente: document.getElementById("im-cli").value.trim() }]);
        toast("Anotado. Quedan " + r.queda); closeModal(); render();
      } catch (e) { console.log(e); toast("No se pudo anotar."); }
    };
  });
}
async function recibirEnLote(ref, pedido){
  const I = window.Inventario;
  const cache = {};
  const antesDe = cod => { if (cache[cod] != null) return cache[cod]; const n = Math.max(0, Math.round(+(((S.inventario||{})[cod]||{}).cantidad) || 0)); cache[cod] = n; return n; };
  const bt = S.db.batch();
  pedido.items.forEach(it => {
    const antes = antesDe(it.codigo);
    const r = I.aplicar(antes, "entrada", it.cantidad);
    if (!r.ok) throw new Error(r.motivo);
    cache[it.codigo] = r.queda;
    const prev = (S.inventario || {})[it.codigo] || {};
    bt.set(S.db.collection("inventarioMov").doc(), { fecha: typeof today === "function" ? today() : "", codigo: it.codigo, nombre: it.nombre || prev.nombre || it.codigo, cantidad: r.cantidad, tipo: "entrada", razon: "Pedido recibido", cliente: "", pedido: ref.id, anterior: r.anterior, queda: r.queda, by: S.uid, byName: String(nombreDe(S.uid)).slice(0, 80), at: Date.now() });
    bt.set(S.db.doc("inventario/" + it.codigo), fichaProducto(it.codigo, { nombre: it.nombre || prev.nombre, cantidad: r.queda }), { merge: true });
  });
  bt.set(ref, pedido);
  await bt.commit();
}
function openPedido(id){
  const x = id ? (S.invPed || {})[id] : null;
  const items = (x && x.items) || [];
  const cerrado = x && x.estado === "recibido";
  const linea = it => `${esc(it.codigo)} · ${esc(it.nombre)} · ${it.cantidad}`;
  openModal(`<h3>${x ? "Pedido a Hy Cite" : "Nuevo pedido a Hy Cite"}</h3>
    ${x?`<p class="note" style="margin:0">Estado: ${esc(x.estado)}</p>`:""}
    <div class="note" id="iq-lista">${items.length ? items.map(linea).join("<br>") : "Sin piezas todavía."}</div>
    ${cerrado?"":`<label class="f">Código<input class="i" id="iq-cod" maxlength="40"></label>
      <label class="f">Nombre<input class="i" id="iq-nom" maxlength="120"></label>
      <label class="f">Cantidad<input class="i" id="iq-can" type="number" min="1" step="1" value="1"></label>
      <button class="btn ghost small" id="iq-add" type="button">Agregar ítem</button>
      <label class="f">O pega varias filas (codigo, nombre, cantidad)<textarea class="i" id="iq-txt" style="min-height:80px"></textarea></label>
      <label class="f">Notas<input class="i" id="iq-not" maxlength="500" value="${esc(x ? (x.notas||"") : "")}"></label>`}
    <div class="row">${cerrado?"":`<button class="btn" id="iq-save">Guardar borrador</button><button class="btn dark" id="iq-env">Marcar enviado</button><button class="btn" id="iq-rec">Marcar recibido</button>`}<button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    if (cerrado) return;
    const bag = items.map(it => ({ codigo: it.codigo, nombre: it.nombre, cantidad: it.cantidad }));
    const pintar = () => { const el = document.getElementById("iq-lista"); if (el) el.innerHTML = bag.length ? bag.map(linea).join("<br>") : "Sin piezas todavía."; };
    document.getElementById("iq-add").onclick = () => {
      const I = window.Inventario;
      const codigo = I.codigoDe(document.getElementById("iq-cod").value);
      const nombre = document.getElementById("iq-nom").value.trim().slice(0, 120);
      const cantidad = Math.round(+document.getElementById("iq-can").value || 0);
      if (!codigo || !nombre || cantidad <= 0) return toast("Código, nombre y cantidad.");
      bag.push({ codigo: codigo, nombre: nombre, cantidad: cantidad });
      document.getElementById("iq-cod").value = ""; document.getElementById("iq-nom").value = "";
      pintar();
    };
    const guardar = async (estado) => {
      const I = window.Inventario;
      const pegado = I.filasPedido(document.getElementById("iq-txt").value);
      pegado.rows.forEach(row => bag.push(row));
      if (estado === "recibido" && !bag.length) return toast("El pedido no tiene piezas.");
      if (estado === "recibido" && x && x.estado === "recibido") return toast("Ese pedido ya se recibió.");
      const ahora = Date.now();
      const ref = id ? S.db.doc("inventarioPed/"+id) : S.db.collection("inventarioPed").doc();
      const o = { estado: estado, items: bag.slice(0, 40), notas: document.getElementById("iq-not").value.trim().slice(0, 500), creado: (x && x.creado) || ahora, actualizado: ahora, by: S.uid, recibidoAt: estado === "recibido" ? ahora : 0 };
      try {
        if (estado === "recibido") await recibirEnLote(ref, o);
        else await ref.set(o);
        toast(estado === "recibido" ? "Recibido: ya entró al inventario" : "Pedido guardado");
        closeModal(); render();
      } catch (e) { console.log(e); toast("No se pudo guardar el pedido."); }
    };
    document.getElementById("iq-save").onclick = () => guardar("borrador");
    document.getElementById("iq-env").onclick = () => guardar("enviado");
    document.getElementById("iq-rec").onclick = () => guardar("recibido");
  });
}
function abrirPegado(sec){
  const I = window.Inventario;
  const titulo = sec === "mov" ? "Pegar movimientos" : sec === "ped" ? "Pegar ítems de un pedido" : "Pegar existencias";
  const nota = sec === "mov"
    ? "Columnas: fecha, codigo, nombre, cantidad, tipo (entrada, salida o ajuste), razon, cliente. El stock se actualiza con cada fila."
    : sec === "ped"
    ? "Columnas: codigo, nombre, cantidad. Se abre un pedido en borrador."
    : "Columnas: codigo o modelo, nombre, cantidad, ubicacion. La cantidad es el conteo que hay ahora (un ajuste).";
  openModal(`<h3>${titulo}</h3><p class="note">${nota} Se usa el lector que respeta las comillas.</p><textarea class="i" id="iv-txt" style="min-height:160px"></textarea><div class="row"><button class="btn" id="iv-ok">Importar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.getElementById("iv-ok").onclick = async () => {
      const txt = document.getElementById("iv-txt").value;
      try {
        if (sec === "ped") {
          const got = I.filasPedido(txt);
          if (!got.rows.length) return toast(got.warnings[0] || "No hay filas.");
          const ahora = Date.now();
          await S.db.collection("inventarioPed").add({ estado: "borrador", items: got.rows.slice(0, 40), notas: "", creado: ahora, actualizado: ahora, by: S.uid, recibidoAt: 0 });
          closeModal(); toast("Pedido en borrador con " + Math.min(got.rows.length, 40) + " ítems."); render();
          return;
        }
        const got = sec === "mov" ? I.filasMovimiento(txt) : I.filasExistencia(txt);
        if (!got.rows.length) return toast(got.warnings[0] || "No hay filas.");
        const lista = got.kind === "existencias" ? got.rows.map(row => ({ codigo: row.codigo, nombre: row.nombre, tipo: "ajuste", cantidad: row.cantidad, razon: "Importación", cliente: "", ubicacion: row.ubicacion })) : got.rows;
        const res = await loteMovimientos(lista);
        closeModal(); toast("Listas " + res.n + " filas." + (res.warnings[0] ? " " + res.warnings[0] : "") + (got.warnings[0] ? " " + got.warnings[0] : "")); render();
      } catch (e) { console.log(e); toast("No se pudo importar."); }
    };
  });
}
