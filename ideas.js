/* 💡 Ideas: las telemarketers (y cualquiera del equipo) reportan un problema o sugieren una mejora de Lunaya.
   Katerine las ve, aprueba o no; al aprobar copia el texto listo para pegárselo a Claude, y luego la marca «Lista».
   Firestore: sugerencias/{id} = {by, txt, at, estado: nueva|aprobada|rechazada|lista, nota?, revAt?} */
function cargarIdeas(){ if (S.ideasSub || !S.db || !S.uid) return; S.ideasSub = true; S.ideas = S.ideas || {};
  const q = S.isOwner ? S.db.collection("sugerencias") : S.db.collection("sugerencias").where("by", "==", S.uid);
  S.unsub.push(q.onSnapshot(s => { const antes = S.ideasCargadas; S.ideas = {}; s.docs.forEach(d => S.ideas[d.id] = d.data()); S.ideasCargadas = true;
    if (S.isOwner && antes) s.docChanges().forEach(c => { const x = c.doc.data(); if (c.type === "added" && x.estado === "nueva" && x.by !== S.uid && typeof avisar === "function" && !yaAvisado("idea|"+c.doc.id))
      avisar("💡 " + (memberName(x.by) || "Alguien") + " mandó una sugerencia", String(x.txt||"").slice(0, 120), () => { S.view = "ideas"; render(); }); });
    render(); }, e => { console.log(e); S.ideasErr = String(e && e.code || e); render(); })); }
function ideasNuevas(){ return S.isOwner ? Object.values(S.ideas||{}).filter(x => x.estado === "nueva").length : 0; }
const IDEA_EST = {nueva:["⏳ Nueva","tg-warn"], aprobada:["✅ Aprobada","tg-good"], rechazada:["❌ No por ahora","tg-bad"], lista:["🎉 Lista","tg-good"]};
function ideaTexto(id){ const x = (S.ideas||{})[id] || {}; const f = new Date(x.at||Date.now()).toLocaleDateString("es-US",{day:"numeric",month:"short"});
  return `Sugerencia para Lunaya de ${memberName(x.by) || "alguien del equipo"} (${f}), aprobada por Katerine:\n\n"${String(x.txt||"").trim()}"\n${x.nota ? "\nNota de Katerine: " + x.nota + "\n" : ""}\nHazla, por favor.`; }
