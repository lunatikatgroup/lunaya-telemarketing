/* Depósitos que los clientes le deben a Katerine.
   El parser no habla con Firebase. */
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
    const src = String(raw || "").trim();
    if (!src) return [];
    if (src[0] === "[" || src[0] === "{") {
      const data = JSON.parse(src);
      return Array.isArray(data) ? data : [data];
    }
    const lines = src.split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (lines.length < 2) return [];
    const sep = lines[0].split("\t").length > lines[0].split(",").length ? "\t" : ",";
    const heads = lines[0].split(sep).map(function (h) { return h.trim(); });
    return lines.slice(1).map(function (line) {
      const cols = line.split(sep);
      const o = {};
      heads.forEach(function (h, i) { o[h] = (cols[i] || "").trim(); });
      return o;
    });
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
  return { filas: filas, parseTabla: parseTabla, fecha: fecha, monto: monto };
});

function veDepositos(){ return !!(S.isOwner || (typeof esBot === "function" && esBot()) || S.me?.role === "admin"); }
function nDepPend(){ return Object.values(S.depositos || {}).filter(x => (x.estado || "pendiente") === "pendiente").length; }
function viewDepositos(){
  if (!veDepositos()) return `<div class="card empty">Esta lista es solo de Dirección.</div>`;
  const all = Object.entries(S.depositos || {});
  const pend = all.filter(([,x]) => (x.estado || "pendiente") === "pendiente");
  const total = pend.reduce((s, [,x]) => s + (+x.monto || 0), 0);
  const est = S.f.depEst || "pendiente";
  const ord = S.f.depOrd || "monto";
  const emp = S.f.depEmp || "";
  const q = (S.f.depQ || "").trim().toLowerCase();
  const emps = [...new Set(all.map(([,x]) => x.emprendedor).filter(Boolean))].sort((a,b) => a.localeCompare(b, "es"));
  let rows = all.filter(([,x]) => {
    if (est !== "todos" && (x.estado || "pendiente") !== est) return false;
    if (emp && x.emprendedor !== emp) return false;
    if (!q) return true;
    return [x.cliente, x.cuenta, x.telefono, x.emprendedor, x.notas].join(" ").toLowerCase().includes(q);
  });
  rows.sort((a, b) => {
    if (ord === "fecha") return String(a[1].fecha || "9999").localeCompare(String(b[1].fecha || "9999")) || String(a[1].cliente).localeCompare(String(b[1].cliente), "es");
    return (+b[1].monto || 0) - (+a[1].monto || 0) || String(a[1].cliente).localeCompare(String(b[1].cliente), "es");
  });
  const telFmt = t => t && String(t).length === 10 ? `(${t.slice(0,3)}) ${t.slice(3,6)}-${t.slice(6)}` : (t || "sin teléfono");
  const item = ([id, x]) => `<div class="item" style="cursor:default"><div style="min-width:0;flex:1"><div class="t">${esc(x.cliente)} <span class="tag ${(x.estado||"pendiente")==="pagado"?"tg-good":"tg-warn"}">${(x.estado||"pendiente")==="pagado"?"Pagado":"Pendiente"}</span></div><div class="m">${money(x.monto)} · cuenta ${esc(x.cuenta)} · ${esc(telFmt(x.telefono))}${x.fecha?" · "+esc(x.fecha):""}${x.emprendedor?" · "+esc(x.emprendedor):""}</div>${x.notas?`<div class="m">${esc(x.notas)}</div>`:""}</div><div class="row" style="flex-wrap:nowrap;flex:none">${(x.estado||"pendiente")!=="pagado"?`<button class="btn small" data-deppago="${esc(id)}">Pagado</button>`:""}<button class="btn small ghost" data-depedit="${esc(id)}">Editar</button></div></div>`;
  return `<div class="card"><h2>Depósitos pendientes</h2><p class="note" style="margin-top:-6px">Lo que los clientes le deben a Katerine. Tomás lo carga con la cuenta de bots. Al volver a importar la misma cuenta se actualiza y no se borra si ya estaba pagado.</p>
    <div class="tiles"><div class="tile acc"><b>${money(total)}</b><span>Total adeudado</span></div><div class="tile"><b>${pend.length}</b><span>Clientes con depósito pendiente</span></div></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="dep-add">＋ Agregar</button><button class="btn ghost" id="dep-imp">Importar CSV o JSON</button></div></div>
    <div class="card"><div class="row"><input class="i" id="dep-q" placeholder="Buscar cliente, cuenta o teléfono" value="${esc(q)}" style="flex:1"><select class="i" id="dep-emp"><option value="">Todos los emprendedores</option>${emps.map(n => `<option value="${esc(n)}" ${emp===n?"selected":""}>${esc(n)}</option>`).join("")}</select></div>
    <div class="chips" style="margin-top:8px">${[["pendiente","Pendientes"],["pagado","Pagados"],["todos","Todos"]].map(([k,l]) => `<button class="chip ${est===k?"on":""}" data-depest="${k}">${l}</button>`).join("")}${[["monto","Por monto"],["fecha","Por fecha"]].map(([k,l]) => `<button class="chip ${ord===k?"on":""}" data-depord="${k}">${l}</button>`).join("")}</div></div>
    <div class="card"><h2>Lista <span class="note">${rows.length}</span></h2>${rows.length?`<div class="list">${rows.map(item).join("")}</div>`:`<div class="empty">${all.length?"Nadie en este filtro.":"Todavía no hay depósitos. Agrégalos a mano o importa la lista."}</div>`}</div>`;
}
function bindDepositos(){
  const q = document.getElementById("dep-q"); if (q) q.oninput = () => { S.f.depQ = q.value; render(); };
  const emp = document.getElementById("dep-emp"); if (emp) emp.onchange = () => { S.f.depEmp = emp.value; render(); };
  document.querySelectorAll("[data-depest]").forEach(b => b.onclick = () => { S.f.depEst = b.dataset.depest; render(); });
  document.querySelectorAll("[data-depord]").forEach(b => b.onclick = () => { S.f.depOrd = b.dataset.depord; render(); });
  document.querySelectorAll("[data-deppago]").forEach(b => b.onclick = () => marcarDeposito(b.dataset.deppago, "pagado"));
  document.querySelectorAll("[data-depedit]").forEach(b => b.onclick = () => openDeposito(b.dataset.depedit));
  const add = document.getElementById("dep-add"); if (add) add.onclick = () => openDeposito("");
  const imp = document.getElementById("dep-imp"); if (imp) imp.onclick = () => openModal(`<h3>Importar depósitos</h3><p class="note">Columnas: cliente, cuenta, telefono, monto, fecha, emprendedor, notas. La fecha es la de la venta o del compromiso (AAAA-MM-DD o M/D/AAAA). Si la cuenta ya existe, se actualizan los datos y se conserva si ya estaba pagado.</p><textarea class="i" id="dep-txt" style="min-height:160px" placeholder="cliente,cuenta,telefono,monto,fecha,emprendedor,notas"></textarea><div class="row"><button class="btn" id="dep-ok">Importar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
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
  return { cliente: String(x.cliente || "").trim().slice(0, 120), cuenta: String(x.cuenta || "").replace(/\D/g, ""), telefono: String(x.telefono || "").replace(/\D/g, "").slice(0, 20), monto: Math.round((+x.monto || 0) * 100) / 100, fecha: String(x.fecha || "").slice(0, 12), emprendedor: String(x.emprendedor || "").trim().slice(0, 80), estado: x.estado === "pagado" ? "pagado" : "pendiente", notas: String(x.notas || "").trim().slice(0, 1000), actualizado: Date.now(), by: S.uid };
}
async function guardarDeposito(id, x){
  const o = fichaDeposito(x);
  if (!/^[0-9]{4,12}$/.test(o.cuenta) || !o.cliente) { toast("Hace falta el cliente y una cuenta de 4 a 12 dígitos."); return; }
  try {
    await S.db.doc("depositospendientes/" + o.cuenta).set(o, { merge: true });
    if (id && id !== o.cuenta) await S.db.doc("depositospendientes/" + id).delete().catch(() => {});
    S.depositos = S.depositos || {}; S.depositos[o.cuenta] = o;
    toast("Guardado"); closeModal(); render();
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
function openDeposito(id){
  const x = id ? (S.depositos || {})[id] : null;
  if (id && !x) return;
  const v = x || { cliente: "", cuenta: "", telefono: "", monto: "", fecha: "", emprendedor: "", estado: "pendiente", notas: "" };
  const puedeBorrar = !esBot() && (S.isOwner || S.me?.role === "admin");
  openModal(`<h3>${x ? "Editar depósito" : "Nuevo depósito"}</h3>
    <label class="f">Cliente<input class="i" id="dp-cli" value="${esc(v.cliente)}" maxlength="120"></label>
    <label class="f">Cuenta<input class="i" id="dp-cta" value="${esc(v.cuenta || id || "")}" inputmode="numeric"></label>
    <label class="f">Teléfono<input class="i" id="dp-tel" value="${esc(v.telefono || "")}"></label>
    <label class="f">Monto<input class="i" id="dp-mon" type="number" min="0" step="0.01" value="${v.monto === "" ? "" : v.monto}"></label>
    <label class="f">Fecha de venta o compromiso<input class="i" id="dp-fec" type="date" value="${esc(v.fecha || "")}"></label>
    <label class="f">Emprendedor<input class="i" id="dp-emp" value="${esc(v.emprendedor || "")}" maxlength="80"></label>
    <label class="f">Estado<select class="i" id="dp-est"><option value="pendiente" ${(v.estado||"pendiente")==="pendiente"?"selected":""}>Pendiente</option><option value="pagado" ${v.estado==="pagado"?"selected":""}>Pagado</option></select></label>
    <label class="f">Notas<textarea class="i" id="dp-not">${esc(v.notas || "")}</textarea></label>
    <div class="row"><button class="btn" id="dp-save">Guardar</button>${x && (v.estado||"pendiente")!=="pagado"?`<button class="btn dark" id="dp-pay">Marcar pagado</button>`:""}${puedeBorrar && x?`<button class="btn ghost" id="dp-del">Borrar</button>`:""}<button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    const leer = () => ({ cliente: document.getElementById("dp-cli").value, cuenta: document.getElementById("dp-cta").value, telefono: document.getElementById("dp-tel").value, monto: document.getElementById("dp-mon").value, fecha: document.getElementById("dp-fec").value, emprendedor: document.getElementById("dp-emp").value, estado: document.getElementById("dp-est").value, notas: document.getElementById("dp-not").value });
    document.getElementById("dp-save").onclick = () => guardarDeposito(id, leer());
    const pay = document.getElementById("dp-pay"); if (pay) pay.onclick = () => guardarDeposito(id, Object.assign(leer(), { estado: "pagado" }));
    const del = document.getElementById("dp-del"); if (del) del.onclick = async () => {
      try { await S.db.doc("depositospendientes/" + id).delete(); delete S.depositos[id]; toast("Borrado"); closeModal(); render(); }
      catch (e) { console.log(e); toast("No se pudo borrar."); }
    };
  });
}
