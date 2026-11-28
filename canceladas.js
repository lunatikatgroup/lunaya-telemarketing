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
  /* Se muestra cuando ya pasaron 2 meses desde la cancelación. */
  function visibleEn(fechaCancel, hoy) {
    const lim = addMonths(fechaCancel, 2);
    return !!lim && !!hoy && lim <= hoy;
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
      const orden = ordenId(pick(src, ["orden", "order", "order id"]));
      const cliente = texto(pick(src, ["cliente", "nombre", "name"])).slice(0, 120);
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(orden) || !cliente) {
        warnings.push("Fila " + (i + 1) + ": falta el cliente o la orden.");
        return;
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
        fecha_cancelacion: fecha(pick(src, ["fecha_cancelacion", "fechacancelacion", "fecha", "cancel date"])),
        razon: texto(pick(src, ["razon", "reason"])).slice(0, 300),
        emprendedor: texto(pick(src, ["emprendedor", "seller"])).slice(0, 80),
        mal_credito: false
      });
    });
    return { rows: [...by.values()], warnings: warnings };
  }
  return { filas: filas, visibleEn: visibleEn, ordenId: ordenId, addMonths: addMonths };
});

const VC_ST = {pendiente:"Pendiente", contactado:"Contactado", cita:"Cita", no_interesado:"No interesado"};
function veCanceladas(r){ return !!(S.isOwner || (typeof esBot==="function" && esBot()) || S.me?.role==="admin" || ((r|| (typeof role==="function" ? role() : ""))==="tele" && !S.me?.upline)); }
function nCancelPend(){
  const hoy = typeof today==="function" ? today() : "";
  const C = window.Canceladas;
  return Object.values(S.canceladas||{}).filter(x => !x.mal_credito && (x.estado_seguimiento||"pendiente")==="pendiente" && C && C.visibleEn(x.fecha_cancelacion, hoy)).length;
}
function viewCanceladas(){
  if (!veCanceladas()) return `<div class="card empty">Esta lista es de Dirección y de las telemarketers del programa.</div>`;
  const C = window.Canceladas;
  const hoy = today();
  const all = Object.entries(S.canceladas||{}).filter(([,x]) => !x.mal_credito);
  const listas = all.filter(([,x]) => C && C.visibleEn(x.fecha_cancelacion, hoy));
  const recientes = all.length - listas.length;
  const anio = S.f.vcAnio || "todos";
  const est = S.f.vcEst || "pendiente";
  const q = (S.f.vcQ||"").trim().toLowerCase();
  const anos = [...new Set(listas.map(([,x]) => String(x.fecha_cancelacion||"").slice(0,4)).filter(Boolean))].sort();
  let rows = listas.filter(([,x]) => {
    if (anio!=="todos" && String(x.fecha_cancelacion||"").slice(0,4)!==anio) return false;
    if (est!=="todos" && (x.estado_seguimiento||"pendiente")!==est) return false;
    if (!q) return true;
    return [x.cliente, x.orden, x.telefono, x.direccion, x.emprendedor, x.productos, x.razon].join(" ").toLowerCase().includes(q);
  });
  rows.sort((a,b) => String(a[1].fecha_cancelacion||"").localeCompare(String(b[1].fecha_cancelacion||"")) || String(a[1].cliente).localeCompare(String(b[1].cliente), "es"));
  const telFmt = t => t && String(t).length===10 ? `(${t.slice(0,3)}) ${t.slice(3,6)}-${t.slice(6)}` : (t||"sin teléfono");
  const importa = S.isOwner || esBot() || S.me?.role==="admin";
  const item = ([id,x]) => `<button class="item" data-vc="${esc(id)}" style="display:block"><div class="t">${esc(x.cliente)} <span class="tag ${(x.estado_seguimiento&&x.estado_seguimiento!=="pendiente")?"tg-good":"tg-warn"}">${esc(VC_ST[x.estado_seguimiento]||"Pendiente")}</span></div><div class="m">Orden ${esc(x.orden)} · ${esc(telFmt(x.telefono))} · cancelada ${esc(x.fecha_cancelacion||"sin fecha")}${x.total?" · "+money(x.total):""}${x.emprendedor?" · "+esc(x.emprendedor):""}</div><div class="m">${esc([x.productos, x.direccion, x.razon].filter(Boolean).join(" · "))}</div>${x.notas?`<div class="m">${esc(x.notas)}</div>`:""}</button>`;
  return `<div class="card"><div class="row" style="justify-content:space-between"><button class="btn ghost small" id="la-back">← Áreas</button>${importa?`<button class="btn small" id="vc-imp">Importar CSV o JSON</button>`:""}</div>
    <h2>Ventas canceladas <span class="note">${rows.length}</span></h2>
    <p class="note">Órdenes canceladas en RoyalOne. Se llaman para volver a sacar cita. Solo salen cuando ya pasaron 2 meses de la cancelación.${recientes?` Hay ${recientes} más reciente${recientes===1?"":"s"} guardada${recientes===1?"":"s"} que todavía no se muestra${recientes===1?"":"n"}.`:""}</p>
    <input class="i" id="vc-q" placeholder="Buscar cliente, orden o teléfono" value="${esc(q)}">
    <div class="chips" style="margin-top:8px"><button class="chip ${anio==="todos"?"on":""}" data-vcanio="todos">Todos los años</button>${anos.map(a => `<button class="chip ${anio===a?"on":""}" data-vcanio="${a}">${a}</button>`).join("")}</div>
    <div class="chips">${[["pendiente","Pendiente"],["contactado","Contactado"],["cita","Cita"],["no_interesado","No interesado"],["todos","Todos"]].map(([k,l]) => `<button class="chip ${est===k?"on":""}" data-vcest="${k}">${l}</button>`).join("")}</div></div>
    <div class="card">${rows.length?`<div class="list">${rows.map(item).join("")}</div>`:`<div class="empty">${listas.length?"Nadie en este filtro.":"No hay cancelaciones con 2 meses o más."}</div>`}</div>`;
}
function bindCanceladas(){
  const q = document.getElementById("vc-q"); if (q) q.oninput = () => { S.f.vcQ = q.value; render(); };
  document.querySelectorAll("[data-vcanio]").forEach(b => b.onclick = () => { S.f.vcAnio = b.dataset.vcanio; render(); });
  document.querySelectorAll("[data-vcest]").forEach(b => b.onclick = () => { S.f.vcEst = b.dataset.vcest; render(); });
  document.querySelectorAll("[data-vc]").forEach(b => b.onclick = () => openCancelada(b.dataset.vc));
  const imp = document.getElementById("vc-imp"); if (imp) imp.onclick = () => openModal(`<h3>Importar ventas canceladas</h3><p class="note">Columnas: orden, cliente, telefono, direccion, productos, total, fecha_cancelacion, razon, emprendedor. La misma orden se actualiza y no se borra el seguimiento. Las de mal crédito no se cargan: si la fila trae mal_credito = si, se omite.</p><textarea class="i" id="vc-txt" style="min-height:160px" placeholder="orden,cliente,telefono,direccion,productos,total,fecha_cancelacion,razon,emprendedor"></textarea><div class="row"><button class="btn" id="vc-ok">Importar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.getElementById("vc-ok").onclick = async () => {
      const C = window.Canceladas; if (!C) return;
      let got; try { got = C.filas(document.getElementById("vc-txt").value); } catch (e) { return toast("No pude leer la tabla."); }
      if (!got.rows.length) return toast(got.warnings[0] || "No hay filas.");
      let n = 0;
      for (let i = 0; i < got.rows.length; i += 400) {
        const b = S.db.batch();
        got.rows.slice(i, i+400).forEach(row => {
          const base = { orden: row.orden, cliente: row.cliente, telefono: row.telefono||"", direccion: row.direccion||"", productos: row.productos||"", total: row.total||0, fecha_cancelacion: row.fecha_cancelacion||"", razon: row.razon||"", emprendedor: row.emprendedor||"", mal_credito: false, actualizado: Date.now(), by: S.uid };
          const prev = (S.canceladas||{})[row.orden];
          if (prev) b.set(S.db.doc("ventascanceladas/"+row.orden), base, {merge:true});
          else b.set(S.db.doc("ventascanceladas/"+row.orden), Object.assign({ estado_seguimiento: "pendiente", notas: "" }, base));
          n++;
        });
        await b.commit();
      }
      closeModal(); toast("Listas " + n + " órdenes." + (got.warnings.length ? " " + got.warnings[0] : ""));
    };
  });
}
function openCancelada(id){
  const x = (S.canceladas||{})[id]; if (!x) return;
  const tel = x.telefono || "";
  openModal(`<h3>${esc(x.cliente)}</h3>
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
      try { await S.db.doc("ventascanceladas/"+id).update(o); Object.assign(S.canceladas[id], o); toast("Guardado"); closeModal(); render(); }
      catch (e) { console.log(e); toast("No se pudo guardar."); }
    };
  });
}