function viewIdeas(){ cargarIdeas(); const L = Object.entries(S.ideas||{}).sort((a,b) => (b[1].at||0) - (a[1].at||0));
  const tag = x => { const e = IDEA_EST[x.estado] || IDEA_EST.nueva; return `<span class="tag ${e[1]}">${e[0]}</span>`; };
  const fch = t => new Date(t||0).toLocaleString("es-US",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
  const form = `<div class="card"><h2>💡 Reportar o sugerir</h2><p class="note" style="margin-top:-6px">¿Algo no funciona o se podría hacer mejor en Lunaya? Escríbelo aquí con detalle: qué pantalla, qué pasó y qué te gustaría. Katerine lo revisa y, si lo aprueba, se hace.</p>
    <textarea class="i" id="idea-txt" rows="4" maxlength="2000" placeholder="Ej.: En Citas, cuando reprogramo una cita no me deja cambiar la hora…" style="width:100%;box-sizing:border-box"></textarea>
    <div class="row" style="margin-top:8px"><button class="btn" id="idea-send">Enviar</button></div></div>`;
  if (!S.isOwner){
    return form + `<div class="card"><h2>Mis sugerencias</h2>${L.length ? `<div class="list">${L.map(([id,x]) => `<div class="item" style="cursor:default;display:block"><div class="row" style="justify-content:space-between;gap:8px"><span class="note">${fch(x.at)}</span>${tag(x)}</div><div style="margin-top:4px;white-space:pre-wrap">${esc(x.txt||"")}</div>${x.nota?`<div class="note" style="margin-top:4px">Katerine: ${esc(x.nota)}</div>`:""}</div>`).join("")}</div>` : `<div class="empty">Todavía no has mandado sugerencias.</div>`}</div>`; }
  const grupo = (est, titulo, botones) => { const g = L.filter(([,x]) => (x.estado||"nueva") === est); if (!g.length) return "";
    return `<div class="card"><h2>${titulo} <span class="note">${g.length}</span></h2><div class="list">${g.map(([id,x]) => `<div class="item" style="cursor:default;display:block">
      <div class="row" style="justify-content:space-between;gap:8px"><b>${esc(memberName(x.by)||"—")}</b><span class="note">${fch(x.at)}</span></div>
      <div style="margin-top:4px;white-space:pre-wrap">${esc(x.txt||"")}</div>${x.nota?`<div class="note" style="margin-top:4px">Tu nota: ${esc(x.nota)}</div>`:""}
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px">${botones(id)}</div></div>`).join("")}</div></div>`; };
  return `<div class="card"><h2>💡 Sugerencias del equipo</h2><p class="note" style="margin-top:-6px">Lo que el equipo reporta o sugiere de Lunaya. Si la apruebas, toca «📋 Copiar para Claude» y pégala en el chat con Claude para que la haga. Cuando esté hecha, márcala «Lista» y le avisa a quien la mandó.</p>${S.ideasErr ? `<p class="note" style="color:#b45309">⚠️ No se pudieron leer las sugerencias (${esc(S.ideasErr)}). Faltan pegar las reglas nuevas de Firebase.</p>` : ""}</div>`
    + grupo("nueva", "⏳ Por revisar", id => `<button class="btn small" data-idea-ok="${id}">✅ Aprobar y copiar</button><button class="btn small ghost" data-idea-no="${id}">❌ No por ahora</button>`)
    + grupo("aprobada", "✅ Aprobadas, por hacer", id => `<button class="btn small" data-idea-copy="${id}">📋 Copiar para Claude</button><button class="btn small ghost" data-idea-lista="${id}">🎉 Marcar lista</button>`)
    + grupo("lista", "🎉 Listas", id => ``)
    + grupo("rechazada", "❌ No por ahora", id => `<button class="btn small ghost" data-idea-ok="${id}">Aprobarla</button>`)
    + (L.length ? "" : `<div class="card empty">Todavía nadie ha mandado sugerencias.</div>`)
    + form; }
async function ideaCopiar(id){ const t = ideaTexto(id); try { await navigator.clipboard.writeText(t); toast("Copiado: pégalo en el chat con Claude"); } catch { openModal(`<h3>📋 Para Claude</h3><p class="note">Copia este texto y pégalo en el chat con Claude.</p><textarea class="i" rows="8" style="width:100%;box-sizing:border-box" readonly>${esc(t)}</textarea><div class="row"><button class="btn ghost" data-close>Cerrar</button></div>`); } }
async function ideaEstado(id, estado, nota){ const v = {estado, revAt: Date.now()}; if (nota !== undefined) v.nota = nota;
  try { await S.db.doc("sugerencias/"+id).update(v); } catch(e){ writeErr(e); throw e; } }
function bindIdeas(){ const b = document.getElementById("idea-send"); if (b) b.onclick = async () => { const t = (document.getElementById("idea-txt").value||"").trim();
    if (t.length < 5) return toast("Escribe un poco más de detalle"); b.disabled = true;
    try { await S.db.collection("sugerencias").add({by:S.uid, txt:t.slice(0,2000), at:Date.now(), estado:"nueva"}); document.getElementById("idea-txt").value = ""; toast(S.isOwner ? "Guardada" : "¡Gracias! Le llegó a Katerine"); }
    catch(e){ writeErr(e); } b.disabled = false; };
  document.querySelectorAll("[data-idea-ok]").forEach(x => x.onclick = async () => { const id = x.dataset.ideaOk; try { await ideaEstado(id, "aprobada"); await ideaCopiar(id); } catch {} });
  document.querySelectorAll("[data-idea-copy]").forEach(x => x.onclick = () => ideaCopiar(x.dataset.ideaCopy));
  document.querySelectorAll("[data-idea-lista]").forEach(x => x.onclick = () => ideaEstado(x.dataset.ideaLista, "lista").then(() => toast("Marcada lista")).catch(() => {}));
  document.querySelectorAll("[data-idea-no]").forEach(x => x.onclick = () => { const id = x.dataset.ideaNo;
    openModal(`<h3>❌ No por ahora</h3><p class="note">Si quieres, explícale por qué (lo verá quien la mandó).</p><textarea class="i" id="idea-nota" rows="3" maxlength="500" style="width:100%;box-sizing:border-box"></textarea><div class="row"><button class="btn" id="idea-no-ok">Guardar</button><button class="btn ghost" data-close>Cancelar</button></div>`,
      () => { document.getElementById("idea-no-ok").onclick = async () => { const n = (document.getElementById("idea-nota").value||"").trim(); try { await ideaEstado(id, "rechazada", n.slice(0,500)); closeModal(); } catch {} }; }); }); }
