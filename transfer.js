/* Seguimiento de un cliente transferido a un emprendedor. */
function transPendiente(t){
  return !!(t && t.emprendedorId && (!t.visita || !t.servicio || t.autopago !== true));
}
function postventaHecha(t){ return !!(t && String(t.servicio||"").trim()); }
function postventaEstilo(t){
  if (!t || !t.emprendedorId) return "";
  return postventaHecha(t) ? "background:#dcfce7;border-left:6px solid #15803d" : "background:#fee2e2;border-left:6px solid #b91c1c";
}
function postventaEtiqueta(t){
  if (!t || !t.emprendedorId) return "";
  return postventaHecha(t) ? `<span class="tag tg-good">Postventa hecha</span>` : `<span class="tag tg-bad">Sin postventa</span>`;
}
if (typeof module === "object" && module.exports) module.exports = { transPendiente: transPendiente, postventaHecha: postventaHecha };

function viewTransferidos(){
  const fp = S.f.tpost || "";
  let rows = Object.entries(S.ctrans || {});
  if (fp==="con") rows = rows.filter(([,t]) => postventaHecha(t));
  else if (fp==="sin") rows = rows.filter(([,t]) => !postventaHecha(t));
  rows.sort((a,b) => String(a[1].cliente||"").localeCompare(String(b[1].cliente||""), "es"));
  const todos = Object.values(S.ctrans||{});
  const sin = todos.filter(t => !postventaHecha(t)).length;
  const telFmt = t => t && String(t).replace(/\D/g,"").length === 10 ? `(${String(t).replace(/\D/g,"").slice(0,3)}) ${String(t).replace(/\D/g,"").slice(3,6)}-${String(t).replace(/\D/g,"").slice(6)}` : (t || "sin teléfono");
  const item = ([id,t]) => { const hecha = postventaHecha(t);
    return `<div class="item" style="cursor:default;${postventaEstilo(t)}"><div style="flex:1;min-width:0"><div class="t">${esc(t.cliente||"Cliente")} ${postventaEtiqueta(t)}</div><div class="m">${esc(t.producto||"Sin producto")}${t.entrega?" · entrega "+esc(t.entrega):""} · ${esc(telFmt(t.tel))}</div><div class="m">Visita ${t.visita?esc(t.visita):"falta"} · Servicio ${hecha?esc(t.servicio):"falta"} · Autopago ${t.autopago?"sí":"no"}${t.notas?" · "+esc(t.notas):""}</div></div><button class="btn small" data-tseg="${esc(id)}">Seguimiento</button></div>`; };
  return `<div class="card"><h2>Clientes que te transfirió Katerine <span class="note">${rows.length}</span></h2>
    <p class="note" style="margin-top:-6px">Son clientes de su venta personal. El volumen quedó a tu nombre. En rojo falta el servicio de postventa; en verde ya quedó hecho.</p>
    <div class="tiles"><div class="tile"><b>${todos.length}</b><span>Clientes tuyos</span></div><div class="tile" style="background:#fee2e2"><b style="color:#b91c1c">${sin}</b><span>Sin postventa</span></div></div>
    <div class="chips" style="margin-top:8px"><button class="chip ${fp===""?"on":""}" data-tpost="">Todos</button><button class="chip ${fp==="con"?"on":""}" data-tpost="con">Con postventa</button><button class="chip ${fp==="sin"?"on":""}" data-tpost="sin">Sin postventa</button></div></div>
    <div class="card">${rows.length?`<div class="list">${rows.map(item).join("")}</div>`:`<div class="empty">${todos.length?"Nadie en este filtro.":"Todavía no te han transferido clientes."}</div>`}</div>`;
}
function bindTransferidos(){
  document.querySelectorAll("[data-tpost]").forEach(b => b.onclick = () => { S.f.tpost = b.dataset.tpost; render(); });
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
