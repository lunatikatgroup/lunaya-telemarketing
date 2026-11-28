/* Seguimiento de un cliente transferido a un emprendedor. */
function transPendiente(t){
  return !!(t && t.emprendedorId && (!t.visita || !t.servicio || t.autopago !== true));
}
if (typeof module === "object" && module.exports) module.exports = { transPendiente };

function viewTransferidos(){
  const rows = Object.entries(S.ctrans || {}).sort((a,b) => String(a[1].cliente||"").localeCompare(String(b[1].cliente||""), "es"));
  const pend = rows.filter(([,t]) => transPendiente(t)).length;
  const telFmt = t => t && String(t).replace(/\D/g,"").length === 10 ? `(${String(t).replace(/\D/g,"").slice(0,3)}) ${String(t).replace(/\D/g,"").slice(3,6)}-${String(t).replace(/\D/g,"").slice(6)}` : (t || "sin teléfono");
  const item = ([id,t]) => `<div class="item" style="cursor:default"><div style="flex:1;min-width:0"><div class="t">${esc(t.cliente||"Cliente")} ${transPendiente(t)?`<span class="tag tg-warn">Pendiente</span>`:`<span class="tag tg-good">Al día</span>`}</div><div class="m">${esc(t.producto||"Sin producto")}${t.entrega?" · entrega "+esc(t.entrega):""} · ${esc(telFmt(t.tel))}</div><div class="m">Visita ${t.visita?esc(t.visita):"falta"} · Servicio ${t.servicio?esc(t.servicio):"falta"} · Autopago ${t.autopago?"sí":"no"}${t.notas?" · "+esc(t.notas):""}</div></div><button class="btn small" data-tseg="${esc(id)}">Seguimiento</button></div>`;
  return `<div class="card"><h2>Clientes que te transfirió Katerine <span class="note">${rows.length}</span></h2>
    <p class="note" style="margin-top:-6px">Son clientes de su venta personal. El volumen quedó a tu nombre. Anota la visita, el servicio de postventa y si ya quedó el pago automático.</p>
    <div class="tiles"><div class="tile"><b>${rows.length}</b><span>Clientes tuyos</span></div><div class="tile ${pend?"acc":""}"><b>${pend}</b><span>Con seguimiento pendiente</span></div></div></div>
    <div class="card">${rows.length?`<div class="list">${rows.map(item).join("")}</div>`:`<div class="empty">Todavía no te han transferido clientes.</div>`}</div>`;
}
function bindTransferidos(){
  document.querySelectorAll("[data-tseg]").forEach(b => b.onclick = () => openSegTransfer(b.dataset.tseg));
}
function openSegTransfer(id){
  const t = (S.ctrans||{})[id]; if (!t) return;
  openModal(`<h3>${esc(t.cliente||"Cliente")}</h3>
    <p class="note" style="margin:0">${esc(t.producto||"Sin producto")}${t.tel?" · "+esc(t.tel):""}</p>
    <label class="f">Visité al cliente<input class="i" type="date" id="ts-v" value="${esc(t.visita||"")}"></label>
    <label class="f">Hice el servicio de postventa<input class="i" type="date" id="ts-s" value="${esc(t.servicio||"")}"></label>
    <label class="f">¿Se programó el pago automático?<select class="i" id="ts-a"><option value="no" ${t.autopago?"":"selected"}>No</option><option value="si" ${t.autopago?"selected":""}>Sí</option></select></label>
    <label class="f">Notas<textarea class="i" id="ts-n">${esc(t.notas||"")}</textarea></label>
    <div class="row"><button class="btn" id="ts-ok">Guardar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.getElementById("ts-ok").onclick = async () => {
      const o = { visita: (document.getElementById("ts-v").value||"").slice(0,12), servicio: (document.getElementById("ts-s").value||"").slice(0,12), autopago: document.getElementById("ts-a").value==="si", notas: document.getElementById("ts-n").value.trim().slice(0,1000), actualizado: Date.now() };
      try { await S.db.doc("ctransfer/"+id).update(o); Object.assign(S.ctrans[id], o); toast("Guardado"); closeModal(); render(); }
      catch(e){ console.log(e); toast("No se pudo guardar."); }
    };
  });
}
