/* ===== Ruleta y caja sorpresa (programa de referidos) =====
   programs/{pid}  : regalos con foto y probabilidad, meta de referidos. Público (lo ve quien abre el link).
   juegos/{code}   : el link de un cliente (o de una campaña). Público solo el nombre que se muestra y el contador.
   leads/{code_tel}: cada amiga que participa. Privado: lo ven el socio, quien creó el link y su territorio. */

const JG_ST = {nuevo:"Nuevo", llamado:"Ya se llamó", cita:"Tiene cita", no_interesa:"No le interesa"};
const JG_COLORS = ["#c1272d", "#14213d", "#d4a72c", "#1f6f8b", "#8e2c6b", "#2f7d4f", "#e07a2e", "#3b4bb3"];
const jgLink = code => APP_URL.replace(/[^/]*$/, "") + "jugar.html?j=" + code;
const telFmt = t => { const d = String(t||"").replace(/\D/g,"").slice(-10); return d.length===10 ? `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}` : t || ""; };
const firstName = n => String(n||"").trim().split(/\s+/)[0] || "";
function telOk(t){ const d = String(t||"").replace(/\D/g,""); const x = d.length===11 && d[0]==="1" ? d.slice(1) : d;
  if (!/^[2-9][0-9]{9}$/.test(x)) return ""; if (/^(\d)\1{9}$/.test(x) || x==="1234567890") return ""; return x; }
function pickPrize(prizes){ const ok = prizes.map((p,i) => ({i, w: Math.max(0, +p.w||0)})); let tot = ok.reduce((t,x)=>t+x.w,0);
  const pool = tot > 0 ? ok.filter(x=>x.w>0) : ok.map(x=>({...x, w:1})); tot = pool.reduce((t,x)=>t+x.w,0);
  let r = Math.random()*tot; for (const x of pool){ if ((r -= x.w) < 0) return x.i; } return pool[pool.length-1].i; }
/* Probar un juego en la misma pantalla, sin guardar nada */
function probarJuego(prog, tipo, anuncio, sorteo, solo, pv){ if (!prog) return; window.__demoPv = pv || 0; window.__demoSorteo = sorteo || null; window.__demoSolo = solo || null; try { sessionStorage.setItem("ly-back-y", String(window.scrollY||0)); history.pushState({demo:1}, "", location.href); } catch {} window.__demoAd = !!anuncio; window.__demo = {...JSON.parse(JSON.stringify(prog)), ...(tipo ? {tipo} : {})}; window.__demo = conJuego(window.__demo, {tipo: tipo || prog.tipo}); closeModal && closeModal(); window.scrollTo(0,0); startJuego("PRUEBA"); }
/* ===== Tipos de juego: el distribuidor escoge el que quiera ===== */
const TIPOS_JG = {
  ruleta:{e:"🎡", n:"Ruleta", una:"una ruleta", cta:"Gira", corto:"¡Gira y gana!", pill:"te regaló un giro 🎁", sub:"Gira la ruleta y gana un regalo para tu cocina.", btn:"¡GIRAR!", d:"La clásica: gira y gana."},
  caja:{e:"🎁", n:"Caja sorpresa", una:"una caja sorpresa", cta:"Ábrela", corto:"¡Abre y gana!", pill:"te regaló una caja sorpresa 🎁", sub:"Escoge una caja y descubre tu regalo para tu cocina.", btn:"", d:"Escoge 1 de 3 cajas."},
  rasca:{e:"🪙", n:"Raspa y gana", una:"un raspa y gana", cta:"Raspa", corto:"¡Raspa y gana!", pill:"te regaló un raspa y gana 🎁", sub:"Raspa la tarjeta con tu dedo y descubre tu regalo.", btn:"", d:"Raspa con el dedo y descubre el premio."},
  quiz:{e:"📝", n:"Test cocina sana", una:"un test de cocina saludable", cta:"Haz el test", corto:"¡Haz el test y gana!", pill:"te invitó al test de cocina sana 🥗", sub:"Responde 5 preguntas rápidas, descubre qué tan sana es tu cocina y gana un regalo.", btn:"EMPEZAR EL TEST", d:"5 preguntas + resultado + rasca y gana. Trae clientes más interesados."},
  puzzle:{e:"🧩", n:"Rompecabezas", una:"un rompecabezas de regalos", cta:"Arma el rompecabezas", corto:"¡Ármalo y gana!", pill:"te retó a un rompecabezas 🧩", sub:"Arma la foto del regalo antes de que se acabe el tiempo y es tuyo.", btn:"¡EMPEZAR!", d:"Arma la foto del regalo contra reloj: lo que arma es lo que se gana."},
  tiro:{e:"🎯", n:"Tiro al regalo", una:"un tiro al regalo", cta:"Dispara", corto:"¡Dispara y gana!", pill:"te retó al tiro al regalo 🎯", sub:"Un pajarito se lleva tu regalo: lánzale una estrella desde la canasta y si le das, el regalo es tuyo.", btn:"", d:"Un pajarito vuela con el regalo colgado y la persona le dispara estrellas: si le da, el regalo cae en su canasta. Puede intentar las veces que quiera."},
  pinata:{e:"🪅", n:"La piñata", una:"una piñata de regalos", cta:"Rompe la piñata", corto:"¡Rómpela y gana!", pill:"te invitó a romper la piñata 🪅", sub:"Dale 3 palazos a la piñata cuando pase por el centro, rómpela y descubre tu regalo.", btn:"", d:"La piñata se mueve de lado a lado; con 3 golpes se rompe, caen dulces y sale el regalo."},
  precio:{e:"💲", n:"Adivina el precio", una:"un juego de adivina el precio", cta:"Adivina", corto:"¡Adivina y gana!", pill:"te retó a adivinar un precio 🎁", sub:"Adivina cuánto cuesta y gana un regalo para tu cocina.", btn:"", d:"Adivina el precio de un producto + rasca y gana."}
};
const TI = t => TIPOS_JG[t] || TIPOS_JG.ruleta;
/* Cada link puede llevar su propio juego (el que escogiste al mandarlo); si es distinto al del programa, se usan los textos de ese juego */
const conJuego = (p, j) => !p ? {} : (j && j.tipo && TIPOS_JG[j.tipo] && j.tipo !== (p.tipo||"ruleta")) ? {...p, tipo:j.tipo, textos:{}, msg:""} : p;
const juegosDe = p => Object.entries(TIPOS_JG).filter(([k]) => (k!=="precio" || (p?.precio?.v > 0)) && (k!=="ruleta" || (p?.prizes||[]).length >= 2));
function juegoSel(id, pidSel){ return `<label class="f">¿Qué juego le mandas?<select class="i" id="${id}"></select><span class="note" id="${id}-d"></span></label><button class="btn small ghost" type="button" id="${id}-try" style="justify-self:start">▶️ Probar este juego</button>`; }
function bindJuegoSel(id, pidSel){ const s = document.getElementById(id), ps = document.getElementById(pidSel); if (!s || !ps) return;
  const fill = () => { const p = S.programs?.[ps.value] || {}; const cur = s.value; s.innerHTML = juegosDe(p).map(([k,t]) => `<option value="${k}">${t.e} ${t.n}${k===(p.tipo||"ruleta")?" (el del programa)":""}</option>`).join(""); s.value = juegosDe(p).some(([k]) => k===cur) ? cur : (p.tipo||"ruleta"); desc(); };
  const desc = () => { const d = document.getElementById(id+"-d"); if (d) d.textContent = TI(s.value).d + " Mismos regalos y mismo 4 en 14 del programa."; };
  fill(); ps.addEventListener("change", fill); s.addEventListener("change", desc);
  const tb = document.getElementById(id+"-try"); if (tb) tb.onclick = () => probarJuego(S.programs?.[ps.value], s.value); }
/* Test "¿Qué tan sana es tu cocina?": cada respuesta suma puntos (más puntos = más por mejorar) */
const QUIZ = [
  {q:"¿De qué material son la mayoría de tus ollas y sartenes?", o:[["Acero inoxidable de buena calidad",0],["Teflón o antiadherente",2],["Aluminio",2],["De todo un poco",1]]},
  {q:"¿Tus sartenes antiadherentes están rayados o pelados?", o:[["No tengo antiadherentes",0],["No, están en buen estado",1],["Sí, un poco",2],["Sí, bastante",3]]},
  {q:"¿Cuánto aceite usas normalmente para cocinar?", o:[["Casi nada",0],["Una o dos cucharadas",1],["Bastante",2],["Frío casi todo",3]]},
  {q:"¿Cómo cocinas las verduras?", o:[["Al vapor o en su propio jugo",0],["Salteadas",1],["Hervidas en mucha agua",2],["Casi no comemos verduras",3]]},
  {q:"¿Guardas o calientas la comida en recipientes de plástico?", o:[["No, uso vidrio o acero",0],["A veces",1],["Casi siempre",2]]}
];
const quizNivel = pts => pts <= 3 ? {k:"verde", e:"🟢", t:"¡Tu cocina va por buen camino!", c:"Tienes buenos hábitos en tu cocina. Siempre hay detalles que pueden ayudarte a cuidar aún más la nutrición y la salud de tu familia."}
  : pts <= 8 ? {k:"amarillo", e:"🟡", t:"Tu cocina está en nivel amarillo", c:"Algunos de los hábitos y utensilios que usas en tu cocina quizás no sean los más adecuados para mantener la nutrición y la salud de tu familia. Vale la pena evaluarlo."}
  : {k:"rojo", e:"🔴", t:"Tu cocina necesita atención", c:"Los hábitos y utensilios que usas en tu cocina quizás no sean los más adecuados para mantener la nutrición y la salud de tu familia. Vale la pena evaluarlo."};
const precioOpc = v => { const r = x => Math.max(5, Math.round(x/10)*10); const o = [v, r(v*0.55), r(v*1.6)]; return [...new Set(o)].sort(() => Math.random()-.5); };
const defMsg = tipo => `¡Hola, amiga! 🥰 ¿Cómo estás?\n\nTe quiero invitar a participar en ${TI(tipo).una} de Royal Prestige 🎁 donde puedes ganar productos gratis para tu cocina 😍\n\nY si participas, también me ayudas a mí a ganarme un regalito 🤭💕\n\n👇 ¡Participa aquí!\n{link}\n\n¡Muchas gracias, amiga! ❤️`;
const defCamp = (tipo) => `¡Hola {nombre}! 👋 Te escribe {yo}, de parte de {socio} de Royal Prestige.\n\nTenemos ${TI(tipo).una} de regalos para ti 🎁 ${TI(tipo).cta} y gana un regalo para tu cocina. ¡Es totalmente gratis! 🎉\n{link}`;
const fillMsg = (m, o) => String(m||"").replace(/\{link\}/g, o.link||"").replace(/\{nombre\}/g, o.nombre||"").replace(/\{yo\}/g, o.yo||"").replace(/\{socio\}/g, o.socio||"");

/* QR como SVG */
function qrSvg(text, px=180){ try { const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(); let d = "";
  for (let r=0;r<n;r++) for (let c=0;c<n;c++) if (q.isDark(r,c)) d += `M${c+2},${r+2}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n+4} ${n+4}" width="${px}" height="${px}" shape-rendering="crispEdges" style="background:#fff;border-radius:10px"><path d="${d}" fill="#14213d"/></svg>`; } catch { return ""; } }

/* Ruleta en SVG: tonos crema y dorado, cada regalo con su foto en grande */
/* Estilos de diseño que cada quien escoge para su ruleta */
const TEMAS = {
  oro:  {n:"Dorado clásico", bg:["#fffdf8","#faf2e1","#efdfbd"], g:["#f8e3a0","#c9971f","#f3d27a","#b8861b"], sl:["#fffaf0","#f3dfa6","#f9ecc8"], ink:"#14213d", acc:"#a8761b", glow:"255,232,170"},
  rosa: {n:"Rosa elegante",  bg:["#fffafa","#fbeef0","#f1d3d8"], g:["#f7d9d3","#c47d74","#efc0b6","#a65f57"], sl:["#fffafa","#f6d5d8","#fbe6e8"], ink:"#4a2330", acc:"#a65f57", glow:"250,210,215"},
  azul: {n:"Azul y plata",   bg:["#fbfdff","#eef4fb","#d3e0ef"], g:["#f1f4f8","#8d9db4","#dfe6ef","#6f7f98"], sl:["#ffffff","#dbe6f3","#ecf2f9"], ink:"#14213d", acc:"#3b5b8f", glow:"215,228,245"},
  navidad:{n:"Navidad 🎄", bg:["#fffaf3","#fbefe6","#f3dcd2"], g:["#f8e3a0","#c9971f","#f3d27a","#b8861b"], sl:["#ffffff","#f8d7d7","#d8ecd9"], ink:"#7a0e1c", acc:"#1f6b3a", glow:"255,255,255"},
  verde:{n:"Verde y oro",    bg:["#fbfdf8","#eef5ea","#d6e5cc"], g:["#f8e3a0","#c9971f","#f3d27a","#b8861b"], sl:["#ffffff","#d7e8cd","#eaf3e4"], ink:"#1f3a2b", acc:"#a8761b", glow:"240,230,180"}
};
let JGT = TEMAS.oro;
/* Fondo con foto: la cocina de Royal o una foto que suba cada quien */
const fondoSrc = p => p.fondo==="colores" ? "" : (/^data:image\/jpeg;base64,/.test(p.fondo||"") ? p.fondo : "fondo-cocina-ad.jpg?v=1");
const setTema = t => { JGT = TEMAS[t] || TEMAS.oro; return JGT; };
const TXT_DEF = tipo => ({top:"Juega y gana", pill:TI(tipo).pill, sub:TI(tipo).sub, btn:TI(tipo).btn});
const txtDe = p => ({...TXT_DEF(p.tipo), ...Object.fromEntries(Object.entries(p.textos||{}).filter(([,v]) => String(v||"").trim()))});
const JG_SL = n => n%2 ? JGT.sl : JGT.sl.slice(0,2);
function wheelSvg(prizes, id="jg-wheel"){
  const n = prizes.length, R = 150, a = 360/n; const pt = (ang, r) => { const t = (ang-90)*Math.PI/180; return [R+r*Math.cos(t), R+r*Math.sin(t)]; }; const SL = JG_SL(n);
  let s = "";
  prizes.forEach((p,i) => { const a0 = i*a, a1 = (i+1)*a, [x0,y0] = pt(a0,R), [x1,y1] = pt(a1,R), mid = a0+a/2; const col = SL[i % SL.length];
    s += n===1 ? `<circle cx="${R}" cy="${R}" r="${R}" fill="${col}"/>` : `<path d="M${R},${R} L${x0.toFixed(2)},${y0.toFixed(2)} A${R},${R} 0 ${a>180?1:0} 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z" fill="${col}" stroke="${JGT.g[1]}" stroke-width="2.5"/>`;
    const cy = R - R*0.6, sz = Math.min(122, Math.max(46, 2*Math.PI*R*0.6/n*0.88)); const lbl = esc(String(p.n||"").slice(0,16));
    const sh = Math.sin(Math.min(90, a/2)*Math.PI/180), rr = n===1 ? R*0.6 : Math.min(R*0.42, 0.97*R*sh/(1+sh)), ccy = n===1 ? R : rr + 3;
    s += `<g transform="rotate(${mid} ${R} ${R})">${p.img?`<clipPath id="${id}c${i}"><circle cx="${R}" cy="${ccy}" r="${rr}"/></clipPath><circle cx="${R}" cy="${ccy}" r="${rr+3}" fill="#fff" stroke="${JGT.g[1]}" stroke-width="2.5"/><image href="${p.img}" x="${R-rr}" y="${ccy-rr}" width="${2*rr}" height="${2*rr}" clip-path="url(#${id}c${i})" preserveAspectRatio="xMidYMid slice"/>`:`<text x="${R}" y="${cy+12}" text-anchor="middle" font-size="34">${p.emo||"🎁"}</text>`}
      <rect x="${R - Math.min(p.img ? rr*1.9 : sz*0.95, lbl.length*7.4+18)/2}" y="${p.img ? ccy-rr-4 : cy-sz/2-7}" width="${Math.min(p.img ? rr*1.9 : sz*0.95, lbl.length*7.4+18)}" height="19" rx="9.5" fill="${JGT.ink}" opacity=".92"/><text x="${R}" y="${p.img ? ccy-rr+10 : cy-sz/2+7}" text-anchor="middle" font-size="${n>6?10.5:12}" font-weight="800" fill="#fff">${lbl}</text></g>`; });
  for (let i=0;i<24;i++){ const [x,y] = pt(i*15, R+9); s += `<circle cx="${x}" cy="${y}" r="5.5" fill="#ffe9a8" opacity=".55" filter="url(#jg-glow)" class="jg-bulb${i%2}"/><circle cx="${x}" cy="${y}" r="2.8" fill="#fffdf2"/>`; }
  return `<div class="jg-wrap"><svg viewBox="-14 -14 ${2*R+28} ${2*R+28}" class="jg-svg"><defs><linearGradient id="jg-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${JGT.g[0]}"/><stop offset=".5" stop-color="${JGT.g[1]}"/><stop offset="1" stop-color="${JGT.g[2]}"/></linearGradient><filter id="jg-glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="2.2"/></filter></defs><circle cx="${R}" cy="${R}" r="${R+14}" fill="url(#jg-gold)"/>
    <g id="${id}" style="transform-origin:${R}px ${R}px">${s}</g><circle cx="${R}" cy="${R}" r="27" fill="${JGT.ink}" stroke="url(#jg-gold)" stroke-width="5"/><text x="${R}" y="${R+9}" text-anchor="middle" font-size="24">🎁</text></svg>
    <div class="jg-ptr"></div></div>`;
}

/* Adornos: corona, corazón, caja de regalo y listones dorados */
const GOLD_DEF = id => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${JGT.g[0]}"/><stop offset=".45" stop-color="${JGT.g[1]}"/><stop offset=".7" stop-color="${JGT.g[2]}"/><stop offset="1" stop-color="${JGT.g[3]}"/></linearGradient></defs>`;
const SVG_CROWN = `<svg viewBox="0 0 40 26" width="34" height="22">${GOLD_DEF("gc")}<path d="M3 22 L1 6 L11 13 L20 2 L29 13 L39 6 L37 22 Z" fill="url(#gc)"/><rect x="3" y="22" width="34" height="3" rx="1.5" fill="url(#gc)"/></svg>`;
const SVG_HEART = `<svg viewBox="0 0 60 50" class="jg-heart">${GOLD_DEF("gh")}<path d="M30 46 C8 30 2 20 6 11 C10 2 24 2 30 14 C36 2 50 2 54 11 C58 20 52 30 30 46 Z" fill="none" stroke="url(#gh)" stroke-width="3" stroke-linecap="round"/></svg>`;
const SVG_GIFT = (w=120) => `<svg viewBox="0 0 120 120" width="${w}" height="${w}">${GOLD_DEF("gg"+w)}<rect x="14" y="52" width="92" height="62" rx="4" fill="#fffdf7" stroke="#ead9ad"/><rect x="8" y="38" width="104" height="20" rx="4" fill="#fff" stroke="#ead9ad"/><rect x="52" y="38" width="16" height="76" fill="url(#gg${w})"/><rect x="8" y="44" width="104" height="8" fill="url(#gg${w})" opacity=".0"/>
  <path d="M60 38 C40 10 14 16 26 32 C32 40 50 40 60 38 Z M60 38 C80 10 106 16 94 32 C88 40 70 40 60 38 Z" fill="url(#gg${w})"/><path d="M60 38 L44 62 M60 38 L76 62" stroke="url(#gg${w})" stroke-width="7" stroke-linecap="round"/><circle cx="60" cy="38" r="7" fill="#c9971f"/></svg>`;
const SVG_RIBBON = side => `<svg viewBox="0 0 120 900" preserveAspectRatio="none" class="jg-rib ${side}">${GOLD_DEF("gr"+side)}<path d="${side==="l" ? "M-40 120 C 90 200, -30 330, 70 420 S 10 640, 90 760 S 40 880, -20 920" : "M160 60 C 30 160, 150 300, 50 400 S 120 620, 30 740 S 90 860, 150 920"}" fill="none" stroke="url(#gr${side})" stroke-width="16" stroke-linecap="round" opacity=".85"/></svg>`;
const SVG_CAL = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M7 2v2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2zm-2 7h14v10H5zm2 2v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2z" fill="#14213d"/></svg>`;
const SVG_PPL = `<svg viewBox="0 0 24 24" width="24" height="22"><path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 13c-3.3 0-7 1.6-7 4v3h14v-3c0-2.4-3.7-4-7-4zm8 0c-.5 0-1 0-1.5.1 1.5.9 2.5 2.2 2.5 3.9v3h5v-3c0-2.2-3.4-4-6-4z" fill="#14213d"/></svg>`;
function nameHtml(full){ const w = String(full||"").trim().split(/\s+/); if (w.length < 2) return `<div class="jg-name"><span class="n2w"><span class="n2">${esc(w[0]||"Tu amiga")}</span>${SVG_HEART}</span></div>`;
  return `<div class="jg-name"><span class="n1">${esc(w.slice(0,-1).join(" "))}</span><span class="n2w"><span class="n2">${esc(w[w.length-1])}</span>${SVG_HEART}</span></div>`; }

/* Desbloquear el sonido en el iPhone: Safari solo deja sonar después de un toque (touchend/click, no basta "pointerdown"),
   y el sonido de la app se calla con el interruptor de silencio. Se pide modo "reproducción" (como un video) para que suene igual. */
let jgUnlocked = false, jgSilent = null;
function silentWav(){ const n = 4410, b = new ArrayBuffer(44 + n*2), v = new DataView(b); const w = (o, t) => [...t].forEach((c,i) => v.setUint8(o+i, c.charCodeAt(0)));
  w(0,"RIFF"); v.setUint32(4, 36+n*2, true); w(8,"WAVE"); w(12,"fmt "); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true); v.setUint32(24,44100,true); v.setUint32(28,88200,true); v.setUint16(32,2,true); v.setUint16(34,16,true); w(36,"data"); v.setUint32(40,n*2,true);
  return URL.createObjectURL(new Blob([b], {type:"audio/wav"})); }
function jgUnlock(){ try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  try { if (!jgSilent){ jgSilent = new Audio(silentWav()); jgSilent.loop = true; jgSilent.setAttribute("playsinline", ""); jgSilent.volume = 0.01; } const pr = jgSilent.play(); if (pr && pr.catch) pr.catch(() => {}); } catch {}
  try { jgAudio = jgAudio || new (window.AudioContext||window.webkitAudioContext)(); if (jgAudio.state !== "running") jgAudio.resume(); const bf = jgAudio.createBuffer(1, 1, 22050), src = jgAudio.createBufferSource(); src.buffer = bf; src.connect(jgAudio.destination); src.start(0); } catch {}
  jgUnlocked = true; }
/* Música alegre (hecha por la app, sin archivos ni licencias) */
let jgMus = null;
const jgMuted = () => { try { return localStorage.getItem("ly-jg-mute")==="1"; } catch { return false; } };
function jgNote(ctx, out, midi, t, d, type, v){ const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = 440*Math.pow(2,(midi-69)/12); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t+0.015); g.gain.exponentialRampToValueAtTime(0.0001, t+d); o.connect(g); g.connect(out); o.start(t); o.stop(t+d+0.05); }
function musicStart(){ if (jgMus || jgMuted()) return; if (!jgUnlocked) jgUnlock(); try { jgAudio = jgAudio || new (window.AudioContext||window.webkitAudioContext)(); const ctx = jgAudio; if (ctx.state==="suspended") ctx.resume();
  const out = ctx.createGain(); out.gain.value = 0.05; out.connect(ctx.destination); const step = 60/132/2;
  const mel = [76,0,79,81,79,0,76,74, 72,0,74,76,79,0,76,0, 77,0,81,84,81,0,79,77, 76,79,77,74,72,0,0,0];
  const bas = [48,55,52,55, 45,52,48,52, 41,48,45,48, 43,50,47,50]; const ch = [[64,67],[60,64],[57,60],[59,62]];
  let i = 0, next = ctx.currentTime + 0.05;
  jgMus = {out, timer: setInterval(() => { while (next < ctx.currentTime + 0.25){ const m = mel[i % mel.length]; if (m) jgNote(ctx, out, m, next, step*0.95, "square", 0.35);
    if (i % 2 === 0) jgNote(ctx, out, bas[(i/2) % bas.length], next, step*1.8, "triangle", 0.9);
    if (i % 8 === 4) ch[Math.floor(i/8) % ch.length].forEach(c => jgNote(ctx, out, c, next, step*0.5, "triangle", 0.25));
    next += step; i++; } }, 60)}; } catch {} }
function musicStop(){ if (!jgMus) return; clearInterval(jgMus.timer); try { jgMus.out.gain.setTargetAtTime(0, jgAudio.currentTime, 0.2); } catch {} jgMus = null; }

/* Sonido de la ruleta (sin archivos) */
let jgAudio = null;
function jgCtx(){ if (!jgUnlocked) jgUnlock(); jgAudio = jgAudio || new (window.AudioContext||window.webkitAudioContext)(); if (jgAudio.state==="suspended") jgAudio.resume(); return jgAudio; }
function jgTick(f=1400, d=0.035, v=0.22){ try { const c = jgCtx(), t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain(); o.type = "square"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f*0.55, t+d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t+d); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t+d+0.02);
  const b = c.createBuffer(1, c.sampleRate*0.02, c.sampleRate), dt = b.getChannelData(0); for (let i=0;i<dt.length;i++) dt[i] = (Math.random()*2-1) * (1 - i/dt.length);
  const n = c.createBufferSource(), ng = c.createGain(); n.buffer = b; ng.gain.value = v*0.6; n.connect(ng); ng.connect(c.destination); n.start(t); } catch {} }
/* Música de triunfo: redoble, trompetas y acorde final */
function jgFanfare(){ try { const c = jgCtx(), t0 = c.currentTime + 0.05; const out = c.createGain(); out.gain.value = 0.16; out.connect(c.destination);
  const tone = (m, t, d, type="sawtooth", v=0.5) => { const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = type; o.frequency.value = 440*Math.pow(2,(m-69)/12); f.type = "lowpass"; f.frequency.value = 2600;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t+0.03); g.gain.setValueAtTime(v, t+d*0.7); g.gain.exponentialRampToValueAtTime(0.0001, t+d); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t+d+0.05); };
  const hit = (t, v=0.6, d=0.12) => { const b = c.createBuffer(1, c.sampleRate*d, c.sampleRate), x = b.getChannelData(0); for (let i=0;i<x.length;i++) x[i] = (Math.random()*2-1)*Math.pow(1-i/x.length, 2); const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = v; s.connect(g); g.connect(out); s.start(t); };
  for (let i=0;i<10;i++) hit(t0 + i*0.05, 0.25 + i*0.04, 0.06);
  const T = t0 + 0.55; [[67,0,.18],[67,.18,.12],[67,.30,.12],[72,.42,.5],[67,.95,.18],[72,1.13,.18],[76,1.31,1.4]].forEach(([m,a,d]) => { tone(m, T+a, d); tone(m-12, T+a, d, "triangle", 0.35); });
  [60,64,67,72].forEach(m => tone(m, T+1.31, 1.5, "triangle", 0.3)); hit(T+1.31, 0.9, 0.6);
} catch {} }
function confetti(){ const c = document.createElement("canvas"); c.className = "jg-conf"; c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c); const x = c.getContext("2d");
  const P = Array.from({length:160}, () => ({x:Math.random()*c.width, y:-20-Math.random()*c.height*0.5, vx:(Math.random()-.5)*3, vy:2+Math.random()*4, r:4+Math.random()*5, a:Math.random()*6, col:JG_COLORS[Math.floor(Math.random()*JG_COLORS.length)]}));
  const t0 = performance.now(); (function f(t){ x.clearRect(0,0,c.width,c.height); P.forEach(p => { p.x+=p.vx; p.y+=p.vy; p.a+=0.1; x.save(); x.translate(p.x,p.y); x.rotate(p.a); x.fillStyle=p.col; x.fillRect(-p.r/2,-p.r/4,p.r,p.r/2); x.restore(); }); if (t-t0 < 3800) requestAnimationFrame(f); else c.remove(); })(t0); }

/* ================= PÁGINA PÚBLICA (la amiga abre el link) ================= */
const JG_CSS = `
body.jg{background:radial-gradient(ellipse at top,#fffdf7 0%,#faf3e3 55%,#f1e3c4 100%);background-attachment:fixed;color:#14213d;min-height:100%;font-family:var(--body)}
.jg-pg{max-width:480px;margin:0 auto;padding:20px 18px 40px;display:grid;gap:14px;text-align:center}
.jg-top{font-size:12.5px;letter-spacing:.26em;text-transform:uppercase;color:#b8861b;font-weight:800}
.jg-name{font-family:var(--serif);font-weight:700;font-size:clamp(40px,12vw,58px);line-height:1;margin:2px 0 0;color:#a8761b;text-transform:none;letter-spacing:0;text-wrap:balance}
.jg-h{font-family:var(--serif);font-weight:700;font-size:28px;line-height:1.1;margin:0;color:#14213d;text-transform:none;letter-spacing:0}
.jg-h b{color:#a8761b}
.jg-p{margin:0;color:#2c2a24;font-size:clamp(17px,2.4vw,22px);line-height:1.35}
.jg-wrap{position:relative;width:min(98vw,70vh,780px);margin:4px auto 0;justify-self:center}
.jg-svg{width:100%;height:auto;display:block;filter:drop-shadow(0 14px 28px rgba(120,90,20,.28))}
.jg-ptr{position:absolute;left:50%;top:-8px;transform:translateX(-50%);width:0;height:0;border-left:17px solid transparent;border-right:17px solid transparent;border-top:36px solid var(--ink);filter:drop-shadow(0 3px 3px rgba(0,0,0,.3))}
.jg-bulb0{animation:jgb 1s infinite}.jg-bulb1{animation:jgb 1s .5s infinite}
@keyframes jgb{50%{opacity:.35}}
.jg-btn{border:0;border-radius:16px;padding:18px 20px;font-size:20px;font-weight:800;cursor:pointer;background:linear-gradient(#f6d77a,#d4a72c);color:#14213d;box-shadow:0 6px 0 #a87a10,0 12px 24px rgba(120,90,20,.3);width:100%;letter-spacing:.03em}
.jg-btn:active{transform:translateY(3px);box-shadow:0 3px 0 #a87a10}
.jg-btn:disabled{opacity:.6}
.jg-btn.alt{background:#25d366;color:#fff;box-shadow:0 6px 0 #178a42}
.jg-btn.sec{background:#fff;color:#14213d;box-shadow:none;border:1.5px solid #e4d2a4;font-size:16px;padding:14px}
.jg-card{background:#fff;color:#1f1e1d;border-radius:22px;padding:20px 18px;display:grid;gap:12px;text-align:left;border:1.5px solid #ead9ad;box-shadow:0 12px 30px rgba(120,90,20,.12)}
.jg-card h3{margin:0;font-family:var(--serif);font-size:24px;text-align:center;color:#14213d}
.jg-card input[type=text],.jg-card input[type=tel]{width:100%;box-sizing:border-box;border:2px solid #d4a72c;border-radius:14px;padding:14px 16px;font-size:18px;background:#fffdf8;color:#1f1e1d}
.jg-card label.ck{display:flex;gap:10px;font-size:13.5px;color:#555;align-items:flex-start}
.jg-card label.ck input{width:22px;height:22px;flex:none;margin-top:1px}
.jg-err{color:#b4442f;font-weight:700;font-size:14px;min-height:18px}
.jg-prize{display:grid;justify-items:center;gap:8px}
.jg-prize img{width:190px;height:190px;border-radius:50%;object-fit:cover;border:7px solid #e2bb4f;background:#fff;box-shadow:0 12px 30px rgba(120,90,20,.25);animation:jgpop .6s cubic-bezier(.2,1.6,.4,1)}
@keyframes jgpop{from{transform:scale(.2)}to{transform:scale(1)}}
.jg-prize.mini{grid-auto-flow:column;align-items:center;justify-content:center;gap:12px;margin:4px 0 8px}.jg-prize.mini img{width:78px;height:78px;border-width:4px}.jg-prize.mini .pn{font-size:22px}
.jg-prize .pn{font-family:var(--serif);font-weight:700;font-size:30px;color:var(--acc);text-align:center}
.jg-chips{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.jg-chip{background:#fff;border:1.5px solid #ead9ad;color:#14213d;border-radius:999px;padding:6px 12px;font-size:13.5px;font-weight:700}
.jg-small{font-size:clamp(13px,1.7vw,15px);color:#4f4a3e}
.jg-gifts{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:10px}
.jg-gift{display:grid;justify-items:center;gap:6px;font-size:13px;font-weight:800;color:#14213d}
.jg-gift img,.jg-gift span.ph{width:92px;height:92px;border-radius:50%;object-fit:cover;border:4px solid #e2bb4f;background:#fff;display:grid;place-items:center;font-size:40px}
.jg-show{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px 10px;margin:0 -18px;padding-left:18px;padding-right:18px;scrollbar-width:none}.jg-show::-webkit-scrollbar{display:none}
.jg-show .it{flex:0 0 46%;scroll-snap-align:center;background:#fff;border-radius:18px;border:2px solid var(--g2);box-shadow:0 8px 20px rgba(120,90,20,.15);overflow:hidden;display:grid}
.jg-show img{width:100%;aspect-ratio:1;object-fit:cover;display:block}.jg-show .ph{aspect-ratio:1;display:grid;place-items:center;font-size:60px;background:#fffaf0}
.jg-show b{padding:8px 6px;font-size:15px;color:var(--ink)}
.jg-showt{font-family:var(--serif);font-weight:700;font-size:20px;color:var(--ink);margin:4px 0 -4px}
.jg-scr{position:relative;width:100%;max-width:320px;margin:6px auto;aspect-ratio:3/2;border-radius:18px;overflow:hidden;border:3px solid #e2bb4f;box-shadow:0 8px 22px rgba(120,90,20,.2);background:#fff}
.jg-scr .under{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:8px}
.jg-scr .under img{width:44%;aspect-ratio:1;object-fit:cover;border-radius:50%}
.jg-scr .under .pn{font-weight:800;font-size:18px;margin-top:4px;color:var(--ink,#14213d)}
.jg-scrw{box-sizing:border-box;position:relative;width:100%;max-width:370px;margin:18px auto 4px;padding:14px;border-radius:22px;background:radial-gradient(rgba(255,230,160,.55) 1px,transparent 1.6px) 0 0/14px 14px,radial-gradient(circle at 30% 20%,#e3343f,#a8121d 60%,#760913);border:4px solid #e9c25a;box-shadow:0 0 0 2px #fff3c4 inset,0 16px 32px rgba(118,9,19,.35)}
.jg-scrw .jg-scr{max-width:none;margin:0;border:3px solid #f3d27a;background:radial-gradient(circle,#fffbe8 0,#fde59a 45%,#f0b84a 100%);box-shadow:0 0 18px rgba(255,214,102,.7)}
.jg-scrw .jg-scr .under img{box-shadow:0 0 0 4px #fff,0 6px 16px rgba(0,0,0,.2)}
.jg-bow{position:absolute;left:-18px;top:-26px;transform:rotate(-14deg);filter:drop-shadow(0 4px 6px rgba(0,0,0,.25));pointer-events:none}
.jg-rlab{position:absolute;right:14px;top:-16px;background:#fff;color:#b3121f;font:italic 800 16px/1 Georgia,serif;border-radius:999px;padding:7px 14px;box-shadow:0 4px 10px rgba(0,0,0,.18);transform:rotate(-4deg);pointer-events:none}
.jg-coin{position:absolute;left:18%;top:40%;font-size:44px;pointer-events:none;filter:drop-shadow(0 4px 6px rgba(0,0,0,.35));animation:jgcoin 2.4s ease-in-out infinite;transition:opacity .3s}
@keyframes jgcoin{0%{transform:translate(0,0) rotate(-10deg)}25%{transform:translate(120px,-26px) rotate(12deg)}50%{transform:translate(40px,22px) rotate(-8deg)}75%{transform:translate(170px,10px) rotate(10deg)}100%{transform:translate(0,0) rotate(-10deg)}}
.jg-rprods{width:min(100%,520px);justify-self:center;aspect-ratio:1159/368;background:url("prods-raspa.jpg?v=1") center/cover no-repeat;border-radius:18px;margin-top:4px;-webkit-mask-image:linear-gradient(transparent,#000 18%,#000 85%,transparent);mask-image:linear-gradient(transparent,#000 18%,#000 85%,transparent)}
.jg-gana{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;font:700 14px Manrope,sans-serif;color:#7a0a14}
.jg-gana span{background:#fff;border:1.5px solid #e9c25a;border-radius:999px;padding:5px 12px;box-shadow:0 3px 8px rgba(0,0,0,.06)}
.jg-radw{position:relative;width:min(100%,540px);justify-self:center;border-radius:22px;overflow:hidden;box-shadow:0 14px 34px rgba(0,0,0,.2)}
.jg-radw>img{display:block;width:100%;height:auto;pointer-events:none}
.jg-rad{position:absolute;left:8%;top:37%;width:84%;height:35%;transform:rotate(-2deg);border-radius:16px;border:4px solid #e9c25a;overflow:hidden;box-shadow:0 0 0 3px rgba(255,214,120,.95),0 6px 14px rgba(0,0,0,.25)}
.jg-rad .under{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:4px;background:radial-gradient(circle,#fffbe8 0,#fde59a 45%,#f0b84a 100%)}
.jg-rad .under img{height:clamp(70px,22vw,130px);aspect-ratio:1;object-fit:cover;border-radius:50%;box-shadow:0 0 0 3px #fff}
.jg-rad .under .pn{font:800 clamp(18px,5.5vw,28px)/1.1 Manrope,sans-serif;color:#7a0a14;margin-top:3px}
.jg-rad canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
.jg-rad2{left:21.5%;top:74.5%;width:56.5%;height:23.5%;transform:none;border:0;border-radius:18px/22px;box-shadow:none}
.jg-rad2 .under img{height:clamp(40px,12vw,70px)}
.jg-rad2 .under .pn{font-size:clamp(15px,4.6vw,24px)}
.jg-r9top{width:min(100%,540px);justify-self:center;aspect-ratio:1199/955;overflow:hidden;border-radius:22px 22px 0 0;margin-bottom:-14px}
.jg-r9top img{display:block;width:100%;height:100%;object-fit:cover;object-position:top}
.jg-r9{width:min(100%,540px);justify-self:center;box-sizing:border-box;padding:12px 14px 16px;border-radius:0 0 22px 22px;background:radial-gradient(rgba(255,230,160,.5) 1px,transparent 1.6px) 0 0/14px 14px,radial-gradient(circle at 30% 10%,#d3242f,#a8121d 55%,#760913);border:4px solid #e9c25a;border-top:0;box-shadow:0 14px 30px rgba(118,9,19,.3);position:relative;z-index:1}
.jg-r9t{text-align:center;color:#fff;font:800 clamp(17px,4.8vw,22px)/1.2 Manrope,sans-serif;margin:2px 0 10px;text-shadow:0 2px 4px rgba(0,0,0,.3)}
.jg-r9t b{color:#ffe08a}
.jg-r9g{position:relative;width:100%;aspect-ratio:1;max-width:400px;margin:0 auto}
.jg-r9s{position:absolute;width:31.33%;height:31.33%;border-radius:14px;background:#fff8e6;display:grid;place-items:center;overflow:hidden;box-shadow:inset 0 0 0 3px #f3d27a}
.jg-r9s[data-k="0"],.jg-r9s[data-k="3"],.jg-r9s[data-k="6"]{left:1.33%}.jg-r9s[data-k="1"],.jg-r9s[data-k="4"],.jg-r9s[data-k="7"]{left:34.67%}.jg-r9s[data-k="2"],.jg-r9s[data-k="5"],.jg-r9s[data-k="8"]{left:68%}
.jg-r9s[data-k="0"],.jg-r9s[data-k="1"],.jg-r9s[data-k="2"]{top:1.33%}.jg-r9s[data-k="3"],.jg-r9s[data-k="4"],.jg-r9s[data-k="5"]{top:34.67%}.jg-r9s[data-k="6"],.jg-r9s[data-k="7"],.jg-r9s[data-k="8"]{top:68%}
.jg-r9c{display:grid;justify-items:center;gap:2px;text-align:center;padding:4px}
.jg-r9c img{width:62%;aspect-ratio:1;object-fit:cover;border-radius:50%;box-shadow:0 0 0 3px #fff,0 3px 8px rgba(0,0,0,.15)}
.jg-r9c .e{font-size:clamp(28px,9vw,46px);line-height:1}
.jg-r9c b{font:800 clamp(10px,2.9vw,14px)/1.1 Manrope,sans-serif;color:#7a0a14}
.jg-r9s.win{background:radial-gradient(circle,#fffbe8,#fde59a 60%,#f0b84a);box-shadow:inset 0 0 0 4px #fff,0 0 18px 4px rgba(255,214,102,.95);animation:jgpul .8s ease-in-out infinite}
.jg-r9s.dim{opacity:.45}
#jg-r9cv{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
.jg-coin9{left:40%;top:40%;font-size:44px;animation:jgcoin2 2.2s ease-in-out infinite}
@keyframes jgpul{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
.jg-rad2~.jg-coin2{left:45%;top:86%;font-size:clamp(26px,7vw,40px)}
.jg-coin2{left:42%;top:52%;font-size:46px;animation:jgcoin2 2.2s ease-in-out infinite}
@keyframes jgcoin2{0%{transform:translate(-40px,0) rotate(-10deg)}25%{transform:translate(50px,-18px) rotate(12deg)}50%{transform:translate(-10px,16px) rotate(-8deg)}75%{transform:translate(70px,8px) rotate(10deg)}100%{transform:translate(-40px,0) rotate(-10deg)}}
.jg-scr canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
.jg-q{display:grid;gap:10px;margin:8px 0}
.jg-q button{font:inherit;font-size:16px;font-weight:700;text-align:left;padding:14px 16px;border-radius:14px;border:2px solid #e2bb4f;background:#fff;color:var(--ink,#14213d);cursor:pointer}
.jg-q button:active{background:#fff6dc}
.jg-qbar{height:8px;border-radius:9px;background:rgba(0,0,0,.08);overflow:hidden;margin:4px 0 10px}.jg-qbar i{display:block;height:100%;background:linear-gradient(90deg,#e2bb4f,#a8761b)}
.jg-res{background:#fff;border-radius:16px;padding:14px;border:2px solid #e2bb4f;margin:8px 0;text-align:center}
.jg-res .big{font-size:42px}
.jg-timer{font-weight:800;color:#b3261e;text-align:center;margin:6px 0}
.jg-boxes{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:4px 0}
.jg-box{font-size:64px;background:#fff;border:2px solid #e2bb4f;border-radius:18px;padding:16px 0;cursor:pointer;box-shadow:0 8px 20px rgba(120,90,20,.15)}
.jg-box.shake{animation:jgsh .15s 8}
@keyframes jgsh{25%{transform:rotate(-12deg)}75%{transform:rotate(12deg)}}
.jg-conf{position:fixed;inset:0;pointer-events:none;z-index:50}
.jg-bar{height:14px;background:#efe3c4;border-radius:99px;overflow:hidden}.jg-bar i{display:block;height:100%;background:linear-gradient(90deg,#f6d77a,#d4a72c)}
body.jg{background:radial-gradient(circle at 12% 18%,rgba(var(--glow),.9) 0 3%,transparent 9%),radial-gradient(circle at 88% 12%,rgba(var(--glow),.9) 0 2.5%,transparent 8%),radial-gradient(circle at 80% 55%,rgba(var(--glow),.6) 0 3%,transparent 10%),radial-gradient(circle at 15% 75%,rgba(var(--glow),.7) 0 2%,transparent 8%),radial-gradient(ellipse at top,var(--b1) 0%,var(--b2) 55%,var(--b3) 100%);background-attachment:fixed;color:var(--ink)}
.jg-rib{position:fixed;top:0;height:100vh;width:70px;pointer-events:none;z-index:0;opacity:.9}.jg-rib.l{left:-8px}.jg-rib.r{right:-8px}
.jg-pg{position:relative;z-index:1}
/* Tema Navidad: nieve, cintas rojas y adornos */
body.jg.navidad{background:radial-gradient(circle,rgba(255,255,255,.95) 0 1.6px,transparent 2.2px) 0 0/38px 38px,radial-gradient(circle,rgba(255,255,255,.8) 0 1.2px,transparent 1.8px) 19px 21px/38px 38px,linear-gradient(180deg,#9e0f1e 0,#c8102e 5%,#f7e7dc 17%,#fffaf3 40%,#fffaf3 70%,#e3efe2 88%,#2e7d4f 100%);background-attachment:fixed}
body.jg.navidad .jg-rib path{stroke:#c8102e;stroke-dasharray:38 14}
body.jg.navidad::before,body.jg.navidad::after{position:fixed;bottom:4px;font-size:44px;z-index:0;pointer-events:none;filter:drop-shadow(0 4px 6px rgba(0,0,0,.25))}
body.jg.navidad::before{content:"🎄";left:6px}body.jg.navidad::after{content:"🎁";right:8px}
body.jg.navidad .jg-top{color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.35)}
.jg-crownrow{display:flex;align-items:center;justify-content:center;gap:12px}.jg-crownrow i{display:block;height:1.5px;width:64px;background:linear-gradient(90deg,transparent,var(--g2))}.jg-crownrow i:last-child{transform:scaleX(-1)}
.jg-top{color:var(--ink);letter-spacing:.3em;font-size:13px}
.jg-name{position:relative;display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;column-gap:12px;line-height:.95;margin-top:2px}
.jg-name .n1{font-family:var(--serif);font-weight:600;font-size:clamp(40px,12vw,56px);color:var(--ink)}
.jg-name .n2{font-family:"Great Vibes",cursive;font-weight:400;font-size:clamp(54px,16vw,78px);color:var(--acc);background:linear-gradient(135deg,var(--g2),var(--g4) 55%,var(--g3));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;padding:0 6px}
.jg-name .n2w{position:relative;display:inline-block}.jg-heart{position:absolute;right:-26px;top:-12px;width:40px;height:34px}
.jg-pill{justify-self:center;background:linear-gradient(var(--g1),var(--g3));color:var(--ink);border-radius:999px;padding:8px 22px;font-family:var(--serif);font-weight:700;font-size:22px;box-shadow:0 6px 16px rgba(160,120,30,.25);border:1.5px solid #fff3cf}
.jg-p b{color:#14213d}
.jg-chip{display:flex;align-items:center;gap:10px;border-radius:16px;padding:10px 16px;font-size:14.5px;text-align:left;box-shadow:0 4px 12px rgba(120,90,20,.08)}
.jg-chips.col{flex-direction:column;align-items:stretch;max-width:340px;margin:0 auto;width:100%}
.jg-btn.go{background:var(--ink);color:#fff;border:2.5px solid var(--g2);box-shadow:0 0 0 3px rgba(217,173,60,.25),0 10px 24px rgba(20,33,61,.35);border-radius:999px;font-size:24px;display:flex;justify-content:center;align-items:center;gap:14px}
.jg-btn.go:active{transform:translateY(2px)}
.jg-giftdec{position:absolute;left:-14px;top:-6px;z-index:-1;opacity:.9}
.jg-bgimg{position:fixed;inset:0;z-index:0;background-color:#f5eae0;background-position:center bottom;background-size:cover;background-repeat:no-repeat}
body.foto .jg-giftdec{display:none}
body.foto .jg-p{text-shadow:0 1px 8px rgba(255,255,255,.9)}
body.foto .jg-wrap{order:-3;margin-top:0;isolation:isolate}
.jg-prods{display:none}
@media (min-aspect-ratio:1/1){ body.foto .jg-bgimg{background-size:100% auto !important;background-position:center bottom !important} }
@media (max-aspect-ratio:1/1){
  body.foto .jg-bgimg{background-image:none !important;background:linear-gradient(#f7efe4,#efe2cf) !important}
  body.foto .jg-prods{display:block;order:-1;width:100vw;justify-self:center;aspect-ratio:1080/520;margin:-6px 0 -4px;background:var(--prodimg) center 92%/100% auto no-repeat;-webkit-mask-image:linear-gradient(transparent,#000 14%,#000 92%,transparent);mask-image:linear-gradient(transparent,#000 14%,#000 92%,transparent)}
}
body.foto .jg-wrap::before{content:"";position:absolute;inset:-4%;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.96) 58%,rgba(255,255,255,.75) 68%,rgba(255,255,255,0) 72%);z-index:-1}
body.foto #jg-spin{order:-2}
body.foto .jg-crownrow{display:none}
body.foto .jg-top,body.foto .jg-name,body.foto .jg-pill,body.foto .jg-p,body.foto .jg-chips{background:rgba(255,255,255,.82);border-radius:14px;padding:4px 10px;justify-self:center}
.jg-mute{position:fixed;top:12px;right:12px;z-index:40;border:1.5px solid #ead9ad;background:#fff;border-radius:999px;width:44px;height:44px;font-size:20px;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.08)}
`;
/* Portadas de los anuncios (la imagen del anuncio + botón). Si hay varias, el link guarda cuál (pv) */
const PORTADAS = {ruleta:["portada-ad.jpg?v=3"], rasca:["portada-raspa2.jpg?v=1"], quiz:["portada-test.jpg?v=1","portada-test2.jpg?v=1"]};
/* ===== Píxel de Meta (Kalud) =====
   Solo corre si el link del anuncio trae &px=<id> y ese id está en esta lista. Nunca en «prueba» ni en links de clientes sin px.
   Avisa a Meta cuando alguien entra (PageView) y cuando deja sus datos (Lead), para que Meta busque gente que sí deja sus datos. */
const PIXELES_OK = ["4594300400782142"];
/* Juegos de anuncios que ya están corriendo: el píxel se activa por el código del juego, sin tener que cambiar el link del anuncio */
const PIXEL_POR_JUEGO = {RNHUPUPL: "4594300400782142"}; /* Ruleta San Diego (Kalud) */
const pxId = () => { try { const qs = new URLSearchParams(location.search); const v = qs.get("px") || ""; if (PIXELES_OK.includes(v)) return v;
  const porJ = PIXEL_POR_JUEGO[qs.get("j") || ""]; return porJ && qs.get("utm_source")==="meta" ? porJ : ""; } catch { return ""; } };
/* Link que una jugadora compartió por WhatsApp (lleva &s=1): el lead entra normal, con la nota "Compartido" */
const COMP_TX = "🔗 Compartido";
const esCompartido = () => { try { return new URLSearchParams(location.search).get("s")==="1"; } catch { return false; } };
const premioTx = p => ((esCompartido() ? COMP_TX + " · " : "") + String(p||"")).slice(0,80);
const leadCompartido = l => String(l?.prize||"").startsWith(COMP_TX);
function pxInit(){ try { const id = pxId(); const qs = new URLSearchParams(location.search); if (!id || window.fbq || qs.get("prueba") || qs.get("demo")) return;
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
  fbq("init", id); fbq("track", "PageView"); } catch(e){ console.log("px", e); } }
function pxPaso(n, d){ try { if (window.fbq && pxId()) fbq("trackCustom", n, d||{}); } catch {} } /* pasos del juego para ver dónde se queda la gente */
function pxLead(eid){ try { if (window.fbq && pxId()) fbq("track", "Lead", {content_name:"juego"}, {eventID:String(eid||"")}); } catch {} }
/* ¿El número ya estaba? Solo cuando la base lo niega (permission-denied). Si falló la señal o el servicio, el lead NO se guardó: nunca se dice «ya participó». */
const yaEstaba = e => !!e && e.code==="permission-denied" && !/quota|429|too many/i.test(String(e.message||""));
const NO_GUARDO = "No se pudo guardar por la conexión. Tu regalo sigue apartado: espera un momento y toca el botón otra vez.";
/* Pone al día lo que la base compara al guardar (contador, nombre del link, dueño). true = algo había cambiado y vale la pena reintentar */
function ponerAlDia(J, d){ if (!d) return false; let cambio = false; [["n",0],["pid",""],["socioId",""],["up",""],["tv",false],["by",""],["ref",""]].forEach(([k,v]) => { const x = d[k] ?? v; if (x !== (J[k] ?? v)){ J[k] = x; cambio = true; } }); return cambio; }
async function startJuego(code, avance){
  S.publicGame = true;
  pxInit();
  document.body.className = "jg"; const st = document.createElement("style"); st.textContent = JG_CSS; document.head.appendChild(st);
  document.body.innerHTML = `<div class="jg-pg" id="jg"><div style="display:grid;place-items:center;gap:10px;margin-top:30vh;font:700 20px/1.3 -apple-system,Helvetica,Arial,sans-serif;color:#5b1424"><div style="font-size:72px;animation:jgb 1s ease-in-out infinite">🎁</div>Preparando tu regalo…</div><style>@keyframes jgb{0%,100%{transform:translateY(0) rotate(-6deg)}50%{transform:translateY(-14px) rotate(6deg)}}</style></div>`;
  document.body.insertAdjacentHTML("afterbegin", SVG_RIBBON("l") + SVG_RIBBON("r"));
  const mb = document.createElement("button"); mb.className = "jg-mute"; mb.setAttribute("aria-label", "Música"); const paintMb = () => mb.textContent = jgMuted() ? "🔇" : "🎵"; paintMb();
  mb.onclick = e => { e.stopPropagation(); try { localStorage.setItem("ly-jg-mute", jgMuted() ? "0" : "1"); } catch {} paintMb(); if (jgMuted()) musicStop(); else musicStart(); }; document.body.appendChild(mb);
  const box = document.getElementById("jg"); code = String(code).toUpperCase().replace(/[^A-Z0-9]/g,"");
  let J, P; const padreQ = String(new URLSearchParams(location.search).get("p")||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
  const tmo = (pr, ms) => Promise.race([pr, new Promise((_, rj) => setTimeout(() => rj(new Error("tiempo")), ms))]);
  /* Si el juego ya se leyó y solo falló el programa, el reintento no vuelve a leer el juego. Con "cuota excedida" o "sin permiso" reintentar no sirve y solo gasta lecturas. */
  const leer = async c => { let jd = null; for (let k = 0; k < 4; k++){ try { window.__paso = "juego " + k; if (!jd){ const js = await tmo(S.db.doc("juegos/"+c).get(), 9000); if (!js.exists) return {no:true}; jd = js.data(); } window.__paso = "programa " + k; const ps = await tmo(S.db.doc("programs/"+jd.pid).get(), 9000); window.__paso = "listo"; if (!ps.exists) return {no:true}; return {J:jd, P:ps.data()}; } catch(e){ console.log("juego", e); if (e && /^(resource-exhausted|permission-denied|unauthenticated)$/.test(e.code||"")) break; await new Promise(r => setTimeout(r, 1200*(k+1))); } } return {red:true}; };
  /* Lo que la página ya leyó por REST (más rápido); si no está o falló, se lee con la base como siempre */
  const DG = window.__dg = window.__dg || {}; DG.inicio = Date.now();
  const pre = async c => { const t = Date.now(); try { if (!window.__jgPre || window.__jgPreCode !== c){ DG.rest = "no se usó"; return null; } window.__paso = "rest"; const r = await tmo(window.__jgPre, 8000); DG.rest = (r && r.J && r.P ? "ok " : "vacío ") + (Date.now()-t) + " ms"; return r && r.J && r.P ? {J:r.J, P:r.P} : null; } catch(e){ DG.rest = "falló (" + (e && e.message || e) + ") " + (Date.now()-t) + " ms"; console.log("rest", e); return null; } };
  const demo = code === "PRUEBA" && window.__demo; let rr = demo ? {J:{pid:"prueba", ref:"Tu cliente", n:0, until:0, tipo:window.__demo.tipo, anuncio:!!window.__demoAd, ...(window.__demoSorteo ? {sorteo:window.__demoSorteo} : {}), ...(window.__demoSolo ? {solo:window.__demoSolo} : {}), ...(window.__demoPv ? {pv:window.__demoPv} : {})}, P:window.__demo} : await (async () => { const r1 = await pre(code); if (r1) return r1; const t = Date.now(); const r2 = await leer(code); DG.base = (r2 && r2.J ? "ok " : "falló ") + (Date.now()-t) + " ms"; return r2; })();
  if (demo){ const bar = document.createElement("div"); bar.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:99;background:#14213d;color:#fff;padding:10px 14px;display:flex;gap:10px;align-items:center;justify-content:space-between;font:600 14px Manrope,sans-serif";
    if (window.__demoAd) bar.style.cssText = "position:fixed;right:8px;bottom:8px;z-index:99;opacity:.3;display:flex;gap:6px;font:600 12px Manrope,sans-serif";
    bar.innerHTML = window.__demoAd ? `<span style="display:flex;gap:6px"><button style="font:inherit;padding:6px 10px;border-radius:10px;border:0;background:#14213d;color:#fff" id="dm-re">↻</button><button style="font:inherit;padding:6px 10px;border-radius:10px;border:0;background:#14213d;color:#fff" id="dm-x">←</button></span>` : `<span>👀 Modo prueba: no se guarda nada</span><span style="display:flex;gap:8px"><button style="font:inherit;padding:8px 12px;border-radius:10px;border:0;background:#e2bb4f;color:#14213d" id="dm-re">Otra vez</button><button style="font:inherit;padding:8px 12px;border-radius:10px;border:0;background:#fff;color:#14213d" id="dm-x">← Volver</button></span>`;
    document.body.append(bar); document.getElementById("dm-x").onclick = () => { musicStop(); if (history.state && history.state.demo) history.back(); else location.reload(); }; document.getElementById("dm-re").onclick = () => { musicStop(); startJuego("PRUEBA"); }; } if (rr.no && padreQ && padreQ !== code){ const r2 = await leer(padreQ); if (r2.J){ rr = r2; code = padreQ; } }
  if (rr.red) pxPaso("JuegoError", {motivo:"red"}); else if (!rr.J) pxPaso("JuegoError", {motivo:"no-existe"});
  if (rr.red){ box.innerHTML = `<div class="jg-h">No se pudo cargar</div><p class="jg-p">Revisa tu conexión a internet y vuelve a intentar.</p><button class="jg-btn" onclick="location.reload()">Reintentar</button>`; return; }
  if (!rr.J){ box.innerHTML = `<div class="jg-h">Este link ya no está disponible</div><p class="jg-p">Pídele a quien te lo mandó un link nuevo.</p>`; return; }
  pxPaso("JuegoListo");
  try { if (new URLSearchParams(location.search).get("diag")){ const t0 = window.__t0 || DG.inicio; const d = document.createElement("div"); d.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:99;background:#14213d;color:#fff;font:13px/1.4 -apple-system,Arial;padding:10px 12px;border-radius:12px;white-space:pre-wrap";
    d.textContent = "Diagnóstico de carga\n• Página y programas: " + (DG.inicio - t0) + " ms\n• Lectura rápida: " + (DG.rest||"-") + "\n• Lectura normal: " + (DG.base||"no hizo falta") + "\n• Total hasta la ruleta: " + (Date.now() - t0) + " ms\n• Navegador: " + navigator.userAgent.slice(0,90); setTimeout(() => document.body.append(d), 300); } } catch {}
  J = rr.J; P = conJuego(rr.P, J); if (J.sorteo) P = {...P, musica:false}; if (Array.isArray(J.solo) && J.solo.length){ const keep = (P.prizes||[]).filter((x,i) => J.solo.includes(i)); if (keep.length) P = {...P, prizes:keep}; }
  const key = "ly-jg-" + code; let saved = {}; try { saved = JSON.parse(localStorage.getItem(key) || "{}"); } catch {}
  const prueba = !demo && /[?&]prueba=1/.test(location.search); if (prueba){ const pb = document.createElement("div"); pb.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:99;background:#14213d;color:#fff;padding:8px 12px;text-align:center;font:600 13px Manrope,sans-serif"; pb.textContent = "🧪 Modo prueba: así lo ve un cliente nuevo. No se guarda nada."; document.body.append(pb); }
  if (demo || prueba) saved = {}; const save = () => { if (demo || prueba) return; try { localStorage.setItem(key, JSON.stringify(saved)); } catch {} };
  const prizes = P.prizes || []; const tipo = P.tipo || "ruleta";
  const cuenta = k => { if (demo || prueba || !J.anuncio || saved["c_"+k]) return; saved["c_"+k] = 1; save(); if (k==="jug") pxPaso("Jugo"); try { S.db.doc("juegos/"+code).update({[k]: firebase.firestore.FieldValue.increment(1)}).catch(() => {}); } catch {} };
  cuenta("vis");
  /* Zona aproximada por la conexión a internet (la ciudad que da su conexión; con datos del celular puede salir otra ciudad) */
  if (!demo && !prueba && !saved.geo){ try { const ac = new AbortController(); setTimeout(() => ac.abort(), 4000);
    fetch("https://get.geojs.io/v1/ip/geo.json", {signal: ac.signal}).then(r => r.json()).then(g => { const z = [g.city, g.region_code || g.region].filter(Boolean).join(", ") + (g.country_code && g.country_code !== "US" ? " (" + g.country_code + ")" : ""); if (z){ saved.geo = z.slice(0,50); save(); } }).catch(() => {}); } catch {} }
  const qz = () => [saved.quiz, saved.geo && "📍 " + saved.geo].filter(Boolean).join(" · ").slice(0,120);
  /* "Otra oportunidad": el primer intento no gana (casilla de girar otra vez, caja vacía, tarjeta "sigue participando", el pajarito esquiva) para que quiera seguir jugando */
  const otraVez = P.otraVez !== false && !J.anuncio; const usarOtra = () => otraVez && !saved.otra;
  const OTRA = {n:"¡Otra vez!", w:0, img:"", emo:"🔄", otra:true}; const rueda = otraVez && prizes.length >= 2 ? [...prizes.slice(0,1), OTRA, ...prizes.slice(1)] : prizes; const temaJ = (TEMAS[window.__temaJG] && window.__temaJG) || P.tema; const T = setTema(temaJ), TX = txtDe(P); document.body.classList.toggle("navidad", temaJ==="navidad");
  const bs = document.body.style; [["--b1",T.bg[0]],["--b2",T.bg[1]],["--b3",T.bg[2]],["--g1",T.g[0]],["--g2",T.g[1]],["--g3",T.g[2]],["--g4",T.g[3]],["--ink",T.ink],["--acc",T.acc],["--glow",T.glow]].forEach(([k,v]) => bs.setProperty(k, v));
  document.querySelectorAll(".jg-rib").forEach(r => r.outerHTML = SVG_RIBBON(r.classList.contains("l") ? "l" : "r"));
  const fsrc = J.anuncio ? "" : fondoSrc(P); if (fsrc){ document.body.classList.add("foto"); document.querySelectorAll(".jg-rib").forEach(r => r.remove()); const bg = document.createElement("div"); bg.className = "jg-bgimg"; bg.style.backgroundImage = `linear-gradient(rgba(250,245,238,.75), rgba(250,245,238,.35) 40%, rgba(250,245,238,0) 60%), url("${fsrc}")`; document.body.style.setProperty("--prodimg", `url("${fsrc}")`); document.body.prepend(bg); } const shownName = J.alias || J.ref; const ref = firstName(shownName) ? shownName : "Tu amiga";
  const vence = J.until ? new Intl.DateTimeFormat("es-US",{weekday:"long", day:"numeric", month:"long"}).format(new Date(J.until)) : "";
  const meta = P.meta || {refs:14, cada:4};
  { const go = () => { jgUnlock(); if (P.musica !== false && !saved.done) musicStart(); ["touchend","click","keydown"].forEach(ev => document.removeEventListener(ev, go, true)); };
    ["touchend","click","keydown"].forEach(ev => document.addEventListener(ev, go, true)); }
  if (P.musica === false) mb.remove();
  if (avance){ return showAvance(); }
  if (J.sorteo) return showSorteo();
  if (J.until && J.until < Date.now() && !saved.done){ box.innerHTML = `<div class="jg-top">Juega y gana</div><div class="jg-h">Esta promoción ya terminó</div><p class="jg-p">Pídele a ${esc(ref)} que te mande un link nuevo.</p>`; return; }
  if (saved.done) return showDone();
  if (saved.propio && saved.prize !== undefined) return showPropio();
  if (saved.prize !== undefined) return showForm(saved.prize);
  showIntro();

  /* Portada de los anuncios: la foto completa de los productos con una ruleta pequeña y "¡Quiero jugar!" */
  function showPortada(){ const L = PORTADAS[tipo]; const img = L[(+J.pv||0) % L.length];
    const btn = tipo==="quiz" ? "¡HACER EL TEST!" : tipo==="rasca" ? "¡QUIERO RASPAR!" : "¡QUIERO JUGAR!";
    box.innerHTML = `<style>@keyframes jgpul{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}</style>
      <div style="position:relative;width:min(100%,560px);justify-self:center;border-radius:22px;overflow:hidden;box-shadow:0 14px 34px rgba(0,0,0,.2)">
        <img src="${img}" alt="" style="display:block;width:100%;height:auto">
      </div>
      <p class="jg-p" style="margin:0"><b>¡Totalmente gratis! 🎉</b></p>
      <button class="jg-btn go" id="jg-port" style="animation:jgpul 1.2s ease-in-out infinite">${btn} <span style="font-size:22px">›</span></button>`;
    document.getElementById("jg-port").onclick = () => { saved.portada = 1; save(); window.scrollTo(0,0); showIntro(); }; }

  function showIntro(){
    if (J.anuncio && tipo === "quiz") return showQuiz(0, 0);
    if (J.anuncio && tipo === "rasca") return showRaspa9();
    if (J.anuncio && tipo === "tiro"){ /* anuncio: todo cabe en la pantalla sin bajar */
      box.innerHTML = `<h1 class="jg-h" style="font-size:clamp(24px,7vw,32px);margin:0 40px;line-height:1.1">¡Dispara y gana! 🎯</h1><p class="jg-p" style="margin:0;font-size:15px"><b>Dale al pajarito y el regalo es tuyo.</b> ¡Totalmente gratis!</p>${tiroHtml()}<p class="jg-small" style="margin:0">Un regalo por persona. Solo mayores de 18 años.</p>`;
      bindTiro(); return; }
    if (J.anuncio && tipo === "rasca"){ box.innerHTML = scratchAd() + `<p class="jg-p" style="margin:0"><b>👆 Raspa con tu dedo la parte dorada y descubre tu regalo</b><br>¡Totalmente gratis! 🎉</p><p class="jg-small">Un regalo por persona. Solo mayores de 18 años. Sujeto a disponibilidad en tu zona.</p>`; bindScratch(); return; }
    const n = J.n || 0;
    box.innerHTML = `<div class="jg-giftdec">${SVG_GIFT(86)}</div><div class="jg-crownrow"><i></i>${SVG_CROWN}<i></i></div>${J.anuncio ? (J.img && tipo==="ruleta" ? `<img src="${J.img}" alt="" style="width:min(100%,420px);max-height:26vh;object-fit:cover;border-radius:18px;justify-self:center;box-shadow:0 6px 18px rgba(0,0,0,.15)">` : "") + nameHtml(TI(tipo).corto) + `<div class="jg-pill">${tipo==="ruleta" ? "¡Te ganaste un giro! 🎁" : "¡Te ganaste una oportunidad! 🎁"}</div>` : `<div class="jg-top">${esc(TX.top)}</div>
      ${nameHtml(ref)}<div class="jg-pill">${esc(TX.pill)}</div>`}
      <p class="jg-p"><b>${esc(TX.sub)}</b><br>¡Totalmente gratis! 🎉</p>
      ${tipo==="rasca" ? scratchHtml() + `<div class="jg-rprods" aria-hidden="true"></div>` : tipo==="tiro" ? tiroHtml() : tipo==="pinata" ? pinataHtml() : tipo==="quiz" || tipo==="precio" || tipo==="puzzle" ? `<div class="jg-gifts">${prizes.map(p=>`<div class="jg-gift">${p.img?`<img src="${p.img}" alt="">`:`<span class="ph">🎁</span>`}${esc(p.n)}</div>`).join("")}</div>` + (tipo==="precio" ? precioHtml() : "") : tipo==="caja" ? `<div class="jg-boxes">${[0,1,2].map(i=>`<button class="jg-box" data-box="${i}" aria-label="Caja ${i+1}">🎁</button>`).join("")}</div>
        ${prizes.some(p=>p.img) ? "" : `<div class="jg-gifts">${prizes.map(p=>`<div class="jg-gift">${p.img?`<img src="${p.img}" alt="">`:`<span class="ph">🎁</span>`}${esc(p.n)}</div>`).join("")}</div>`}` : wheelSvg(rueda)}
      <div class="jg-chips col">${vence?`<span class="jg-chip">${SVG_CAL}<span>Válido hasta el ${esc(vence)}</span></span>`:""}${n>=2&&!J.anuncio?`<span class="jg-chip">${SVG_PPL}<span>${n} amigas de ${esc(ref)} ya participaron</span></span>`:""}</div>
      ${tipo==="caja" || tipo==="rasca" || tipo==="precio" || tipo==="tiro" || tipo==="pinata" ? "" : `<button class="jg-btn go" id="jg-spin">${esc(TX.btn||"¡GIRAR!")} <span style="font-size:22px">›</span></button>`}
      ${fsrc ? `<div class="jg-prods" aria-hidden="true"></div>` : ""}
      <p class="jg-small">Un regalo por persona. Solo mayores de 18 años. Sujeto a disponibilidad en tu zona.</p>`;
    const sh = document.getElementById("jg-show"); if (sh && sh.scrollWidth > sh.clientWidth + 10){ let dir = 1; const iv = setInterval(() => { if (!document.body.contains(sh)) return clearInterval(iv); const max = sh.scrollWidth - sh.clientWidth; if (sh.scrollLeft >= max - 4) dir = -1; else if (sh.scrollLeft <= 4) dir = 1; sh.scrollBy({left: dir * sh.clientWidth * 0.5, behavior:"smooth"}); }, 2200); sh.addEventListener("touchstart", () => clearInterval(iv), {once:true}); }
    if (tipo==="caja") box.querySelectorAll("[data-box]").forEach(b => b.onclick = () => openBox(b));
    else if (tipo==="rasca") bindScratch();
    else if (tipo==="quiz") document.getElementById("jg-spin").onclick = () => showQuiz(0, 0);
    else if (tipo==="tiro") bindTiro();
    else if (tipo==="pinata") bindPinata();
    else if (tipo==="puzzle") document.getElementById("jg-spin").onclick = () => showPuzzle();
    else if (tipo==="precio") box.querySelectorAll("[data-pr]").forEach(b => b.onclick = () => adivino(+b.dataset.pr));
    else { document.getElementById("jg-spin").onclick = spin; const wr = box.querySelector(".jg-wrap"); if (wr){ wr.style.cursor = "pointer"; wr.onclick = () => { const b = document.getElementById("jg-spin"); if (b && !b.disabled) spin(); }; } }
  }
  function won(i){ saved.prize = i; save(); cuenta("jug"); setTimeout(() => { confetti(); jgFanfare(); showForm(i, true); if (jgMus) setTimeout(() => { try { jgMus.out.gain.setTargetAtTime(0.05, jgAudio.currentTime, 0.4); } catch {} }, 3500); }, 450); }
  function spin(){
    const btn = document.getElementById("jg-spin"); btn.disabled = true; btn.textContent = "Girando…";
    const otra = usarOtra() && rueda !== prizes; const i = pickPrize(prizes), ri = otra ? 1 : rueda.indexOf(prizes[i]), n = rueda.length, a = 360/n; const want = ((360 - (ri*a + a/2)) + (Math.random()-.5)*a*0.6 + 720) % 360;
    const g = document.getElementById("jg-wheel"); const rot0 = +g.dataset.rot || 0, target = rot0 + 360*6 + ((want - rot0 % 360) + 360) % 360; const T = 5200, t0 = performance.now(); let lastSeg = Math.floor(rot0 / Math.min(a, 30));
    jgCtx(); if (jgMus) try { jgMus.out.gain.setTargetAtTime(0.012, jgAudio.currentTime, 0.1); } catch {}
    (function f(t){ const k = Math.min(1, (t-t0)/T), e = 1 - Math.pow(1-k, 4), ang = rot0 + (target-rot0)*e; g.style.transform = `rotate(${ang}deg)`;
      const seg = Math.floor(ang / Math.min(a, 30)); if (seg !== lastSeg){ lastSeg = seg; jgTick(); }
      if (k < 1) requestAnimationFrame(f); else if (otra){ saved.otra = true; save(); g.dataset.rot = target; otraMsg("🔄 ¡Casi! Te ganaste <b>otro giro</b>", () => { btn.disabled = false; btn.innerHTML = "¡GIRAR OTRA VEZ! ›"; }); } else won(i); })(t0);
  }
  function openBox(b){ if (box.dataset.busy || b.disabled) return; box.dataset.busy = "1"; b.classList.add("shake"); jgTick(300,0.4,0.05); const i = pickPrize(prizes);
    if (usarOtra()){ setTimeout(() => { b.classList.remove("shake"); b.textContent = "💨"; b.disabled = true; b.style.opacity = ".5"; saved.otra = true; save(); otraMsg("💨 ¡Esta caja estaba vacía! <b>Escoge otra</b>", () => { delete box.dataset.busy; }); }, 1300); return; }
    setTimeout(() => { b.textContent = "✨"; won(i); }, 1300); }
  /* Aviso de "otra oportunidad" encima del juego */
  function otraMsg(html, after){ const d = document.createElement("div"); d.style.cssText = "position:fixed;left:50%;top:40%;transform:translate(-50%,-50%) scale(.8);z-index:60;background:#fff;border:3px solid #e2bb4f;border-radius:20px;padding:18px 22px;text-align:center;font:700 20px Manrope,sans-serif;color:#14213d;box-shadow:0 14px 40px rgba(0,0,0,.25);transition:transform .25s;max-width:86vw";
    d.innerHTML = html + `<div style="font-size:14px;font-weight:600;color:#666;margin-top:6px">¡Sigue participando!</div>`; document.body.append(d); jgTick(520,.3,.06); setTimeout(() => jgTick(700,.3,.06), 140); requestAnimationFrame(() => d.style.transform = "translate(-50%,-50%) scale(1)");
    setTimeout(() => { d.remove(); after && after(); }, 1900); }
  /* ===== Rasca y gana ===== */
  function rascaOtra(){ return tipo==="rasca" && usarOtra(); }
  /* Raspa y gana de los anuncios: 9 casillas, 3 iguales gana. Orden: regalo, "olla de presión" (para emocionar), regalo, regalo → gana a la 4ª casilla */
  function showRaspa9(){ if (saved.pend === undefined){ saved.pend = pickPrize(prizes); save(); } const i = saved.pend, p = prizes[i] || {n:"Un regalo"};
    const todos = (rr.P && rr.P.prizes) || prizes; const t = todos.find(x => x && x.n !== p.n && /olla/i.test(x.n||"")) || todos.find(x => x && x.n && x.n !== p.n) || {n:"Olla de presión", emo:"🍲"};
    const otros = todos.filter(x => x && x.n && x.n !== p.n && x.n !== t.n); const relleno = [t, otros[0] || t, t, otros[1] || otros[0] || t, t];
    const cel = x => `<div class="jg-r9c">${x.img ? `<img src="${x.img}" alt="">` : `<span class="e">${x.emo || "🎁"}</span>`}<b>${esc(x.n)}</b></div>`;
    box.innerHTML = `<div class="jg-r9top"><img src="${J.img || PORTADAS.rasca[0]}" alt=""></div>
      <div class="jg-r9"><div class="jg-r9t">¡Raspa y encuentra <b>3 iguales</b>! 🎁</div><div class="jg-r9g" id="jg-r9g">${[0,1,2,3,4,5,6,7,8].map(k => `<div class="jg-r9s" data-k="${k}"></div>`).join("")}<canvas id="jg-r9cv" width="600" height="600" aria-label="Raspa aquí"></canvas><div class="jg-coin jg-coin9" aria-hidden="true">🪙</div></div></div>
      <p class="jg-p" style="margin:0"><b>👆 Raspa las casillas con tu dedo</b><br>¡Totalmente gratis! 🎉</p><p class="jg-small">Un regalo por persona. Solo mayores de 18 años. Sujeto a disponibilidad en tu zona.</p>`;
    const cv = document.getElementById("jg-r9cv"), x = cv.getContext("2d"), W = 600, C = 200, G = 8; const slots = [...document.querySelectorAll(".jg-r9s")];
    const rect = k => [ (k%3)*C + G, Math.floor(k/3)*C + G, C - 2*G, C - 2*G ];
    const pint = () => { for (let k = 0; k < 9; k++){ const [a,b,w,h] = rect(k); const g = x.createLinearGradient(a,b,a+w,b+h); g.addColorStop(0,"#b8862b"); g.addColorStop(.35,"#f7dc8a"); g.addColorStop(.6,"#d9a93f"); g.addColorStop(1,"#f3d27a"); x.fillStyle = g; x.beginPath(); x.roundRect ? x.roundRect(a,b,w,h,22) : x.rect(a,b,w,h); x.fill();
        x.fillStyle = "rgba(255,255,255,.5)"; for (let n = 0; n < 40; n++) x.fillRect(a + Math.random()*w, b + Math.random()*h, 2, 2); x.fillStyle = "#7a0a14"; x.font = "900 70px Manrope, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("?", a + w/2, b + h/2 + 4); } };
    pint(); x.globalCompositeOperation = "destination-out";
    const orden = [p, t]; let n = 0, ganados = 0, fin = false; const asig = {}, vis = {};
    const toca = k => { if (asig[k] !== undefined || fin) return; const it = orden[n] || p; asig[k] = it === p; n++; slots[k].innerHTML = cel(it); };
    const revela = k => { if (vis[k]) return; vis[k] = 1; const [a,b,w,h] = rect(k); x.fillRect(a-1,b-1,w+2,h+2); slots[k].classList.add("ok"); jgTick(650, .2, .05);
      if (asig[k]){ ganados++; if (ganados >= 3){ fin = true; slots.forEach((s,j) => { if (asig[j]) s.classList.add("win"); }); setTimeout(() => won(i), 1700); } } };
    const pt = e => { const r = cv.getBoundingClientRect(), q = e.touches ? e.touches[0] : e; return [(q.clientX - r.left) * W / r.width, (q.clientY - r.top) * W / r.height]; };
    let down = false, last = null, m = 0;
    const mide = () => { const d = x.getImageData(0,0,W,W).data; for (let k = 0; k < 9; k++){ if (vis[k]) continue; const [a,b,w,h] = rect(k); let c = 0, tt = 0; for (let yy = b; yy < b+h; yy += 8) for (let xx = a; xx < a+w; xx += 8){ tt++; if (d[(yy*W + xx)*4 + 3] < 40) c++; } const rz = c/tt; if (asig[k] === undefined && rz > 0.08) toca(k); if (asig[k] !== undefined && rz > 0.35) revela(k); } };
    const draw = e => { if (!down || fin) return; e.preventDefault(); const [a,b] = pt(e); 
      x.lineWidth = 56; x.lineCap = "round"; x.beginPath(); if (last) x.moveTo(last[0], last[1]); else x.moveTo(a, b); x.lineTo(a+0.1, b); x.stroke(); last = [a,b]; if (++m % 3 === 0){ jgTick(500 + Math.random()*300, 0.12, 0.03); mide(); } };
    cv.addEventListener("pointerdown", e => { down = true; last = null; jgCtx(); const cn = document.querySelector(".jg-coin9"); if (cn) cn.style.opacity = "0"; draw(e); }); cv.addEventListener("pointermove", draw);
    ["pointerup","pointerleave","pointercancel"].forEach(ev => cv.addEventListener(ev, () => { down = false; last = null; mide(); })); cv.addEventListener("touchmove", e => e.preventDefault(), {passive:false}); }
  /* Raspa y gana de los anuncios: se raspa directo sobre el diseño del anuncio */
  function scratchAd(){ if (saved.pend === undefined){ saved.pend = pickPrize(prizes); save(); } const p = prizes[saved.pend] || {n:"Un regalo"};
    return `<div class="jg-radw" id="jg-scr"><img src="${J.img || PORTADAS.rasca[0]}" alt=""><div class="jg-rad jg-rad2"><div class="under"><div style="display:flex;align-items:center;gap:8px;justify-content:center">${p.img?`<img src="${p.img}" alt="">`:`<span style="font-size:clamp(24px,7vw,40px)">🎁</span>`}<div class="pn">${esc(p.n)}</div></div></div><canvas id="jg-cv" width="600" height="273" data-src="${PORTADAS.rasca[0]}" data-box="305,1055,545,195,1199" aria-label="Raspa aquí"></canvas></div><div class="jg-coin jg-coin2" aria-hidden="true">🪙</div></div>`; }
  function scratchHtml(){ if (saved.pend === undefined){ saved.pend = pickPrize(prizes); save(); } const p = prizes[saved.pend] || {n:"Un regalo"};
    return `<div class="jg-scrw" id="jg-scr"><div class="jg-bow">${SVG_GIFT(58)}</div><span class="jg-rlab">¡Raspa aquí! ↓</span><div class="jg-scr"><div class="under">${rascaOtra() ? `<div><div style="font-size:54px">🍀</div><div class="pn">¡Sigue participando!</div><div style="font-size:13px;color:#555">Tienes otra tarjeta</div></div>` : `<div>${p.img?`<img src="${p.img}" alt="">`:`<div style="font-size:64px">🎁</div>`}<div class="pn">${esc(p.n)}</div></div>`}</div><canvas id="jg-cv" width="600" height="400" aria-label="Raspa aquí"></canvas></div><div class="jg-coin" aria-hidden="true">🪙</div></div><p class="jg-small" style="margin-top:0">👆 Pasa tu dedo sobre la tarjeta para raspar</p>`; }
  function bindScratch(){ const cv = document.getElementById("jg-cv"); if (!cv) return; const x = cv.getContext("2d"); const W = cv.width, H = cv.height;
    if (cv.dataset.src){ const [sx,sy,sw,sh,iw] = cv.dataset.box.split(",").map(Number); x.fillStyle = "#e7b94a"; x.fillRect(0,0,W,H); const im = new Image(); im.onload = () => { const k = im.naturalWidth / iw; x.save(); x.globalCompositeOperation = "destination-over"; x.restore(); const op = x.globalCompositeOperation; x.globalCompositeOperation = "source-atop"; x.drawImage(im, sx*k, sy*k, sw*k, sh*k, 0, 0, W, H); x.textAlign = "center"; x.fillStyle = "#7a0a14"; x.font = "900 64px Manrope, sans-serif"; x.fillText("RASPA AQUÍ", W/2, H/2 + 4); x.font = "700 30px Manrope, sans-serif"; x.fillText("y descubre tu regalo 🎁", W/2, H/2 + 50); x.globalCompositeOperation = op; }; im.src = cv.dataset.src; }
    else { const g = x.createLinearGradient(0,0,W,H); g.addColorStop(0,"#b9bec6"); g.addColorStop(.35,"#eef0f3"); g.addColorStop(.55,"#c3c8cf"); g.addColorStop(.8,"#f4f5f7"); g.addColorStop(1,"#9aa0a8"); x.fillStyle = g; x.fillRect(0,0,W,H);
    for (let k=0;k<900;k++){ x.fillStyle = Math.random()<.5 ? "rgba(255,255,255,.55)" : "rgba(110,115,125,.25)"; x.fillRect(Math.random()*W, Math.random()*H, 2, 2); }
    x.fillStyle = "rgba(255,255,255,.9)"; for (let k=0;k<26;k++){ const a = Math.random()*W, b = Math.random()*H, r = 3+Math.random()*5; x.beginPath(); x.moveTo(a-r,b); x.lineTo(a,b-r*.25); x.lineTo(a+r,b); x.lineTo(a,b+r*.25); x.fill(); x.beginPath(); x.moveTo(a,b-r); x.lineTo(a+r*.25,b); x.lineTo(a,b+r); x.lineTo(a-r*.25,b); x.fill(); }
    x.textAlign = "center"; x.fillStyle = "#6b7079"; x.font = "900 54px Manrope, sans-serif"; x.fillText("RASPA AQUÍ", W/2, H/2 + 2); x.fillStyle = "#b3121f"; x.font = "700 28px Manrope, sans-serif"; x.fillText(H < 350 ? "y descubre tu regalo" : "🎁 y descubre tu regalo 🎁", W/2, H/2 + 46);
     }
    x.globalCompositeOperation = "destination-out"; let down = false, n = 0, fin = false, last = null;
    const pt = e => { const r = cv.getBoundingClientRect(); const t = e.touches ? e.touches[0] : e; return [(t.clientX - r.left) * W / r.width, (t.clientY - r.top) * H / r.height]; };
    const draw = e => { if (!down || fin) return; e.preventDefault(); const [a,b] = pt(e); x.lineWidth = 70; x.lineCap = "round"; x.beginPath(); if (last) x.moveTo(last[0], last[1]); else x.moveTo(a, b); x.lineTo(a+0.1, b); x.stroke(); last = [a,b];
      if (++n % 8 === 0){ jgTick(500 + Math.random()*300, 0.15, 0.03); const d = x.getImageData(0,0,W,H).data; let c = 0, tt = 0; for (let k = 3; k < d.length; k += 64){ tt++; if (d[k] < 40) c++; } if (c/tt > 0.5) acabar(); } };
    const acabar = () => { if (fin) return; fin = true; cv.style.transition = "opacity .5s"; cv.style.opacity = "0"; const i = saved.pend;
      if (rascaOtra()){ saved.otra = true; save(); setTimeout(() => otraMsg("🍀 ¡Esta no tenía premio! <b>Raspa otra tarjeta</b>", () => { const w = document.getElementById("jg-scr"); if (w){ w.outerHTML = scratchHtml(); bindScratch(); } }), 600); return; }
      setTimeout(() => won(i), 500); };
    cv.addEventListener("pointerdown", e => { down = true; last = null; jgCtx(); const cn = cv.parentNode.parentNode.querySelector(".jg-coin"); if (cn) cn.style.opacity = "0"; draw(e); }); cv.addEventListener("pointermove", draw); ["pointerup","pointerleave","pointercancel"].forEach(ev => cv.addEventListener(ev, () => { down = false; last = null; }));
    cv.addEventListener("touchmove", e => e.preventDefault(), {passive:false}); }
  /* Después del test o del precio: se raspa el regalo */
  function showScratch(titulo, extra){ box.innerHTML = `<div class="jg-top">${titulo}</div>${extra||""}${J.anuncio ? scratchAd() : `<h1 class="jg-h" style="font-size:30px">¡Ganaste un regalo!</h1>` + scratchHtml()}`; bindScratch(); }
  /* ===== Test cocina sana ===== */
  function showQuiz(k, pts){ const QZ = J.anuncio ? [QUIZ[0], QUIZ[2], QUIZ[4]] : QUIZ; const Q = QZ[k]; if (!Q){ const nv = quizNivel(J.anuncio ? Math.round(pts*5/3) : pts); saved.quiz = `Test: ${nv.k} (${pts} pts)`; save();
      return showScratch("Tu resultado", `<div class="jg-res"><div class="big">${nv.e}</div><h3 style="margin:4px 0">${esc(nv.t)}</h3><p style="margin:0;color:#555">${esc(nv.c)}</p></div>${J.anuncio ? `<h2 class="jg-h" style="font-size:26px;margin:6px 0 0">¡Felicitaciones por completar tu test! 🎉</h2><p class="jg-p" style="margin:0"><b>Raspa aquí y descubre tu regalo 👇</b></p>` : `<p class="jg-p">Por completar el test, ${esc(ref)} te regala…</p>`}`); }
    box.innerHTML = `${k===0 && J.anuncio ? `<img src="${J.img || PORTADAS.quiz[(+J.pv||0) % PORTADAS.quiz.length]}" alt="" style="width:min(100%,420px);max-height:30vh;object-fit:cover;object-position:top;border-radius:18px;justify-self:center;box-shadow:0 8px 20px rgba(0,0,0,.15)"><p class="jg-p" style="margin:0 0 4px;padding:0 44px"><b>Responde 3 preguntas rápidas y gana un regalo.</b><br>¡Totalmente gratis! 🎉</p>` : ""}<div class="jg-top">Test de cocina sana · ${k+1} de ${QZ.length}</div><div class="jg-qbar"><i style="width:${k*100/QZ.length}%"></i></div><h2 class="jg-h" style="font-size:24px;line-height:1.25">${esc(Q.q)}</h2><div class="jg-q">${Q.o.map(([t,v],i)=>`<button data-qa="${v}">${esc(t)}</button>`).join("")}</div>`;
    box.querySelectorAll("[data-qa]").forEach(b => b.onclick = () => { jgTick(700, .2, .04); showQuiz(k+1, pts + (+b.dataset.qa||0)); }); }
  /* ===== Adivina el precio ===== */
  function precioHtml(){ const pr = P.precio || {}; if (!saved.opc){ saved.opc = precioOpc(+pr.v||100); save(); }
    return `<div class="jg-res"><div style="font-weight:800;font-size:18px">${esc(pr.n||"Producto Royal Prestige")}</div>${pr.img?`<img src="${pr.img}" alt="" style="width:60%;max-width:200px;aspect-ratio:1;object-fit:cover;border-radius:14px;margin:8px auto;display:block">`:`<div style="font-size:64px">🍳</div>`}<p style="margin:0;color:#555">¿Cuánto crees que cuesta?</p></div><div class="jg-q">${saved.opc.map(v=>`<button data-pr="${v}" style="text-align:center;font-size:22px">$${v.toLocaleString("en-US")}</button>`).join("")}</div>`; }
  function adivino(v){ const real = +(P.precio?.v)||0, ok = v === real; saved.quiz = `Precio: ${ok?"adivinó":"dijo $"+v}`; save(); if (ok){ confetti(); jgFanfare(); }
    showScratch(ok ? "🎯 ¡Adivinaste!" : "¡Casi!", `<div class="jg-res"><p style="margin:0">${ok?"¡Ese es el precio!":"El precio real es"} <b style="font-size:22px">$${real.toLocaleString("en-US")}</b></p><p style="margin:4px 0 0;color:#555">${ok?"Eres toda una experta 😉":"Pero igual te ganaste un regalo 😉"}</p></div>`); }
  /* ===== Tiro al regalo: un pajarito vuela por el cielo llevando el regalo colgado; si la estrella le pega, el regalo cae a la canasta ===== */
  function tiroHtml(){ if (saved.pend === undefined){ saved.pend = pickPrize(prizes); save(); } const p = prizes[saved.pend] || {n:"Regalo"};
    return `<style>@keyframes trnube{from{transform:translateX(-120px)}to{transform:translateX(480px)}}@keyframes tral{0%,100%{transform:scaleY(1)}50%{transform:scaleY(.8)}}</style>
      <div id="tr" style="position:relative;width:${J.anuncio ? "min(100%,360px,calc((100svh - 265px) * .75))" : "min(100%,360px,48vh)"};aspect-ratio:3/4;margin:6px auto;border-radius:18px;overflow:hidden;background:url(&quot;${J.anuncio ? (J.img || "fondo-ave-ad.jpg?v=2") : "fondo-ave.jpg?v=1"}&quot;) center/100% 100% no-repeat,#f7efe0;border:3px solid #e2bb4f;touch-action:manipulation;cursor:pointer;user-select:none">
      ${[[30,18,0],[95,14,-6],[160,16,-12]].map(([t,sz,d])=>`<div style="position:absolute;top:${t}px;left:0;font-size:${sz}px;opacity:.85;animation:trnube ${14+Math.abs(d)}s linear ${d}s infinite">✨</div>`).join("")}
      <div id="tr-g" style="position:absolute;top:0;left:0;width:80px;height:142px;will-change:transform">
        <img id="tr-b" src="ave.png?v=1" alt="" style="position:absolute;left:-52px;top:0;width:104px;height:auto;transform-origin:94px 47px;filter:drop-shadow(0 4px 6px rgba(120,80,0,.35))">
        <div id="tr-cu" style="position:absolute;left:39px;top:46px;width:2px;height:40px;background:linear-gradient(#e2bb4f,#b8861b)"></div>
        <div id="tr-r" style="position:absolute;left:12px;top:84px;width:56px;height:56px;border-radius:12px;background:#fff;border:3px solid #e2bb4f;display:grid;place-items:center;overflow:hidden;box-shadow:0 4px 10px rgba(0,0,0,.15)">${p.img && !J.anuncio?`<img src="${p.img}" alt="" style="width:100%;height:100%;object-fit:cover">`:`<span style="font-size:32px">🎁</span>`}</div></div>
      <div id="tr-shot" style="position:absolute;left:50%;bottom:30%;font-size:28px;transform:translateX(-50%);opacity:0">⭐</div>
      <div id="tr-msg" style="position:absolute;left:0;right:0;top:48%;text-align:center;font:800 26px Manrope,sans-serif;color:#b3261e;opacity:0;transition:opacity .2s;text-shadow:0 2px 0 #fff"></div>
            </div>
      <button class="jg-btn go" id="tr-go"${J.anuncio ? ' style="margin:4px auto 0"' : ""}>¡DISPARAR! ⭐</button><p class="jg-small" style="margin-top:0${J.anuncio ? ";display:none" : ""}" id="tr-int">El pajarito lleva tu ${J.anuncio ? "regalo" : esc(p.n)}: lánzale una estrella y si le das, cae en la canasta.</p>`; }
  function bindTiro(){ const cont = document.getElementById("tr"), g = document.getElementById("tr-g"), bird = document.getElementById("tr-b"); if (!cont) return; const i = saved.pend;
    let x = 46, y = 14, dir = 1, last = performance.now(), t0 = last, vel = Math.max(300, cont.clientWidth * 1.05), busy = false, fin = false, intentos = 0, apunta = false;
    (function mv(t){ if (!document.body.contains(g) || fin) return; const dt = Math.min(.05, (t-last)/1000); last = t; const max = cont.clientWidth - g.offsetWidth - 46;
      if (apunta){ const tx = cont.clientWidth/2 - g.offsetWidth/2; x += (tx - x) * Math.min(1, dt*14); } else { x += dir*vel*dt; if (x >= max){ x = max; dir = -1; } else if (x <= 46){ x = 46; dir = 1; } }
      y = 14 + Math.sin((t-t0)/260)*12; g.style.transform = `translate(${x}px,${y}px)`; bird.style.transform = `scaleX(${dir>0?1:-1}) rotate(${Math.sin((t-t0)/90)*4}deg)`; requestAnimationFrame(mv); })(last);
    const msg = (tx, c) => { const m = document.getElementById("tr-msg"); m.textContent = tx; m.style.color = c; m.style.opacity = 1; setTimeout(() => { if (m) m.style.opacity = 0; }, 750); };
    const tirar = () => { if (busy || fin) return; busy = true; intentos++; if (intentos >= 2 || J.anuncio) apunta = true; /* anuncios de Meta: le da al primer intento */ jgCtx(); jgTick(900,.25,.05); const sh = document.getElementById("tr-shot"), H = cont.clientHeight;
      const top = y + 112, F = 500; /* centro del regalo */
      sh.getAnimations().forEach(a => a.cancel()); sh.animate([{bottom:(H*0.30)+"px", opacity:1, transform:"translateX(-50%) rotate(0)"}, {bottom:(H-top-14)+"px", opacity:1, transform:"translateX(-50%) rotate(360deg)"}], {duration:F, easing:"linear", fill:"forwards"});
      setTimeout(() => { const gc = x + g.offsetWidth/2, cx = cont.clientWidth/2; sh.getAnimations().forEach(an => an.cancel()); sh.style.opacity = 0;
        if (apunta) { const tx = cx - g.offsetWidth/2; x = tx; } const gc2 = x + g.offsetWidth/2;
        if (!apunta && Math.abs(gc - cx) <= 32 && usarOtra()){ saved.otra = true; save(); msg("¡Lo esquivó! 🕊️💨", "#b3261e"); g.animate([{transform:`translate(${x}px,${y}px)`},{transform:`translate(${x}px,${y-40}px)`},{transform:`translate(${x}px,${y}px)`}], {duration:450});
          document.getElementById("tr-int").textContent = "¡Casi! El pajarito lo esquivó. Inténtalo otra vez."; setTimeout(() => busy = false, 450); return; }
        if (apunta || Math.abs(gc2 - cx) <= 32){ fin = true; msg("¡LE DISTE! 🎉", "#1f7a3a"); jgFanfare && jgFanfare(); const r = document.getElementById("tr-r"), cu = document.getElementById("tr-cu");
          const rr = r.getBoundingClientRect(), cr = cont.getBoundingClientRect(); const box2 = r.cloneNode(true); box2.style.cssText += `;position:absolute;left:${rr.left-cr.left}px;top:${rr.top-cr.top}px;margin:0;z-index:5`; cont.append(box2); r.style.visibility = "hidden"; cu.style.visibility = "hidden";
          g.animate([{transform:`translate(${x}px,${y}px)`},{transform:`translate(${x + dir*160}px,${y-160}px)`}], {duration:900, easing:"ease-in", fill:"forwards"});
          box2.animate([{transform:"translate(0,0) rotate(0)"},{transform:`translate(${cont.clientWidth/2-28-(rr.left-cr.left)}px,${H*0.70-(rr.top-cr.top)}px) rotate(540deg) scale(.8)`}], {duration:900, easing:"cubic-bezier(.5,0,.9,.6)", fill:"forwards"});
          saved.quiz = `Tiro: le dio ${intentos===1?"al primer intento":"en el intento "+intentos}`; save(); setTimeout(() => won(i), 1100); }
        else { msg(["¡Uy, casi!","¡Fallaste!","¡Otra vez!"][intentos%3], "#b3261e"); vel = Math.max(210, vel*0.93);
          document.getElementById("tr-int").textContent = `Intento ${intentos}. ¡Sigue intentando, tú puedes!`; setTimeout(() => busy = false, 350); } }, F); };
    document.getElementById("tr-go").onclick = tirar; cont.onclick = tirar; }
  /* ===== La piñata: se balancea colgada de una cuerda; hay que pegarle 3 veces cuando pasa por el centro ===== */
  function pinataHtml(){ if (saved.pend === undefined){ saved.pend = pickPrize(prizes); save(); }
    return `<style>@keyframes pnfall{from{transform:translate(0,0) rotate(0)}to{transform:translate(var(--dx),420px) rotate(var(--r))}}</style>
      <div id="pn" style="position:relative;width:100%;max-width:360px;height:min(60vh,440px);margin:6px auto;border-radius:18px;overflow:hidden;background:radial-gradient(circle at 50% 0,#fff6d8,#ffd9b0 45%,#f7b5c4);border:3px solid #e2bb4f;touch-action:manipulation;cursor:pointer;user-select:none">
      <div style="position:absolute;top:0;left:0;right:0;height:26px;background:repeating-linear-gradient(90deg,#e94f64 0 22px,#ffcf33 22px 44px,#33b5e5 44px 66px,#7ac74f 66px 88px);clip-path:polygon(0 0,100% 0,100% 40%,95% 100%,90% 40%,85% 100%,80% 40%,75% 100%,70% 40%,65% 100%,60% 40%,55% 100%,50% 40%,45% 100%,40% 40%,35% 100%,30% 40%,25% 100%,20% 40%,15% 100%,10% 40%,5% 100%,0 40%)"></div>
      <div id="pn-arm" style="position:absolute;left:50%;top:0;width:0;height:0;transform-origin:0 0">
        <div style="position:absolute;left:-1px;top:0;width:2px;height:110px;background:#6b4b1f"></div>
        <div id="pn-p" style="position:absolute;left:-55px;top:100px;width:110px;text-align:center;font-size:96px;line-height:1">🪅</div></div>
      <div id="pn-msg" style="position:absolute;left:0;right:0;top:56%;text-align:center;font:900 30px Manrope,sans-serif;color:#b3261e;opacity:0;transition:opacity .15s;text-shadow:0 2px 0 #fff"></div>
      <div id="pn-hits" style="position:absolute;right:10px;bottom:10px;font:800 15px Manrope,sans-serif;color:#14213d;background:#fff;border-radius:99px;padding:6px 10px">Golpes: 0 / 3</div>
      <div id="pn-palo" style="position:absolute;left:50%;bottom:-6px;width:14px;height:260px;margin-left:-7px;border-radius:8px;background:linear-gradient(90deg,#c48a3a,#e6b066,#a8742c);transform-origin:50% 100%;transform:rotate(32deg);box-shadow:0 2px 6px rgba(0,0,0,.25)"></div>
      <div id="pn-pow" style="position:absolute;left:50%;top:0;font-size:46px;transform:translate(-50%,-50%) scale(0);pointer-events:none;transition:transform .12s">💥</div></div>
      <button class="jg-btn go" id="pn-go">¡DALE! 🪅</button><p class="jg-small" style="margin-top:0" id="pn-int">Toca cuando la piñata pase por el centro. Con 3 golpes se rompe.</p>`; }
  function bindPinata(){ const cont = document.getElementById("pn"), arm = document.getElementById("pn-arm"), pin = document.getElementById("pn-p"), palo = document.getElementById("pn-palo"); if (!cont) return; const i = saved.pend;
    let ang = 0, t0 = performance.now(), w = 2.6, A = 42, golpes = 0, busy = false, fin = false, fase = 0, last = t0;
    (function mv(t){ if (!document.body.contains(arm) || fin) return; fase += (t-last)/1000 * w; last = t; ang = A*Math.sin(fase); arm.style.transform = `rotate(${ang}deg)`; requestAnimationFrame(mv); })(t0);
    const msg = (tx, c) => { const m = document.getElementById("pn-msg"); m.textContent = tx; m.style.color = c; m.style.opacity = 1; setTimeout(() => { if (m) m.style.opacity = 0; }, 600); };
    const dulces = (n, desde) => { const r = cont.getBoundingClientRect(); for (let k = 0; k < n; k++){ const d = document.createElement("div"); d.textContent = ["🍬","🍭","🍫","🎊","⭐","🍬"][k%6];
        d.style.cssText = `position:absolute;left:${desde.x}px;top:${desde.y}px;font-size:${20+Math.random()*14}px;--dx:${(Math.random()-.5)*260}px;--r:${(Math.random()-.5)*720}deg;animation:pnfall ${0.9+Math.random()*0.7}s cubic-bezier(.3,-.4,.8,.6) forwards;pointer-events:none`; cont.append(d); setTimeout(() => d.remove(), 1800); } };
    const pos = () => { const r = pin.getBoundingClientRect(), c = cont.getBoundingClientRect(); return {x:r.left-c.left+r.width/2, y:r.top-c.top+r.height/2}; };
    /* el palo mide lo justo para llegar a la piñata cuando pasa por el centro */
    const ajustarPalo = () => { const p = pos(); palo.style.height = Math.max(160, cont.clientHeight - p.y + 6) + "px"; }; setTimeout(ajustarPalo, 60);
    const pow = document.getElementById("pn-pow");
    const pegar = () => { if (busy || fin) return; busy = true; jgCtx(); const p0 = pos(), cx = cont.clientWidth/2, pega = Math.abs(p0.x - cx) <= 52; /* se decide en el momento del toque */
      palo.animate([{transform:"rotate(32deg)"},{transform:"rotate(0deg)", offset:.45},{transform:"rotate(0deg)", offset:.6},{transform:"rotate(32deg)"}], {duration:320, easing:"ease-out"});
      setTimeout(() => { const p = pega ? pos() : p0;
        if (pega){ pow.style.top = p.y + "px"; pow.style.left = cx + "px"; pow.style.transform = "translate(-50%,-50%) scale(1)"; setTimeout(() => pow.style.transform = "translate(-50%,-50%) scale(0)", 220); golpes++; jgTick(160,.5,.08); document.getElementById("pn-hits").textContent = `Golpes: ${golpes} / 3`; pin.animate([{transform:"rotate(0) scale(1)"},{transform:"rotate(-18deg) scale(1.12)"},{transform:"rotate(12deg) scale(.95)"},{transform:"rotate(0) scale(1)"}], {duration:350});
          if (golpes >= 3){ fin = true; msg("¡SE ROMPIÓ! 🎉", "#1f7a3a"); pin.animate([{transform:"scale(1)", opacity:1},{transform:"scale(1.6)", opacity:0}], {duration:450, fill:"forwards"}); dulces(26, p); confetti(); jgFanfare && jgFanfare();
            setTimeout(() => won(i), 1300); return; }
          msg(["¡PUM! 💥","¡ZAS! 💥"][golpes-1] || "¡PUM!", "#d14b00"); dulces(5, p); w *= 1.15; setTimeout(() => busy = false, 280); }
        else { msg("¡Al aire! 😅", "#b3261e"); document.getElementById("pn-int").textContent = "¡Casi! Espera a que pase por el centro."; setTimeout(() => busy = false, 380); } }, 130); };
    document.getElementById("pn-go").onclick = pegar; cont.onclick = pegar; }
  /* ===== Rompecabezas: la foto del regalo en 9 piezas; toca dos piezas para cambiarlas de lugar ===== */
  const PZ_SEG = () => Math.min(180, Math.max(20, +P.seg || 60));
  async function puzzleImg(i){ const p = prizes[i] || {n:"Regalo"}; const c = document.createElement("canvas"); c.width = c.height = 600; const x = c.getContext("2d");
    if (p.img){ try { const im = await loadImg(p.img); const s0 = Math.min(im.width, im.height); x.drawImage(im, (im.width-s0)/2, (im.height-s0)/2, s0, s0, 0, 0, 600, 600);
      x.fillStyle = "rgba(0,0,0,.45)"; x.fillRect(0, 500, 600, 100); x.fillStyle = "#fff"; x.font = "800 40px Manrope, sans-serif"; x.textAlign = "center"; x.fillText(String(p.n).slice(0,24), 300, 565); return c.toDataURL("image/jpeg", .85); } catch {} }
    const g = x.createLinearGradient(0,0,600,600); g.addColorStop(0, JGT.g[0]); g.addColorStop(1, JGT.g[1]); x.fillStyle = g; x.fillRect(0,0,600,600);
    x.textAlign = "center"; x.font = "260px serif"; x.fillText("🎁", 300, 340); x.fillStyle = JGT.ink; x.font = "800 46px Manrope, sans-serif"; x.fillText(String(p.n).slice(0,22), 300, 470); x.font = "600 30px Manrope, sans-serif"; x.fillText("Royal Prestige", 300, 530); return c.toDataURL("image/jpeg", .85); }
  async function showPuzzle(){ if (saved.pend === undefined){ saved.pend = pickPrize(prizes); save(); } const i = saved.pend; const src = await puzzleImg(i);
    let ord; do { ord = [0,1,2,3,4,5,6,7,8].sort(() => Math.random()-.5); } while (ord.every((v,k) => v===k));
    let sel = -1, fin = false; const t0 = Date.now(), T = PZ_SEG()*1000;
    box.innerHTML = `<div class="jg-top">🧩 Arma tu regalo</div><div class="jg-timer" id="pz-t"></div><div class="jg-qbar"><i id="pz-bar" style="width:100%"></i></div>
      <div id="pz" style="display:grid;grid-template-columns:repeat(3,1fr);gap:3px;width:100%;max-width:330px;aspect-ratio:1;margin:6px auto;background:#e2bb4f;border:3px solid #e2bb4f;border-radius:14px;overflow:hidden"></div>
      <p class="jg-small" style="margin-top:0">Toca una pieza y luego otra para cambiarlas de lugar.</p><div style="text-align:center"><img src="${src}" alt="Así debe quedar" style="width:90px;border-radius:10px;border:2px solid #e2bb4f"><div class="jg-small" style="margin:0">Así debe quedar</div></div>`;
    const pz = document.getElementById("pz");
    const paint = () => { pz.innerHTML = ord.map((v,k) => `<button data-pz="${k}" aria-label="Pieza" style="border:0;padding:0;cursor:pointer;background:url(${src}) ${(v%3)*50}% ${Math.floor(v/3)*50}%/300% 300%;${sel===k?"outline:4px solid #b3261e;outline-offset:-4px;filter:brightness(1.15)":""}"></button>`).join("");
      pz.querySelectorAll("[data-pz]").forEach(b => b.onclick = () => { if (fin) return; const k = +b.dataset.pz; if (sel < 0){ sel = k; jgTick(800,.15,.03); } else { if (sel !== k){ [ord[sel], ord[k]] = [ord[k], ord[sel]]; jgTick(500,.2,.04); } sel = -1; } paint();
        if (ord.every((v,j) => v===j)){ fin = true; const sg = Math.round((Date.now()-t0)/1000); saved.quiz = `Rompecabezas: ${sg} s`; save(); pz.style.gap = "0"; setTimeout(() => won(i), 700); } }); };
    paint();
    const tick = () => { if (fin || !document.getElementById("pz-t")) return; const r = T - (Date.now()-t0); if (r <= 0){ fin = true;
        box.innerHTML = `<div class="jg-top">⏰ Se acabó el tiempo</div><h1 class="jg-h" style="font-size:30px">¡Casi lo logras!</h1><p class="jg-p">Te faltó poquito. Inténtalo otra vez: tu regalo te sigue esperando.</p><button class="jg-btn go" id="pz-re">Intentar otra vez</button>`; document.getElementById("pz-re").onclick = showPuzzle; return; }
      document.getElementById("pz-t").textContent = `⏱ ${Math.ceil(r/1000)} segundos`; document.getElementById("pz-bar").style.width = (r*100/T) + "%"; setTimeout(tick, 250); };
    tick(); }
  /* Cuenta regresiva para reservar (si el programa la tiene) */
  function relojMs(){ return (+P.reloj||0) * 3600e3; }
  function relojHtml(){ if (!relojMs()) return ""; if (!saved.at){ saved.at = Date.now(); save(); } return `<div class="jg-timer" id="jg-timer"></div>`; }
  function relojTick(){ const el = document.getElementById("jg-timer"); if (!el || !relojMs()) return; const f = saved.at + relojMs(), r = f - Date.now();
    if (r <= 0){ box.innerHTML = `<div class="jg-top">⏰ Se acabó el tiempo</div><div class="jg-h">Tu regalo ya no está reservado</div><p class="jg-p">Pídele a ${esc(ref)} que te mande un link nuevo.</p>`; return; }
    const h = Math.floor(r/3600e3), m = Math.floor(r%3600e3/60e3), s2 = Math.floor(r%60e3/1e3); el.textContent = `⏰ Reserva tu regalo en ${h}:${String(m).padStart(2,"0")}:${String(s2).padStart(2,"0")}`; setTimeout(relojTick, 1000); }
  function prizeHtml(i, mini){ const p = prizes[i] || {n:"Un regalo"}; return `<div class="jg-prize${mini?" mini":""}">${p.img?`<img src="${p.img}" alt="">`:`<div style="font-size:${mini?50:90}px">🎁</div>`}<div class="pn">${esc(p.n)}</div></div>`; }
  function showForm(i, fresh){
    box.innerHTML = `<div class="jg-top">${fresh?"🎉 ¡Felicidades! 🎉":"Tu regalo te está esperando"}</div><h1 class="jg-h" style="margin-bottom:2px">¡Ganaste!</h1>${prizeHtml(i, true)}${relojHtml()}
      <div class="jg-card" style="margin-top:6px"><p style="margin:0;color:#555">Déjanos tu nombre y tu celular: uno de nuestros representantes te va a llamar para coordinar la entrega de tu regalo.</p>
        <form id="jg-form" autocomplete="on" onsubmit="return false" style="margin:0;display:grid;gap:12px">
        <input type="text" id="jg-name" name="name" placeholder="Tu nombre y apellido" autocomplete="name" autocapitalize="words" enterkeyhint="next">
        <input type="tel" id="jg-tel" name="tel" placeholder="Tu celular (10 dígitos)" inputmode="tel" autocomplete="tel-national" enterkeyhint="done">
        <div class="jg-err" id="jg-err"></div>
        <button class="jg-btn" id="jg-send" type="submit">Reclamar mi regalo</button></form>
        <p style="margin:6px 0 0;font-size:10.5px;line-height:1.3;color:#888">Al tocar «Reclamar mi regalo» confirmas que eres mayor de 18 años y autorizas que te llamemos o escribamos (mensaje o WhatsApp) para coordinar la entrega de tu regalo.</p></div>
      <p class="jg-small">Totalmente gratis. Un regalo por persona.</p>`;
    relojTick(); const tel = document.getElementById("jg-tel"); pxPaso("FormVisto");
    { let toco = false; const tq = () => { if (!toco){ toco = true; pxPaso("FormToque"); } }; tel.addEventListener("focus", tq); document.getElementById("jg-name").addEventListener("focus", tq); }
    tel.onchange = () => tel.oninput(); tel.oninput = () => { const d = tel.value.replace(/\D/g,"").replace(/^1(?=\d{10})/,"").slice(0,10); tel.value = d.length>6 ? `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}` : d.length>3 ? `(${d.slice(0,3)}) ${d.slice(3)}` : d; };
    document.getElementById("jg-send").onclick = async () => {
      const err = document.getElementById("jg-err"); const name = document.getElementById("jg-name").value.trim().replace(/\s+/g," "); const t = telOk(tel.value);
      if (name.length < 3 || !/[a-záéíóúñ]{2}/i.test(name)) { err.textContent = "Escribe tu nombre."; pxPaso("FormError", {motivo:"nombre"}); return; }
      if (!t){ pxPaso("FormError", {motivo:"telefono"}); err.textContent = "Escribe tu número completo de 10 dígitos, con código de área."; return; }
      /* La dueña del link no se puede referir a sí misma: no se guarda ni suma (pedido de Katerine, 30 nov 2026) */
      if (window.Propio && Propio.esDuena(J, name, t)){ saved.propio = name.slice(0,60); save(); return showPropio(); }
      err.textContent = ""; const b = document.getElementById("jg-send"); b.disabled = true; b.textContent = "Guardando…";
      const lid = code + "_" + t;
      if (demo || prueba){ saved.done = true; saved.name = name; showDone(); return; }
      try {
        const ld = {code, pid:J.pid, name:name.slice(0,60), tel:t, prize:premioTx(prizes[i]?.n||""), at:Date.now(), socioId:J.socioId, up:J.up||"", tv:!!J.tv, by:J.by, ref:J.ref||"", status:"nuevo", kind:"jugador", acepta:true};
        const go = async conQ => { const bt = S.db.batch(); bt.set(S.db.doc("leads/"+lid), conQ && qz() ? {...ld, quiz:qz()} : ld); bt.update(S.db.doc("juegos/"+code), {n:(J.n||0)+1, last:lid}); await bt.commit(); };
        try { await go(true); } catch(e1){ if (!qz()) throw e1; await go(false); }
        pxLead(lid);
        saved.done = true; saved.name = name; saved.tel = t; save(); showDone();
      } catch(e){ console.log(e); pxPaso("FormError", {motivo:"guardar", codigo:String(e && e.code || "")});
        /* el contador cambió mientras jugaba: se reintenta con el número nuevo */
        try { const js = await S.db.doc("juegos/"+code).get(); if (ponerAlDia(J, js.data())){ b.disabled = false; b.textContent = "Reclamar mi regalo"; return document.getElementById("jg-send").click(); } } catch {}
        /* Antes cualquier falla decía «Ese número ya participó» y la gente se iba. Ahora: 1ª falla se reintenta sola; 2ª pide tocar otra vez;
           solo si el MISMO número falla 3 veces (y el contador está al día) se dice que ya participó. */
        const fallas = (saved.fallas && saved.fallas.t === t ? saved.fallas.n : 0) + 1; saved.fallas = {t, n:fallas}; save();
        b.disabled = false; b.textContent = "Reclamar mi regalo";
        if (fallas === 1){ err.textContent = ""; b.disabled = true; b.textContent = "Guardando…"; return setTimeout(() => { b.disabled = false; document.getElementById("jg-send").click(); }, 1500); }
        err.textContent = !yaEstaba(e) ? NO_GUARDO : fallas === 2 ? "No se pudo guardar. Revisa tu número y toca «Reclamar mi regalo» otra vez."
          : "Ese número ya participó en esta promoción. Si crees que es un error, revisa que el número esté bien escrito."; }
    };
  }
  /* ===== Sorteo: sin juego, solo foto + formulario + reglas oficiales ===== */
  function showSorteo(){ const so = J.sorteo || {}; const fecha = so.fecha ? new Intl.DateTimeFormat("es-US",{weekday:"long", day:"numeric", month:"long", year:"numeric"}).format(new Date(so.fecha + "T12:00:00")) : "";
    const patro = so.patro || "Kalud"; const gan = +so.ganadores || 1; const premio = so.premio || "un producto de cocina";
    if (so.modo === "regalo") return showRegalo(so, patro, premio);
    const reglas = `<details class="jg-card" style="text-align:left;font-size:13px;color:#555"><summary style="font-weight:800;cursor:pointer;color:#333">Reglas oficiales del sorteo</summary>
      <p><b>No se requiere compra para participar ni para ganar.</b> Comprar no aumenta tus probabilidades.</p>
      <p><b>Quién puede participar:</b> personas mayores de 18 años que vivan en el condado de San Diego, California. Una participación por persona y por número de teléfono.</p>
      <p><b>Cómo participar:</b> llena el formulario de esta página antes del ${esc(fecha)} a las 11:59 p.m. (hora de San Diego).</p>
      <p><b>Premio${gan>1?"s":""}:</b> ${gan} ganador${gan>1?"es":""}. Cada ganador recibe: ${esc(premio)}${so.valor?` (valor aproximado ${esc(so.valor)})`:""}. El premio no se puede cambiar por dinero.</p>
      <p><b>Cómo se escoge al ganador:</b> al azar entre todas las participaciones válidas, el ${esc(fecha)}. Las probabilidades de ganar dependen del número de participaciones recibidas.</p>
      <p><b>Aviso al ganador:</b> por llamada, mensaje de texto o WhatsApp al número registrado, dentro de los 3 días siguientes al sorteo. Si no responde en 7 días, se escoge otro ganador.</p>
      <p><b>Organiza:</b> ${esc(patro)}. Esta promoción no está patrocinada, avalada ni administrada por Meta, Facebook, Instagram ni WhatsApp, ni está asociada a ellos.</p>
      <p><b>Tus datos:</b> los usamos para avisarte si ganas y para contactarte con información sobre productos y promociones de cocina, según la autorización que das abajo. No los vendemos.</p></details>`;
    if (saved.done){ box.innerHTML = `<div class="jg-top">🎉 ¡Listo! 🎉</div><h1 class="jg-h">¡Ya estás participando${saved.name?", "+esc(firstName(saved.name)):""}!</h1>
      <p class="jg-p">El sorteo es el <b>${esc(fecha)}</b>. Si sales ganador${gan>1?"(a)":"(a)"}, te llamamos al número que dejaste. ¡Mucha suerte! 🍀</p>${reglas}`; return; }
    if (J.until && J.until < Date.now()){ box.innerHTML = `<div class="jg-top">Sorteo</div><div class="jg-h">Este sorteo ya cerró</div><p class="jg-p">¡Gracias por tu interés! Muy pronto tendremos más promociones.</p>`; return; }
    box.innerHTML = `${so.img ? `<img src="${so.img}" alt="" style="width:100%;max-width:520px;border-radius:22px;display:block;margin:0 auto 12px;box-shadow:0 10px 30px rgba(0,0,0,.18)">` : ""}
      <h1 class="jg-h" style="margin-top:4px">¡Participa y gana!</h1>
      <p class="jg-p"><b>${esc(premio)}</b><br>¡Totalmente gratis! 🎉${fecha?`<br><span style="font-size:14px">Sorteo: ${esc(fecha)}</span>`:""}</p>
      <div class="jg-card"><h3>Déjanos tus datos para participar</h3>
        <input type="text" id="jg-name" placeholder="Tu nombre y apellido" autocomplete="name">
        <input type="tel" id="jg-tel" placeholder="Tu celular (10 dígitos)" inputmode="tel" autocomplete="tel">
        <label class="ck"><input type="checkbox" id="jg-ok"><span>Confirmo que soy mayor de 18 años, que vivo en el condado de San Diego y que acepto las reglas oficiales. Autorizo que me llamen o me escriban por mensaje o WhatsApp para avisarme si gano y para darme información sobre productos de cocina.</span></label>
        <div class="jg-err" id="jg-err"></div>
        <button class="jg-btn" id="jg-send">¡Quiero participar!</button></div>
      <p class="jg-small">No se requiere compra. Una participación por persona.</p>${reglas}`;
    const tel = document.getElementById("jg-tel");
    tel.onchange = () => tel.oninput(); tel.oninput = () => { const d = tel.value.replace(/\D/g,"").replace(/^1(?=\d{10})/,"").slice(0,10); tel.value = d.length>6 ? `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}` : d.length>3 ? `(${d.slice(0,3)}) ${d.slice(3)}` : d; };
    document.getElementById("jg-send").onclick = async () => {
      const err = document.getElementById("jg-err"); const name = document.getElementById("jg-name").value.trim().replace(/\s+/g," "); const t = telOk(tel.value);
      if (name.length < 3 || !/[a-záéíóúñ]{2}/i.test(name)) { err.textContent = "Escribe tu nombre."; pxPaso("FormError", {motivo:"nombre"}); return; }
      if (!t){ pxPaso("FormError", {motivo:"telefono"}); err.textContent = "Escribe tu número completo de 10 dígitos, con código de área."; return; }
      if (!document.getElementById("jg-ok").checked){ err.textContent = "Marca la casilla para poder participar."; return; }
      err.textContent = ""; const b = document.getElementById("jg-send"); b.disabled = true; b.textContent = "Guardando…";
      if (demo || prueba){ saved.done = true; saved.name = name; return showSorteo(); }
      const lid = code + "_" + t;
      try { const ld = {code, pid:J.pid, name:name.slice(0,60), tel:t, prize:premioTx("Sorteo: " + premio), at:Date.now(), socioId:J.socioId, up:J.up||"", tv:!!J.tv, by:J.by, ref:J.ref||"", status:"nuevo", kind:"jugador", acepta:true};
        const bt = S.db.batch(); bt.set(S.db.doc("leads/"+lid), qz() ? {...ld, quiz:qz()} : ld); bt.update(S.db.doc("juegos/"+code), {n:(J.n||0)+1, last:lid}); await bt.commit();
        saved.done = true; saved.name = name; saved.tel = t; save(); showSorteo(); }
      catch(e){ console.log(e);
        try { const js = await S.db.doc("juegos/"+code).get(); if (ponerAlDia(J, js.data())){ b.disabled = false; b.textContent = "¡Quiero participar!"; return document.getElementById("jg-send").click(); } } catch {}
        b.disabled = false; b.textContent = "¡Quiero participar!"; err.textContent = yaEstaba(e) ? "Ese número ya está participando en este sorteo." : NO_GUARDO; } };
  }
  /* Regalo para todas: deja sus datos y recibe un regalo (sin fecha ni ganadores) */
  function showRegalo(so, patro, premio){
    const terms = `<details class="jg-card" style="text-align:left;font-size:13px;color:#555"><summary style="font-weight:800;cursor:pointer;color:#333">Reglas de la promoción</summary>
      <p><b>No se requiere compra para participar ni para ganar.</b> Comprar no aumenta tus probabilidades.</p>
      <p><b>Quién puede participar:</b> mayores de 18 años que vivan en el condado de San Diego, California. Una participación por persona y por número de teléfono.</p>
      <p><b>Cómo se escoge al ganador:</b> cada lunes se escoge al azar ${(+so.ganadores||1) > 1 ? (+so.ganadores)+" ganadores" : "1 ganador(a)"} entre las personas que participaron la semana anterior (de lunes a domingo). Las probabilidades dependen de cuántas personas participen esa semana.</p>
      <p><b>Premio:</b> ${esc(premio)}. No se puede cambiar por dinero.</p>
      <p><b>Aviso al ganador:</b> por llamada, mensaje o WhatsApp al número registrado. Si no responde en 7 días, se escoge a otra persona.</p>
      <p><b>Organiza:</b> ${esc(patro)}. Esta promoción no está patrocinada, avalada ni administrada por Meta, Facebook, Instagram ni WhatsApp, ni está asociada a ellos.</p>
      <p><b>Tus datos:</b> los usamos para avisarte si ganas y para contactarte con información sobre productos de cocina. No los vendemos.</p></details>`;
    if (saved.done){ box.innerHTML = `<div style="font-size:64px;text-align:center">✅</div><h1 class="jg-h">¡Información enviada!</h1>
      <p class="jg-p">¡Te deseamos mucha suerte! 🍀</p>${terms}`; return; }
    const imgH = so.img ? `<img src="${so.img}" alt="" style="width:100%;max-width:520px;border-radius:22px;display:block;margin:0 auto 12px;box-shadow:0 10px 30px rgba(0,0,0,.18)">` : "";
    if (!showRegalo.paso){ box.innerHTML = `${imgH}<h1 class="jg-h" style="margin-top:4px">¡Participa y gana!</h1>
      <p class="jg-p"><b>${esc(premio)}</b><br>¡Totalmente gratis! 🎉</p><style>@keyframes jgpul{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}</style><button class="jg-btn go" id="jg-part" style="animation:jgpul 1.2s ease-in-out infinite;font-size:20px;white-space:nowrap">🎁 ¡QUIERO PARTICIPAR! <span style="font-size:22px">›</span></button>
      <p class="jg-small">Totalmente gratis. No se requiere compra.</p>${terms}`;
      document.getElementById("jg-part").onclick = () => { showRegalo.paso = 1; showRegalo(so, patro, premio); window.scrollTo(0,0); }; return; }
    box.innerHTML = `<div style="font-size:54px;text-align:center;margin-top:8px">🎁</div><h1 class="jg-h" style="margin-top:0">¡Ya casi!</h1><p class="jg-p" style="margin-top:-4px">Escribe tu nombre y tu celular para participar.</p>
      <div class="jg-card">
        <input type="text" id="jg-name" placeholder="Nombre y apellido" autocomplete="name">
        <input type="tel" id="jg-tel" placeholder="Celular (10 dígitos)" inputmode="tel" autocomplete="tel">
        <label class="ck"><input type="checkbox" id="jg-ok"><span>Soy mayor de edad. Si salgo ganador(a), autorizo que un representante me llame para entregarme mi regalo.</span></label>
        <div class="jg-err" id="jg-err"></div>
        <button class="jg-btn" id="jg-send">¡Participar!</button></div>
      <p class="jg-small">Totalmente gratis. No se requiere compra.</p>${terms}`;
    const tel = document.getElementById("jg-tel"); setTimeout(() => { try { document.getElementById("jg-name").focus(); } catch {} }, 150);
    tel.onchange = () => tel.oninput(); tel.oninput = () => { const d = tel.value.replace(/\D/g,"").replace(/^1(?=\d{10})/,"").slice(0,10); tel.value = d.length>6 ? `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}` : d.length>3 ? `(${d.slice(0,3)}) ${d.slice(3)}` : d; };
    document.getElementById("jg-send").onclick = async () => {
      const err = document.getElementById("jg-err"); const name = document.getElementById("jg-name").value.trim().replace(/\s+/g," "); const t = telOk(tel.value);
      if (name.length < 3 || !/[a-záéíóúñ]{2}/i.test(name)) { err.textContent = "Escribe tu nombre."; pxPaso("FormError", {motivo:"nombre"}); return; }
      if (!t){ pxPaso("FormError", {motivo:"telefono"}); err.textContent = "Escribe tu número completo de 10 dígitos, con código de área."; return; }
      if (!document.getElementById("jg-ok").checked){ err.textContent = "Marca la casilla para participar."; return; }
      err.textContent = ""; const b = document.getElementById("jg-send"); b.disabled = true; b.textContent = "Guardando…";
      if (demo || prueba){ saved.done = true; saved.name = name; return showRegalo(so, patro, premio); }
      const lid = code + "_" + t;
      try { const ld = {code, pid:J.pid, name:name.slice(0,60), tel:t, prize:premioTx(premio), at:Date.now(), socioId:J.socioId, up:J.up||"", tv:!!J.tv, by:J.by, ref:J.ref||"", status:"nuevo", kind:"jugador", acepta:true};
        const bt = S.db.batch(); bt.set(S.db.doc("leads/"+lid), qz() ? {...ld, quiz:qz()} : ld); bt.update(S.db.doc("juegos/"+code), {n:(J.n||0)+1, last:lid}); await bt.commit();
        saved.done = true; saved.name = name; saved.tel = t; save(); showRegalo(so, patro, premio); }
      catch(e){ console.log(e);
        try { const js = await S.db.doc("juegos/"+code).get(); if (ponerAlDia(J, js.data())){ b.disabled = false; b.textContent = "¡Participar!"; return document.getElementById("jg-send").click(); } } catch {}
        b.disabled = false; b.textContent = "¡Participar!"; err.textContent = yaEstaba(e) ? "Ese número ya está registrado en esta promoción." : NO_GUARDO; } };
  }
  /* «Este es tu propio enlace»: la clienta jugó su mismo link. No se guarda como referida ni suma a su 4 en 14 */
  function showPropio(){ setTimeout(musicStop, 1500); const nm = firstName(shownName || saved.propio);
    const linkAmigas = location.href.split("#")[0].replace(/[?&]a=1\b/,"").replace(/[?&]prueba=1\b/,"");
    box.innerHTML = `<div style="font-size:64px;text-align:center">💌</div><h1 class="jg-h">¡Hola${nm?", "+esc(nm):""}!</h1>
      <div class="jg-card" style="text-align:center"><h3>Este es tu propio enlace</h3>
        <p style="margin:0;color:#555">Tú no puedes jugar tu propio 4 en 14: si lo juegas tú, se repite y no suma. <b>Compártelo con tus amigas para sumar.</b> Cada amiga que juega con tu link te acerca a tu regalo. 🎁</p>
        <button class="jg-btn" id="jg-pr-sh">Compartir mi link con mis amigas</button>
        <button class="jg-btn alt" id="jg-pr-av">Ver mi avance</button></div>
      <p class="jg-small"><a href="#" id="jg-pr-no" style="color:inherit">No soy ${esc(nm || "la dueña del link")}: volver</a></p>`;
    document.getElementById("jg-pr-sh").onclick = async () => { const msg = fillMsg(P.msg || defMsg(tipo), {link:linkAmigas}); try { if (navigator.share) await navigator.share({text:msg}); else location.href = "https://wa.me/?text="+encodeURIComponent(msg); } catch {} };
    document.getElementById("jg-pr-av").onclick = () => { location.href = linkAmigas + (linkAmigas.includes("?") ? "&" : "?") + "a=1"; };
    document.getElementById("jg-pr-no").onclick = e => { e.preventDefault(); delete saved.propio; save(); showForm(saved.prize ?? 0); };
  }
  function showDone(){
    setTimeout(musicStop, 2500);
    const i = saved.prize ?? 0; const mine = saved.child;
    if (J.anuncio){ box.innerHTML = `<div class="jg-top">🎉 ¡Felicitaciones! 🎉</div><h1 class="jg-h">¡Ganaste${saved.name?", "+esc(firstName(saved.name)):""}!</h1>${prizeHtml(i)}
      <p class="jg-p">Uno de nuestros representantes te va a llamar para coordinar la entrega de tu regalo. ¡Es totalmente gratis!</p>
      <div class="jg-card" style="text-align:center"><h3>🎁 ¿Tienes amigas a las que también les gustaría ganar un regalo?</h3>
        <p style="margin:0;color:#555">¡Compárteles el juego, es totalmente gratis!</p>
        <button class="jg-btn alt" id="jg-inv">Compartir por WhatsApp</button></div>`;
      document.getElementById("jg-inv").onclick = async () => { const u = new URL(location.href.split("#")[0]); ["a","diag","prueba","fbclid"].forEach(k => u.searchParams.delete(k)); u.searchParams.set("s","1"); /* compartido: sigue contando como lead de Meta, con la nota «Compartido» */
        const msg = `🎁 ¡Mira! Estoy participando en un juego y gané un regalo para mi cocina, totalmente gratis. ¡Participa tú también! 👇\n${u.toString()}`;
        try { if (navigator.share) await navigator.share({text:msg}); else location.href = "https://wa.me/?text="+encodeURIComponent(msg); } catch {} };
      return; }
    box.innerHTML = `<div class="jg-top">🎉 ¡Felicitaciones! 🎉</div><h1 class="jg-h">¡Ganaste${saved.name?", "+esc(firstName(saved.name)):""}!</h1>${prizeHtml(i)}
      <p class="jg-p">Uno de nuestros representantes te va a llamar para coordinar la entrega de tu regalo. ¡Es totalmente gratis!</p>
      <div class="jg-card" style="text-align:center"><h3>🎁 ¿Quieres ganar más regalos?</h3>
        <p style="margin:0;color:#555">Invita a tus amigas a jugar. Cada ${meta.cada||4} amigas que ${meta.cuenta==="amigas"?"participen":"reciban nuestra visita"}, ganas otro regalo (hasta ${Math.floor((meta.refs||14)/(meta.cada||4))}).</p>
        <button class="jg-btn alt" id="jg-inv">Invitar a mis amigas por WhatsApp</button>
        ${mine?`<a class="jg-btn sec" style="text-decoration:none;display:block" href="${jgLink(mine)}&a=1">Ver cuántas amigas llevo</a>`:""}</div>
      `;
    /* El link de ella se crea y se comprueba enseguida (no al tocar el botón), y se prepara la imagen con el QR:
       así, al tocar "Invitar", se comparte al instante el link correcto con la foto (el iPhone no deja compartir si se espera mucho). */
    const linkDe = c => jgLink(c) + (c !== code ? "&p=" + code : "");
    const preparar = async () => { try {
        if (saved.child){ const ok = await S.db.doc("juegos/"+saved.child).get().then(d => d.exists, () => true); if (!ok){ saved.child = null; save(); } }
        if (!saved.child && saved.tel){ const c = newCode() + newCode().slice(0,2);
          await S.db.doc("juegos/"+c).set({pid:J.pid, ref:firstName(saved.name)+" "+(String(saved.name||"").split(/\s+/)[1]||""), socioId:J.socioId, up:J.up||"", tv:!!J.tv, by:J.by, n:0, until:(J.until===0 ? 0 : Date.now()+14*864e5), padre:code, refLead:code+"_"+saved.tel, createdAt:Date.now(), kind:"amiga", meta, ...(J.tipo ? {tipo:J.tipo} : {})});
          const ok = await S.db.doc("juegos/"+c).get().then(d => d.exists, () => false); if (ok){ saved.child = c; save(); } }
      } catch(e){ console.log("hija", e); }
      const c = saved.child || code; const jj = saved.child ? {ref:firstName(saved.name)+" "+(String(saved.name||"").split(/\s+/)[1]||"")} : J;
      try { const blob = await promoImg(jj, P, linkDe(c)); S.jgFile = {c, file: new File([blob], "regalo.png", {type:"image/png"})}; } catch(e){ console.log("img", e); }
      return c; };
    const listo = demo || prueba ? Promise.resolve(code) : preparar();
    document.getElementById("jg-inv").onclick = async () => {
      const b = document.getElementById("jg-inv"); const c = saved.child || code; const msg = fillMsg(P.msg || defMsg(tipo), {link:linkDe(c)});
      const f = S.jgFile && S.jgFile.c === c ? S.jgFile.file : null;
      try {
        if (navigator.share){ const d = f && navigator.canShare && navigator.canShare({files:[f]}) ? {files:[f], text:msg} : {text:msg}; await navigator.share(d); }
        else location.href = "https://wa.me/?text="+encodeURIComponent(msg);
      } catch(e){ if (e && e.name === "AbortError") return; try { await navigator.share({text:msg}); } catch { location.href = "https://wa.me/?text="+encodeURIComponent(msg); } }
    };
    listo.then(c => { if (c !== code && !mine) showDone(); });
  }
  function showAvance(){
    const vis = meta.cuenta !== "amigas"; const n = vis ? (J.visitas||0) : (J.n||0), cada = meta.cada||4, tot = meta.refs||14, ganados = Math.min(Math.floor(n/cada), Math.floor(tot/cada)), falta = n >= tot ? 0 : cada - (n % cada);
    const u = vis ? (n===1 ? "visita" : "visitas") : (n===1 ? "amiga" : "amigas");
    box.innerHTML = `<div class="jg-top">Tu avance</div>${nameHtml(J.alias || J.ref)}<h1 class="jg-h">llevas <b>${n}</b> ${u}${vis?" de tus amigas":""}</h1>
      ${vis?`<p class="jg-p">${J.n||0} amiga${(J.n||0)===1?"":"s"} ya jugaron con tu link. Cada visita que les hacemos cuenta para tu regalo.</p>`:""}
      <div class="jg-bar"><i style="width:${Math.min(100, n*100/tot)}%"></i></div><p class="jg-p">Meta: ${tot} ${vis?"visitas":"amigas"} · un regalo cada ${cada}</p>
      ${(J.regalos||[]).some(x => String(x||"").trim()) ? `<div class="jg-chips col">${(J.regalos||[]).slice(0, Math.floor(tot/cada)).map((r,i) => String(r||"").trim() ? `<span class="jg-chip">${i<ganados?"✅":"🎁"} ${esc(r)} · a las ${(i+1)*cada} ${vis?"visitas":"amigas"}</span>` : "").join("")}</div>` : ""}
      <div class="jg-chips"><span class="jg-chip">🎁 Regalos ganados: ${ganados}</span>${falta?`<span class="jg-chip">Te faltan ${falta} para el siguiente</span>`:`<span class="jg-chip">🏆 ¡Llegaste a la meta!</span>`}</div>
      <button class="jg-btn alt" id="jg-sh">Invitar a más amigas</button>`;
    document.getElementById("jg-sh").onclick = async () => { const msg = fillMsg(P.msg || defMsg(tipo), {link:jgLink(code)}); if (navigator.share) { try { await navigator.share({text:msg}); } catch {} } else location.href = "https://wa.me/?text="+encodeURIComponent(msg); };
  }
}

/* ================= DENTRO DE LUNAYA ================= */
function subJuegos(){ if (window.subAnuncios) setTimeout(subAnuncios, 0);
  S.programs = {}; S.juegos = {}; S.leads = {}; S.jl = {}; S.ll = {}; S.leadsReady = false;
  const r = S.me?.role; const q = [["by", S.uid], ["socioId", S.uid]]; if (S.isOwner || r==="admin" || isDist()) q.push(["up", S.uid]); if (r==="tele" && !S.me?.upline) q.push(["tv", true]); if (typeof jefeBot === "function" && jefeBot()) ["by","socioId","up"].forEach(f => q.push([f, jefeBot()]));
  S.unsub.push(S.db.collection("programs").onSnapshot(s => { S.programs = {}; s.docs.forEach(d => S.programs[d.id] = d.data()); if (S.view==="juego") render(); }, e => console.log("programs", e)));
  q.forEach(([f,v]) => jgSub(f, v).forEach(u => S.unsub.push(u)));
  setTimeout(() => S.leadsReady = true, 5000); setTimeout(vincularRepetidos, 8000);
}
/* Firestore CIERRA una escucha cuando da error (límite diario, sesión, permisos) y no la vuelve a abrir: la lista se quedaba vieja sin avisar
   y parecía que no llegaban leads. Aquí se vuelve a abrir sola, cada vez más espaciado, y mientras tanto sale el aviso de leadsCaidos().
   Límite diario: cada 15 min. Sin permiso: 3 intentos y ya (no es un corte). */
const esperaEscucha = (n, cuota) => cuota ? 15*60e3 : Math.min(5*60e3, 3000 * Math.pow(3, n-1));
function escuchaViva(clave, abrir){ let off = null, t = null, fin = false, n = 0; const C = S.escCaidas ||= {};
  const bien = () => { n = 0; if (C[clave]){ delete C[clave]; setTimeout(() => render(), 0); } };
  const mal = e => { if (fin) return; console.log("escucha", clave, e); n++; const cuota = typeof esCuota==="function" && esCuota(e);
    if (!cuota && e && e.code==="permission-denied" && n > 3){ delete C[clave]; return; }
    const antes = C[clave]; C[clave] = {desde: antes ? antes.desde : Date.now(), cuota: !!cuota};
    clearTimeout(t); t = setTimeout(abre, esperaEscucha(n, cuota)); if (!antes) render(); };
  const abre = () => { if (!fin) off = abrir(bien, mal); };
  abre();
  return () => { fin = true; clearTimeout(t); delete C[clave]; try { off && off(); } catch {} }; }
function leadsCaidos(){ const c = Object.values(S.escCaidas||{}); if (!c.length) return ""; const desde = Math.min(...c.map(x => x.desde));
  return `<div class="banner warn" id="leads-caidos">⚠️ <b>La lista de leads no se está actualizando</b> desde ${fmt(desde, {weekday:"short", hour:"numeric", minute:"2-digit"})}. ${c.some(x => x.cuota) ? "Lunaya llegó al límite diario de la base de datos; se libera a medianoche (hora del Pacífico)." : "Se está reconectando sola."} Puede haber leads nuevos que todavía no ves.</div>`; }
/* Cuándo llegó el último lead de anuncio y cuántos van hoy y ayer, sin importar si ya se llamaron o si el anuncio terminó */
function llegadasMeta(sid){ const L = Object.values(S.leads||{}).filter(l => l.kind==="jugador" && (l.socioId||"")===sid && grupoLead(l)==="meta").sort((a,b) => (b.at||0)-(a.at||0));
  if (!L.length) return ""; const hoy = today(), ay = addDays(hoy, -1); const n = d => L.filter(l => laDate(l.at||0)===d).length;
  return `<div class="banner" id="llegadas-meta">🕐 <b>Último lead que llegó:</b> ${esc(L[0].name)} · ${fmt(L[0].at, {weekday:"long", day:"numeric", month:"short", hour:"numeric", minute:"2-digit"})}<br>Hoy <b>${n(hoy)}</b> · Ayer <b>${n(ay)}</b> <span class="note" style="color:inherit">(todos, también los que ya se llamaron)</span></div>`; }
/* Suscribe links y prospectos de un filtro; devuelve cómo cancelarlo (para quitar el acceso de una telemarketer a un distribuidor) */
function jgSub(f, v){ const k = f+"|"+v;
  const u1 = escuchaViva("juegos|"+k, (bien, mal) => S.db.collection("juegos").where(f, "==", v).onSnapshot(s => { bien(); const m = {}; s.docs.forEach(d => m[d.id] = d.data()); S.jl[k] = m; S.juegos = Object.assign({}, ...Object.values(S.jl)); linksSiempre(m); if (S.view==="juego") render(); }, mal));
  let primeraL = true; /* la primera carga de CADA consulta no avisa: son prospectos viejos, no nuevos */
  const u2 = escuchaViva("leads|"+k, (bien, mal) => S.db.collection("leads").where(f, "==", v).onSnapshot(s => { bien(); const m = {}; s.docs.forEach(d => m[d.id] = d.data()); S.ll[k] = m; const prev = S.leads; S.leads = Object.assign({}, ...Object.values(S.ll));
      const avisa = S.leadsReady && !primeraL; primeraL = false;
      if (avisa){ Object.entries(S.leads).forEach(([id,l]) => { if (!prev[id] && l.kind==="jugador" && !propioLead(l) && (toast(`📣 Llegó un prospecto nuevo${zonaNYLead(l) ? " 🗽 " + zonaNYLead(l).toUpperCase() : ""}: ${l.name}`), (()=>{ try { jgTick(880,.25,.15); setTimeout(()=>jgTick(1175,.25,.2),180); } catch {} })(), true)) avisar(`${S.juegos?.[l.code]?.anuncio ? "📣 Prospecto nuevo" : "🎁 Prospecto nuevo"}: ${l.name}`, `${ganoTxt(l)}${l.ref && !S.juegos?.[l.code]?.anuncio?" · amiga de "+l.ref:""}${otrasVeces(id).length?" · 🔁 ya estaba en otro programa":""}`, () => { go("juego"); setTimeout(() => window.openLead && openLead(id), 300); }); }); }
      render(); }, mal));
  return [u1, u2, () => { delete S.jl[k]; delete S.ll[k]; S.juegos = Object.assign({}, ...Object.values(S.jl)); S.leads = Object.assign({}, ...Object.values(S.ll)); }];
}
/* Avance de un cliente: amigas que jugaron y visitas hechas (citas de esas amigas marcadas "Demostración hecha") */
/* Referidos de un cliente: los que jugaron la ruleta y los de la hoja (uno por teléfono; si jugó, cuenta como jugó) */
const esProsp = l => l.kind==="jugador" || l.kind==="hoja";
/* La clienta jugó su propio link (mismo teléfono o mismo nombre que la dueña): se ve, pero no suma */
const propioLead = l => !!(window.Propio && Propio.esPropio(l, S.juegos, S.leads));
const propiosDe = code => Object.entries(S.leads||{}).filter(([,l]) => esProsp(l) && l.code===code && propioLead(l));
function refsDe(code){ const by = {}; Object.entries(S.leads||{}).forEach(([id,l]) => { if (!esProsp(l) || l.code!==code || propioLead(l)) return; const k = l.tel || id; const cur = by[k];
    if (!cur || (cur[1].kind==="hoja" && l.kind==="jugador")) by[k] = [id, {...l, apptId: l.apptId || cur?.[1]?.apptId, enviado: l.enviado || cur?.[1]?.enviado}]; else if (!cur[1].apptId && l.apptId) cur[1].apptId = l.apptId; });
  return Object.values(by); }
/* Prospectos para llamar: si un contacto de la hoja después jugó, se muestra una sola vez */
function prospectos(){ const jug = new Set(Object.values(S.leads||{}).filter(l => l.kind==="jugador").map(l => l.code+"|"+l.tel));
  return Object.entries(S.leads||{}).filter(([,l]) => l.kind==="jugador" || (l.kind==="hoja" && !jug.has(l.code+"|"+l.tel))); }
function avanceDe(code){ const j = S.juegos?.[code] || {}; const m = {refs:14, cada:4, ...(S.programs?.[j.pid]?.meta || j.meta || {})};
  const ls = refsDe(code); const jugaron = ls.filter(([,l]) => l.kind==="jugador").length;
  const propJug = new Set(propiosDe(code).filter(([,l]) => l.kind==="jugador").map(([id,l]) => l.tel || id)).size;
  const amigas = Math.max((j.n||0) - propJug, jugaron), visitas = ls.filter(([,l]) => l.apptId && S.appts?.[l.apptId]?.status==="hecha").length;
  const cnt = j.modo==="cuaderno" ? "visitas" : m.cuenta; const base = cnt==="amigas" ? amigas : visitas, max = Math.floor(m.refs/m.cada); const ganados = (j.anuncio || j.sorteo) ? 0 : Math.min(Math.floor(base/m.cada), max);
  return {m: {...m, cuenta: cnt}, amigas, visitas, base, ganados, max, falta: ganados>=max ? 0 : m.cada - (base % m.cada), unidad: cnt==="amigas" ? "amigas que jugaron" : "visitas"}; }
function msgAvance(code){ const j = S.juegos[code], a = avanceDe(code), nm = firstName(j.ref);
  const linea = a.m.cuenta==="amigas" ? `${a.amigas} amiga${a.amigas===1?"":"s"} ya jugaron con tu link` : `ya visitamos a ${a.visitas} de tus referidos`;
  return a.ganados > (j.avisados||0)
    ? `¡Hola ${nm}! 🎉 Te tengo una gran noticia: ${linea}, ¡y ya te ganaste tu ${regaloDe(j,a.ganados-1) ? regaloDe(j,a.ganados-1) : "regalo"+(a.ganados>1?" número "+a.ganados:"")}! 🎁 Te escribo para coordinar la entrega.\n\n${a.falta ? `Te faltan ${a.falta} más para ${regaloDe(j,a.ganados) ? "tu "+regaloDe(j,a.ganados) : "el siguiente regalo"}. ` : ""}Mira tu avance aquí: ${jgLink(code)}&a=1\n\n¡Gracias por recomendarnos! ❤️`
    : `¡Hola ${nm}! 😊 Te cuento cómo va tu programa de regalos: ${linea}. Te faltan ${a.falta} para tu ${regaloDe(j,a.ganados) || (a.ganados ? "siguiente regalo" : "regalo")} 🎁\n\nMira tu avance aquí: ${jgLink(code)}&a=1\n\n¡Gracias por recomendarnos! ❤️`; }
function msgReferido(code, nombre){ const j = S.juegos[code] || {}; const p = conJuego(S.programs[j.pid] || {}, j); const r = firstName(j.ref);
  return `¡Hola${nombre?" "+firstName(nombre):""}! 👋 Te escribo de parte de ${r}, que nos recomendó contigo 😊 Somos de Royal Prestige.\n\n${r} está participando por regalos para su cocina y tú también puedes ganarte uno, ¡totalmente gratis! 🎁\n\n${TI(p.tipo).cta==="Ábrela"?"Abre tu caja sorpresa":TI(p.tipo).cta==="Gira"?"Gira la ruleta":TI(p.tipo).cta} aquí 👉 ${jgLink(code)}`; }
/* Guarda el avance en el link (lo ve el cliente en su página) y avisa cuando alguien se gana un regalo */
function syncAvance(){ Object.entries(S.juegos||{}).forEach(([code,j]) => { if (j.kind==="campana" || j.anuncio || j.sorteo || !(j.by===S.uid || j.socioId===S.uid)) return; const a = avanceDe(code);
  if (a.visitas !== (j.visitas||0) || a.ganados !== (j.ganados||0)){ if (a.ganados > (j.ganados||0)) avisar("🎁 Un cliente se ganó su regalo", `${j.ref} ya tiene ${a.base} ${a.unidad}. Avísale desde Ruleta.`);
    j.visitas = a.visitas; j.ganados = a.ganados; S.db.doc("juegos/"+code).update({visitas:a.visitas, ganados:a.ganados}).catch(e => console.log("avance", e)); } }); }
/* El mismo teléfono en otros links o programas tuyos: se avisa, pero igual queda inscrito */
/* Si la misma persona jugó otro juego y ya tenía cita (o compró), el prospecto nuevo queda ligado a esa cita: no se vuelve a llamar y sale con su venta */
async function vincularRepetidos(){ if (Date.now() - (S.vrAt||0) < 5*60e3) return; S.vrAt = Date.now();
  for (const [id,l] of Object.entries(S.leads||{})){ if (l.kind!=="jugador" || l.apptId || !["nuevo","llamado"].includes(l.status||"nuevo") || !l.tel) continue;
    const o = Object.values(S.leads).find(x => x!==l && x.tel===l.tel && x.apptId && S.appts?.[x.apptId] && S.appts[x.apptId].status!=="cancelada"); if (!o) continue;
    try { await S.db.doc("leads/"+id).update({status:"cita", apptId:o.apptId, statusAt:Date.now(), notes:(String(l.notes||"") + (l.notes ? "\n" : "") + "🔁 Ya tenía cita por otro juego: quedó ligado a esa cita").slice(0,2000)}); Object.assign(l, {status:"cita", apptId:o.apptId}); } catch(e){ console.log("vincular", id, e); } }
  render(); }
function otrasVeces(id){ const l = S.leads[id]; if (!l || !l.tel) return [];
  return Object.entries(S.leads).filter(([k,x]) => k!==id && esProsp(x) && x.tel===l.tel && !(x.code===l.code)).map(([,x]) => x).sort((a,b) => (a.at||0) - (b.at||0)); }
function repetidoHtml(id){ const o = otrasVeces(id); if (!o.length) return "";
  return `<div class="banner warn">🔁 <b>Este número ya estaba</b>${o.slice(0,5).map(x => `<div class="note" style="color:inherit;margin-top:3px">• ${fmt(x.at||Date.now(),{day:"numeric",month:"short",year:"numeric"})} · ${esc(progName(x.pid))} de ${esc(x.ref||"")} · ${x.kind==="hoja"?"de la hoja":"jugó"}${x.prize?" ("+esc(x.prize)+")":""} · ${esc(JG_ST[x.status]||x.status||"")}${x.socioId!==S.uid?" · "+esc(memberName(x.socioId)):""}</div>`).join("")}<div class="note" style="color:inherit;margin-top:4px">Igual quedó inscrito aquí.</div></div>`; }
const nuevosLeads = () => prospectos().filter(([,l]) => l.status==="nuevo" && !propioLead(l)).length;
/* Programas que puede usar: los suyos, los de su director o distribuidor y los de Dirección (son para todo el mundo, ya listos con sus fotos) */
function misProgramas(){ const yo = pagadorDe(S.uid);
  /* cada quien ve solo sus ruletas + la principal de Katerine (y el emprendedor, también las de su patrocinador) */
  return Object.entries(S.programs||{}).filter(([,p]) => p.activo!==false && (p.owner===S.uid || p.owner===ownerUid() || (p.owner===yo && yo!==S.uid)))
    .sort((a,b) => (b[1].owner===S.uid) - (a[1].owner===S.uid) || esDir(b[1].owner) - esDir(a[1].owner) || (b[1].createdAt||0)-(a[1].createdAt||0)); }
const esDir = uid => S.members?.[uid]?.role==="admin";
const progName = pid => S.programs?.[pid]?.name || "Programa";
/* De dónde salió el prospecto y de qué distribuidor es: se ve ANTES de agendar.
   Meta = solo quien jugó directo en un link de anuncio. Lo demás (4 en 14, amigas, hoja, campaña) son referidos. */
const origenLead = l => window.Origen ? Origen.tipo(l, S.juegos) : (S.juegos?.[l.code]?.anuncio ? "meta" : "cliente");
const grupoLead = l => origenLead(l)==="meta" ? "meta" : "ref";
const colorSoc = id => window.Origen ? Origen.colorSocio(id) : "#555";
const nomSocio = id => { const n = memberName(id); return n && n!=="—" ? n : "Sin distribuidor asignado"; };
const origenTag = l => { if (propioLead(l)) return `<span class="tag" style="background:#6b7280;color:#fff">🔁 ${esc(Propio.ETIQUETA)}</span>`; const t = origenLead(l), j = S.juegos?.[l.code] || {}; const tx = window.Origen ? Origen.etiqueta(t, j.ref || l.ref, !!j.cita) : t;
  return `<span class="tag" style="background:${window.Origen ? Origen.color(t) : "#555"};color:#fff">${esc(tx)}</span>` + (leadCompartido(l) ? `<span class="tag" style="background:#fef3c7;color:#92400e;border:1.5px solid #f59e0b">${COMP_TX} por WhatsApp</span>` : ""); };
const cortoSoc = id => S.members?.[id]?.name ? firstName(S.members[id].name) : "Sin distribuidor";
const socioTag = id => `<span class="tag" style="background:#fff;color:${colorSoc(id)};border:1.5px solid ${colorSoc(id)}">👤 De ${esc(nomSocio(id))}</span>`;
/* Solo las telemarketers escogen el perfil de un distribuidor. Los demás (Katerine, distribuidores, emprendedores) ven solo lo suyo */
const escogeSocio = () => role()==="tele";
const socioPropio = () => (typeof esBot==="function" && esBot() && typeof jefeBot==="function" && jefeBot()) ? jefeBot() : S.uid;
/* Leads de Meta: solo anuncios que se están promocionando (los terminados se ven con «Ver anuncios terminados») */
const adOn = code => { if (!window.Origen) return true; const j = S.juegos?.[code]; let ult = 0; Object.values(S.leads||{}).forEach(l => { if (l.code===code && (l.at||0) > ult) ult = l.at||0; });
  return Origen.adActivo(code, j, ult, S.anuncios, Date.now(), 14); };
const prospVisibles = (uid) => { const on = {}; const ok = l => S.f.adFin || grupoLead(l)!=="meta" || !S.juegos?.[l.code] || (on[l.code] ??= adOn(l.code));
  const dueño = uid || (!(typeof escogeSocio==="function" && escogeSocio()) ? socioPropio() : "");
  return (dueño ? prospectos().filter(([,l]) => (l.socioId||"")===dueño) : prospectos()).filter(([,l]) => ok(l)); };
const viene = l => propioLead(l) ? "🔁 Jugó su propio 4 en 14 (no suma) · link de" : grupoLead(l)==="meta" ? "📣 Anuncio:" : origenLead(l)==="campana" ? "✉️ Campaña de" : "Referida por";

/* Prospectos agrupados por el cliente dueño del link (las amigas de sus amigas también cuentan para ese cliente) */
const INT_R = {nc:"📵 No contestó", msj:"💬 Le dejé mensaje", ok:"✅ Contestó"};
const leadColor = l => l.status==="cita" ? "#15803d" : l.status==="no_interesa" ? "#6b7280" : (l.intentos||[]).some(x => x.r==="ok") || l.status==="llamado" ? "#1d4ed8" : (l.intentos||[]).length || l.notes ? "#c2410c" : "#d97706";
var durTxt = ms => { const m = Math.max(0, Math.round(ms/60000)); return m < 60 ? m+" min" : m < 1440 ? Math.floor(m/60)+" h"+(m%60?" "+(m%60)+" min":"") : Math.floor(m/1440)+" día"+(m>=2880?"s":"")+(Math.floor(m%1440/60)?" "+Math.floor(m%1440/60)+" h":""); };
const leadInt = l => { const L = l.intentos||[]; if (!L.length) return l.status!=="nuevo" ? "" : l.notes ? `<div class="m" style="color:#c2410c;font-weight:700">📝 Tiene notas, pero no marcaron el intento de llamada</div>` : `<div class="m" style="color:#b45309;font-weight:700">⚠️ Todavía no se ha llamado · lleva ${durTxt(Date.now()-(l.at||Date.now()))} esperando</div>`; const u = L[L.length-1], p1 = L[0];
  return `<div class="m" style="font-weight:700;color:${leadColor(l)}">⏱️ Primera llamada a ${durTxt(p1.at-(l.at||p1.at))} de que aplicó · 📞 ${L.length} intento${L.length>1?"s":""} · último: ${INT_R[u.r]||u.r} · ${fmt(u.at,{weekday:"short",hour:"numeric",minute:"2-digit"})} · ${esc(firstName2(memberName(u.by)))}</div>`; };
/* Zona aproximada por el código de área del teléfono (es donde sacaron el número, no siempre donde viven) */
const ZONA_TEL = {"619":"San Diego centro/sur (Chula Vista, National City, El Cajon)","858":"San Diego norte (Mira Mesa, Poway, La Jolla)","760":"Norte del condado / Imperial (Escondido, Oceanside, Vista)","442":"Norte del condado / Imperial","951":"Riverside","909":"San Bernardino","949":"Orange County","714":"Orange County","657":"Orange County","213":"Los Ángeles","323":"Los Ángeles","310":"Los Ángeles","818":"Los Ángeles","626":"Los Ángeles","562":"Los Ángeles","747":"Los Ángeles","661":"Los Ángeles (norte)"};
var zonaTel = t => { const d = String(t||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,""); if (d.length !== 10) return ""; return ZONA_TEL[d.slice(0,3)] || "Fuera del sur de California ("+d.slice(0,3)+")"; };
/* Leads de anuncios de Nueva York (el link se llama «… Bronx», «… Nueva York», «… Queens», etc.): azules y con aviso arriba,
   para que las telemarketers sepan que son de allá */
const zonaNYLead = l => { const r = String((S.juegos?.[l && l.code] || {}).ref || ""); const m = r.match(/\b(bronx|queens|brooklyn|manhattan|staten island|yonkers|nueva york|new york)\b/i); return m ? m[1] : ""; };
const nyBanner = l => { const z = zonaNYLead(l); if (!z) return ""; const zz = z.toUpperCase(); return `<div class="m" style="display:inline-block;background:#dbe6ff;color:#13306e;border:1px solid #1d4ed8;font-weight:800;padding:2px 8px;border-radius:6px;margin-bottom:4px">🗽 ${/^(NUEVA|NEW) YORK$/.test(zz) ? "NUEVA YORK" : esc(zz) + " · Nueva York"}</div>`; };
/* Aviso de «Ya es cliente» con lo que ya está en memoria (venta aprobada o la nota). No quita el lead de la lista. */
function marcaClienteLead(l){ const LZ = window.LeadsZona; const m = LZ && LZ.marcaYaCliente ? LZ.marcaYaCliente(l, S.appts) : null; if (!m) return "";
  const extra = [m.cuenta ? "cuenta "+m.cuenta : "", m.lugar].filter(Boolean).join(" · ");
  return `<div class="m" style="font-weight:800;color:#92400e">⚠️ Ya es cliente${extra ? " · "+esc(extra) : ""}. Se puede volver a llamar y agendar.</div>`; }
function volverLeadHtml(l){ const v = String(l.volver||"").slice(0,10); if (!v && l.status!=="llamado") return "";
  if (!v) return `<div class="m" style="font-weight:800;color:#1d4ed8">📞 Ya se llamó · pendiente de cita</div>`;
  let etiqueta = v; try { if (typeof laToMs==="function" && typeof fmt==="function") etiqueta = fmt(laToMs(v,"12:00"),{weekday:"short",day:"numeric",month:"short"}); } catch {}
  const hoy = typeof today==="function" ? today() : ""; const tono = hoy && v<hoy ? "#b91c1c" : "#b45309"; const cola = hoy && v<hoy ? " · atrasado" : (v===hoy ? " · hoy" : "");
  return `<div class="m" style="font-weight:800;color:${tono}">📅 Volver a llamar ${esc(etiqueta)}${cola}</div>`; }
const leadItem = ([id,l]) => `<button class="item" data-lead="${id}" style="border-left:5px solid ${zonaNYLead(l) ? "#1d4ed8" : leadColor(l)};${zonaNYLead(l) ? "background:#f3f7ff" : ""}"><div>${nyBanner(l)}<div class="t">${esc(l.name)} ${typeof etiquetaCita==="function"?etiquetaCita("", l.tel, "", l.name):""}</div><div class="m" style="display:flex;gap:4px;flex-wrap:wrap;margin:3px 0">${origenTag(l)}${socioTag(l.socioId)}</div><div class="m">${telFmt(l.tel)}${zonaTel(l.tel)?` · 📍 ${esc(zonaTel(l.tel))}`:""} · ${l.kind==="hoja" ? "📋 De la hoja" : "🎁 "+esc(l.prize)}${l.quiz?" · "+esc(l.quiz):""}</div>${otrasVeces(id).length?`<div class="m" style="color:var(--warn);font-weight:700">🔁 Ya estaba en ${otrasVeces(id).length} programa(s)</div>`:""}${l.kind==="ref" ? "" : leadInt(l)}${volverLeadHtml(l)}${marcaClienteLead(l)}<div class="m">${viene(l)} ${esc(l.ref||"—")} · aplicó ${fmt(l.at,{weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}${l.socioId!==S.uid?" · para "+esc(memberName(l.socioId)):""}</div></div><span class="tag ${l.status==="nuevo"?"tg-warn":l.status==="cita"?"tg-good":l.status==="llamado"?"tg-warn":"tg-mute"}">${JG_ST[l.status]||l.status}</span></button>`;
function raizDe(code){ let c = code, k = 0; while (S.juegos?.[c]?.padre && S.juegos[S.juegos[c].padre] && k++ < 10) c = S.juegos[c].padre; return c; }
function gruposLeads(leads){ const g = {};
  leads.forEach(([id,l]) => { const r = window.Origen ? Origen.raizRef(l.code, S.juegos) : raizDe(l.code); const j = S.juegos?.[r] || {}; const x = g[r] ||= {code:r, ref: j.ref || l.ref || "Sin cliente", prog: progName(j.pid || l.pid), socio: j.socioId || l.socioId, items:[], nuevos:0, last:0};
    x.items.push([id,l]); if (l.status==="nuevo" && !propioLead(l)) x.nuevos++; x.last = Math.max(x.last, l.at||0); });
  Object.values(g).forEach(x => x.items.sort((a,b) => window.LeadsZona && LeadsZona.ordenPorLlamar ? LeadsZona.ordenPorLlamar(a[1], b[1], typeof today==="function" ? today() : "") : ((a[1].status==="nuevo"?0:1) - (b[1].status==="nuevo"?0:1) || (b[1].at||0) - (a[1].at||0))));
  return Object.values(g).sort((a,b) => (b.nuevos?1:0) - (a.nuevos?1:0) || b.last - a.last); }
/* ===== Resultados de los anuncios (Meta): de cada link, cuántos entraron, jugaron, dejaron datos, citas, demos, ventas y referidos ===== */
/* Distribuidores y emprendedores pueden hacer sus anuncios en Meta (Katerine se lo puede quitar a alguien en su perfil) */
const puedeAds = () => role()==="socio" && S.me?.anuncios !== false;
/* Gasto de Meta que se actualiza solo: una tarea programada lee cada mañana lo gastado en Meta y lo guarda en gasto-meta.json
   {at, por:{codigoDelJuego: acumuladoDesdeElInicio}, historial:{"AAAA-MM-DD":{codigo:acumulado}}}. Se vuelve a leer cada 10 minutos. */
function cargarMetaG(){ const ahora = Date.now(); if (S.metaGPid || (S.metaGAt && ahora - S.metaGAt < 10*60e3)) return; S.metaGAt = ahora;
  S.metaGPid = fetch("gasto-meta.json?t=" + ahora, {cache:"no-store"}).then(r => r.ok ? r.json() : null).then(d => { S.metaGPid = null;
    if (d && d.por && (!S.metaG || d.at !== S.metaG.at)){ S.metaG = d; try { render(); } catch {} } }).catch(() => { S.metaGPid = null; }); }
/* ===== Anuncios de venta directa (ej. la Tabla de bambú): no traen prospectos a Lunaya, llevan a una página para comprar.
   Lo invertido, cuántos dieron clic y cuántos llegaron a la página llegan solos de Meta cada mañana (gasto-meta.json → otros).
   Las compras: si la página avisa a Meta, llegan solas; si no, Katerine las pone con ✏️ (config/main.adDir[k] = {compras, monto}). */
function ventaDirCard(){ cargarMetaG(); const O = (S.metaG && S.metaG.otros) || []; if (!O.length) return "";
  const D = (S.config && S.config.adDir) || {}; const m2 = n => "$" + (+n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
  const cu = (g, n) => g && n ? m2(g/n) : "—"; const f = S.metaG.at ? new Date(S.metaG.at).toLocaleString("es-US",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}) : "";
  const rows = O.map(o => { const d = D[o.k] || {}; const manual = d.compras !== undefined && d.compras !== null && d.compras !== "";
    const compras = manual ? +d.compras : (+o.compras||0), monto = (d.monto !== undefined && d.monto !== null && d.monto !== "") ? +d.monto : (+o.monto||0);
    return `<tr><td><b>${esc(o.n||o.k)}</b>${o.activo===false?`<div class="note" style="font-size:10px">en pausa</div>`:""}</td><td class="n">${m2(o.gasto)}</td><td class="n">${o.clics||0}</td><td class="n">${o.llegaron||0}</td><td class="n">${compras}${manual?`<div class="note" style="font-size:10px">a mano</div>`:""}</td><td class="n">${m2(monto)}</td><td class="n">${cu(o.gasto, o.llegaron||o.clics)}</td><td class="n">${cu(o.gasto, compras)}</td><td><button class="btn small ghost" data-addir="${esc(o.k)}" style="padding:2px 8px">✏️</button></td></tr>`; }).join("");
  return `<div class="card" style="border-left:6px solid #0f766e"><h2>🛒 Anuncios de venta directa</h2>
    <p class="note" style="margin-top:-6px">Anuncios que llevan a una página para comprar (no traen prospectos). Lo invertido, los clics y los que llegaron a la página se actualizan solos desde Meta cada mañana${f?` · última vez ${f}`:""}. Las compras se cuentan solas si la página le avisa a Meta; si no, ponlas con ✏️.</p>
    <div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>Anuncio</th><th class="n">Invertido</th><th class="n">Clics</th><th class="n">Llegaron a la página</th><th class="n">Compras</th><th class="n">Vendido</th><th class="n">Costo por visita</th><th class="n">Costo por compra</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>`; }
function bindVentaDir(){ document.querySelectorAll("[data-addir]").forEach(b => b.onclick = () => { const k = b.dataset.addir, o = ((S.metaG && S.metaG.otros) || []).find(x => x.k===k) || {}, d = ((S.config.adDir||{})[k]) || {};
  openModal(`<h3>✏️ Compras · ${esc(o.n||k)}</h3><p class="note" style="margin-top:-6px">Pon el <b>total</b> desde que empezó el anuncio. Deja vacío para que se cuente solo desde Meta.</p>
    <div class="grid2"><label class="f">Compras<input class="i" type="number" inputmode="numeric" min="0" step="1" id="dir-c" value="${d.compras ?? ""}" placeholder="automático"></label><label class="f">Vendido ($)<input class="i" type="number" inputmode="decimal" min="0" step="0.01" id="dir-m" value="${d.monto ?? ""}" placeholder="automático"></label></div>
    <div class="row"><button class="btn" id="dir-ok">Guardar</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => { $("#dir-ok").onclick = async () => {
      const c = $("#dir-c").value.trim(), m = $("#dir-m").value.trim(); const v = {at:Date.now()}; if (c!=="") v.compras = Math.max(0, Math.round(+c)); if (m!=="") v.monto = Math.max(0, Math.round(+m*100)/100);
      try { await S.db.doc("config/main").update(new firebase.firestore.FieldPath("adDir", k), (c==="" && m==="") ? firebase.firestore.FieldValue.delete() : v); closeModal(); toast("Guardado"); } catch(e){ writeErr(e); } }; }); }); }
function anunciosResCard(ads, opt={}){ if (!(role()==="admin" || (window.esAsist && esAsist()) || puedeAds())) return "";
  const tit0 = opt.nombre ? `📊 Resultados de los anuncios de ${esc(opt.nombre)}` : "📊 Resultados de los anuncios";
  if (!ads.length) return `<div class="card" style="border-left:6px solid #be185d"><h2>${tit0}</h2><div class="empty">Todavía no hay anuncios de Meta en este reporte.</div></div>`;
  if (!opt.ro && !opt.emp && S.isOwner) setTimeout(() => publicarAdPub(ads), 0);
  const p = opt.p || (["semana","mes","mesant","todo"].includes(S.f.adp) ? S.f.adp : "todo"); const rg = p==="todo" ? [0, Infinity] : range(p); const enR = t => t >= rg[0] && t < rg[1];
  /* Ver el total o un solo juego (Ruleta, Raspa y gana, Tiro al regalo…). La copia de solo lectura siempre es el total. */
  const tipoAd = j => j.tipo || "ruleta"; const tiposAd = [...new Set(ads.map(([,j]) => tipoAd(j)))];
  /* Zona: los juegos cuyo nombre dice Bronx, Queens, Yonkers, Nueva York… son de Nueva York; el resto, San Diego */
  const esNYAd = j => /\b(bronx|queens|brooklyn|manhattan|staten island|yonkers|nueva york|new york|nyc)\b/i.test(String(j.ref||""));
  const hayNY = ads.some(([,j]) => esNYAd(j)) && ads.some(([,j]) => !esNYAd(j));
  const ZN = {ny:{e:"🗽", n:"Nueva York"}, sd:{e:"🌴", n:"San Diego"}};
  const tsel = !opt.ro && ((tiposAd.length > 1 && tiposAd.includes(S.f.adt)) || (hayNY && ZN[S.f.adt])) ? S.f.adt : "";
  const todosAds = ads; if (tsel) ads = ads.filter(([,j]) => ZN[tsel] ? (tsel==="ny") === esNYAd(j) : tipoAd(j)===tsel);
  /* Cada cita queda con el prospecto que la originó: por el «📅 Agendar cita» del prospecto o, si se agendó o se le pasó
     a otra persona del territorio sin ese botón, por el mismo teléfono (cita hecha después de que jugó). */
  const citaAdT = a => window.Origen && Origen.fechaCita ? Origen.fechaCita(a) : +(a.when || a.createdAt) || 0;
  const ventaAdT = a => window.Origen && Origen.fechaVenta ? Origen.fechaVenta(a) : +(a.resultAt || a.saleStatusAt || a.when || a.createdAt) || 0;
  const primero = citasDeProspectos(); if (!opt.ro && !opt.emp) S.adCodesRep = ads.map(([c]) => c);
  /* Cada cosa cuenta en su día (hora del Pacífico): prospectos = el día que jugaron; citas, demos y referidos = el día de la cita; ventas = el día en que se registró la venta */
  const rows = ads.map(([c,j]) => { const ls = Object.values(S.leads||{}).filter(l => l.code===c && l.kind==="jugador" && enR(l.at||0));
    const apT = Object.entries(primero).filter(([id,x]) => x.code===c && S.appts[id]).map(([id]) => S.appts[id]);
    const ap = apT.filter(a => enR(citaAdT(a)));
    const vt = apT.filter(a => esVentaAd(a) && enR(ventaAdT(a))), vs = vt.filter(a => (a.saleStatus||"pendiente")!=="cancelada"), dm = ap.filter(esDemoAd);
    const citas = p==="todo" ? Math.max(ap.length, ls.filter(l => l.status==="cita").length) : ap.length, demos = dm.length;
    return {c, n: j.ref||"Anuncio", vis: p==="todo" ? (j.vis||0) : null, jug: p==="todo" ? (j.jug||0) : null, leads: ls.length, llamados: ls.filter(l => (l.intentos||[]).length || l.status!=="nuevo").length, citas, demos, ventas: vt.length, canc: vt.length - vs.length, monto: vt.reduce((t,a) => t+(+a.amount||0), 0), aprob: vs.filter(a => a.saleStatus==="aprobada").length, montoAp: vs.filter(a => a.saleStatus==="aprobada").reduce((t,a) => t+(+a.amount||0), 0), refs: dm.reduce((t,a) => t+(+a.refsDemo||0), 0), comp: ls.filter(leadCompartido).length, compCitas: ls.filter(l => leadCompartido(l) && l.status==="cita").length}; })
    .filter(x => x.leads || x.vis || x.citas || x.demos || x.ventas).sort((a,b) => b.leads - a.leads || b.ventas - a.ventas);
  /* Ajustes a mano de Dirección (solo en «Desde el inicio»): si pusiste un número, ese manda sobre el automático */
  const AJ = (S.config && S.config.adAjuste) || {}; const AJK = ["leads","llamados","citas","demos","ventas","monto","aprob","montoAp","refs"];
  if (p==="todo") rows.forEach(x => { const a = AJ[x.c]; if (!a) return; x.auto = {}; AJK.forEach(k => { if (a[k]!==undefined && a[k]!==null && a[k]!==""){ x.auto[k] = x[k]; x[k] = +a[k]; } }); x.ajustado = Object.keys(x.auto).length > 0; });
  const G = (S.config && S.config.adGasto) || {}; cargarMetaG(); const MG = S.metaG || null;
  /* Lo invertido: lo que llega solo de Meta cada mañana (gasto-meta.json) manda si es más nuevo que lo que se puso a mano */
  const gOf = c => { const a = MG && MG.por && MG.por[c], m = G[c]; if (a !== undefined && a !== null && (!m || (MG.at||0) > (+m.at||0))) return +a || 0; return +(m && m.m) || 0; }; const esAdm = role()==="admin" && !opt.ro && !opt.emp;
  const todoP = p==="todo"; const m2 = n => "$" + (+n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}); const cu = (g, n) => g && n ? m2(g/n) : "—";
  const GA = ads.reduce((t,[c]) => t + gOf(c), 0); /* acumulado desde el inicio: nunca se muestra como si fuera solo del periodo */
  /* Lo invertido del periodo sale del historial diario. Si no hay corte al inicio, se muestra desde el primer corte y, aparte, el acumulado. */
  let GP = null; const diaCorto = d => fmt(laToMs(d,"00:00"), {day:"numeric", month:"short"});
  if (!todoP){ const [ini, fin] = periodBounds(p, today()); const codes = ads.map(([c]) => c); const cur = {}; codes.forEach(c => { cur[c] = gOf(c); });
    /* Sin el archivo de Meta todavía no hay corte: «—», no $0. Un anuncio de Meta nunca se toma como monto fijo. */
    const fijo = (c, d) => { if (!MG) return false; const deMeta = !!(MG.por && MG.por[c] !== undefined && MG.por[c] !== null); if (deMeta) return false; const man = G[c]; if (!man) return true; return +man.at < laToMs(d,"00:00"); };
    GP = (MG && window.Origen && Origen.gastoPeriodo) ? Origen.gastoPeriodo({hist: MG.historial, cur, codes, ini, fin, hoy: today(), fijo}) : {modo:"sin", per:{}, total:null}; }
  rows.forEach(x => { const v = GP ? (GP.modo==="sin" ? null : GP.per[x.c]) : gOf(x.c); x.g = (v===undefined || v===null) ? null : v; });
  const GT = GP ? (GP.modo==="sin" ? 0 : GP.total) : GA;
  const T = rows.reduce((t,x) => { ["vis","jug","leads","llamados","citas","demos","ventas","canc","monto","aprob","montoAp","refs","comp","compCitas"].forEach(k => t[k] = (t[k]||0) + (x[k]||0)); return t; }, {});
  /* Resumen editado a mano por Dirección (solo «Desde el inicio»): lo que escribió manda sobre la suma automática */
  const usarRS = window.Origen && Origen.usarResumenAd ? Origen.usarResumenAd(!!S.isOwner, !!opt.emp) : (!!S.isOwner && !opt.emp);
  const RS = Object.assign({}, (todoP && usarRS && !tsel) ? ((S.config && S.config.adResumen) || {}) : {});
  if (RS.gasto !== undefined && MG && (MG.at||0) > (+RS.at||0)) delete RS.gasto; /* el total invertido de Meta es más nuevo que el escrito a mano */
  if (todoP && usarRS && !tsel){ S.adAutoT = {}; ["leads","citas","demos","ventas","monto","aprob","montoAp","refs"].forEach(k => S.adAutoT[k] = T[k]||0);
    const R0 = (S.config && S.config.adResumen) || {}; if (S.isOwner && Object.keys(R0).some(k => k!=="at" && k!=="base") && !R0.base && !S.adBaseMig && S.cfgLoaded){ S.adBaseMig = true;
      S.db.doc("config/main").set({adResumen:{base:{...S.adAutoT}}}, {merge:true}).catch(e => console.log(e)); } }
  const APPL = window.Origen && Origen.aplicarResumenAd ? Origen.aplicarResumenAd(T, GT, RS, !!(todoP && usarRS && !tsel)) : {TS:{...T}, GS:GT};
  const TS = APPL.TS, GS = APPL.GS;
  const pc = (a, b) => b ? Math.round(a*100/b)+"%" : "—"; const cel = v => v===null ? "—" : v;
  const gastoLbl = !GP ? "💵 Invertido en total" : GP.modo==="exacto" ? "💵 Invertido en el periodo" : GP.modo==="parcial" ? ("💵 Invertido desde el "+diaCorto(GP.desde)) : "💵 Invertido (sin corte de este periodo)";
  const gastoSub = !GP ? (esAdm ? "toca el monto en la tabla para cambiarlo" : "desde el inicio") : GP.modo==="exacto" ? ("gasto del periodo · acumulado: "+m2(GA)) : GP.modo==="parcial" ? ("desde "+diaCorto(GP.desde)+": "+m2(GS)+" · acumulado: "+m2(GA)) : ("acumulado: "+m2(GA));
  const gastoNum = GP && GP.modo==="sin" ? "—" : m2(GS);
  const lbl = {semana:"Esta semana", mes:"Este mes", mesant:"Mes anterior", todo:"Desde el inicio"};
  const tit = (opt.nombre ? `📊 Resultados de los anuncios de ${esc(opt.nombre)}` : "📊 Resultados de los anuncios") + (tsel ? ` · ${(ZN[tsel]||TI(tsel)).e} ${esc((ZN[tsel]||TI(tsel)).n)}` : "");
  const chipsT = (tiposAd.length > 1 || hayNY) && !opt.ro ? `<div class="chips" style="margin:-2px 0 8px"><button class="chip ${tsel?"":"on"}" data-adt="">📊 Total</button>${hayNY ? ["sd","ny"].map(z => `<button class="chip ${tsel===z?"on":""}" data-adt="${z}">${ZN[z].e} ${ZN[z].n}</button>`).join("") : ""}${(tiposAd.length > 1 ? tiposAd : []).map(t => `<button class="chip ${tsel===t?"on":""}" data-adt="${t}">${TI(t).e} ${esc(TI(t).n)}</button>`).join("")}</div>` : "";
  const tmCard = (S.isOwner && !opt.ro && !opt.emp) ? citasTMAds(todosAds, ads, tsel, enR, primero) : "";
  const kbJ = (S.isOwner && !opt.ro && !opt.emp) ? Math.round(pesoJuegosAd()/1024) : 0;
  const aligerarBtn = kbJ > 150 ? `<div class="row" style="margin:10px 0 0"><button class="btn small" data-aligerar="1">⚡ Hacer que los juegos carguen más rápido</button><span class="note">Las fotos de tus juegos de anuncios pesan ${kbJ} KB; se achican sin que cambie cómo se ven.</span></div>` : "";
  return `<div class="card" style="border-left:6px solid #be185d"><h2>${tit} <div class="chips">${Object.entries(lbl).map(([v,l]) => `<button class="chip ${p===v?"on":""}" data-adp="${v}">${l}</button>`).join("")}</div></h2>
    ${chipsT}<p class="note" style="margin-top:-6px">Por cada link de Meta.${MG && MG.at ? ` 💵 Lo invertido se actualiza solo desde Meta cada mañana (última vez ${new Date(MG.at).toLocaleString("es-US",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}).` : ""} Las citas, demos y ventas cuentan las que salieron del prospecto: agendadas con «📅 Agendar cita» o con su mismo teléfono, aunque se le hayan pasado a otra persona. 📅 Cada cosa cuenta en su día, en hora del Pacífico: los prospectos, el día en que jugaron; las citas, demostraciones y referidos, el día de la cita; <b>las ventas hechas, el volumen hecho, las ventas aprobadas y el volumen aprobado, el día en que se registró la venta</b>. Las ventas hechas incluyen las canceladas; una cita con venta cuenta como demostración.${p!=="todo"?" Entraron y jugaron solo se ven en «Desde el inicio». 💵 Lo invertido de cada periodo sale del historial diario de Meta (corte de cada mañana, desde el 6 dic). Si no hay corte al inicio, se muestra lo gastado desde el primer corte y, aparte, el acumulado: el acumulado nunca es el gasto del periodo.":""}</p>
    ${esAdm ? `<div class="row" style="justify-content:flex-end;margin-bottom:6px"><button class="btn small ghost" id="adrev" style="padding:2px 10px">🔍 Revisar ventas</button><button class="btn small ghost" id="adexcl" style="padding:2px 10px">🚫 Lista para excluir en Meta</button></div>` : ""}${esAdm && todoP && !tsel ? `<div class="row" style="justify-content:flex-end;margin-bottom:6px">${Object.keys(RS).length ? `<span class="tag tg-warn">✏️ resumen ajustado</span>` : ""}<button class="btn small ghost" id="adrecount" style="padding:2px 10px">🔄 Recontar con todo Lunaya</button><button class="btn small ghost" id="adres" style="padding:2px 10px">✏️ Editar resumen</button></div>` : ""}<div class="tiles"><div class="tile"><b>${gastoNum}</b><span>${gastoLbl}</span><small>${gastoSub}</small></div>${todoP && GS ? `<div class="tile"><b>${cu(GS, TS.leads)}</b><span>Por prospecto</span></div><div class="tile"><b>${cu(GS, TS.citas)}</b><span>Por cita</span></div><div class="tile"><b>${cu(GS, TS.ventas)}</b><span>Por venta</span><small>${TS.monto ? "por cada $1 invertido entraron "+money((TS.monto||0)/GS) : ""}</small></div>` : ""}<div class="tile"><b>${TS.leads||0}</b><span>Prospectos</span></div><div class="tile"><b>${TS.citas||0}</b><span>Citas</span><small>${pc(TS.citas||0, TS.leads||0)} de los prospectos</small></div><div class="tile"><b>${TS.demos||0}</b><span>Demostraciones</span><small>${pc(TS.demos||0, TS.citas||0)} de las citas</small></div><div class="tile"><b>${TS.ventas||0}</b><span>Ventas hechas</span><small>${money(TS.monto||0)} en volumen${T.canc ? ` · incluye ${T.canc} cancelada${T.canc>1?"s":""}` : ""}</small></div><div class="tile"><b>${TS.aprob||0}</b><span>Ventas aprobadas</span><small>${money(TS.montoAp||0)} aprobado</small></div><div class="tile"><b>${TS.refs||0}</b><span>Referidos de esas visitas</span></div></div>
    ${T.comp ? `<p class="note" style="margin:8px 0 0">🔗 <b>Compartidos por WhatsApp:</b> ${T.comp} de los prospectos (y ${T.compCitas||0} de las citas) llegaron porque alguien que vio el anuncio le pasó el juego. Ya están sumados en los totales de Meta.</p>` : ""}
    ${!opt.ro && rows.length ? `<p class="note" style="margin:8px 0 0">Toca el nombre de una campaña para abrirla en Por zona.</p>` : ""}${rows.length ? `<div class="tbl-wrap" style="margin-top:10px"><table><thead><tr><th>Anuncio</th><th class="n">Invertido</th><th class="n">Entraron</th><th class="n">Jugaron</th><th class="n">Prospectos</th><th class="n">Llamados</th><th class="n">Citas</th><th class="n">Demos</th><th class="n">Ventas hechas</th><th class="n">Volumen hecho</th><th class="n">Aprobadas</th><th class="n">Volumen aprobado</th><th class="n">Referidos</th></tr></thead><tbody>${rows.map(x => `<tr${(!opt.ro && window.LeadsZona && LeadsZona.filaActiva(S.f && S.f.adCamp, x.c, x.n, S.anuncios)) ? ' style="background:var(--accent-soft)"' : ""}><td>${window.LeadsZona ? LeadsZona.nombreHtml(!!opt.ro, x.c, x.n, esc) : "<b>" + esc(x.n) + "</b>"}${x.ajustado ? ` <span class="tag tg-warn" title="Tiene números puestos a mano">✏️ ajustado</span>` : ""}${esAdm && todoP ? ` <button class="btn small ghost" data-adaj="${x.c}" style="padding:1px 8px">✏️ Editar</button>` : ""}${S.isOwner && !opt.ro ? ` <button class="btn small ghost" data-addup="${x.c}" style="padding:1px 8px">⧉ Duplicar</button>` : ""}${todoP && x.g && x.leads ? `<div class="note">${cu(x.g, x.leads)} por prospecto${x.citas ? " · "+cu(x.g, x.citas)+" por cita" : ""}</div>` : ""}</td><td class="n">${GP ? ((x.g===null ? "—" : m2(x.g)) + (x.g===null ? `<div class="note" style="font-size:10px">sin corte</div>` : GP.modo==="parcial" ? `<div class="note" style="font-size:10px">desde ${diaCorto(GP.desde)}</div>` : "")) : (esAdm ? `<button class="btn small ghost" data-adg="${x.c}" style="padding:2px 8px">${x.g ? m2(x.g) : "＋ poner"}</button>` : (x.g ? m2(x.g) : "—"))}${!GP && G[x.c] && G[x.c].at ? `<div class="note" style="font-size:10px">al ${fmt(G[x.c].at,{day:"numeric",month:"short"})}</div>` : ""}</td><td class="n">${cel(x.vis)}</td><td class="n">${cel(x.jug)}</td><td class="n">${x.leads}${x.comp ? `<br><small style="color:#92400e">🔗 ${x.comp} compartidos</small>` : ""}</td><td class="n">${x.llamados}</td><td class="n">${x.citas}</td><td class="n">${x.demos}</td><td class="n">${x.ventas}</td><td class="n">${money(x.monto)}</td><td class="n">${x.aprob}</td><td class="n">${money(x.montoAp)}</td><td class="n">${x.refs}</td></tr>`).join("")}<tr class="total"><td>Total</td><td class="n">${GP && GP.modo==="sin" ? "—" : m2(GT)}${GP && GP.modo==="parcial" ? `<div class="note" style="font-size:10px">desde ${diaCorto(GP.desde)}: ${m2(GT)} · acumulado: ${m2(GA)}</div>` : GP && GP.modo==="sin" ? `<div class="note" style="font-size:10px">acumulado: ${m2(GA)}</div>` : ""}</td><td class="n">${p==="todo"?T.vis:"—"}</td><td class="n">${p==="todo"?T.jug:"—"}</td><td class="n">${T.leads}</td><td class="n">${T.llamados}</td><td class="n">${T.citas}</td><td class="n">${T.demos}</td><td class="n">${T.ventas}</td><td class="n">${money(T.monto)}</td><td class="n">${T.aprob}</td><td class="n">${money(T.montoAp)}</td><td class="n">${T.refs}</td></tr></tbody></table></div>` : `<div class="empty">Todavía no hay prospectos, citas ni ventas de anuncios en este periodo.</div>`}${aligerarBtn}${tmCard}</div>`; }
/* ===== LEADS ZONA
   Lista completa de leads de una campaña o zona, dentro de Leads de Meta.
   Lee S.leads y S.appts, que ya están en memoria. No pide nada a Firestore. */
function leadsZonaCard(ads, uid) {
  const LZ = window.LeadsZona; if (!LZ) return "";
  const f = (S && S.f) || {};
  const cubo = ["pendiente", "cita", "venta"].includes(f.adCubo) ? f.adCubo : "todos";
  const v = LZ.armar({ leads: S.leads, appts: S.appts, juegos: S.juegos, anuncios: S.anuncios, ads: ads == null ? undefined : ads, uid: uid || "", camp: f.adCamp || "", cubo });
  if (!v.campanas.length) return `<div class="card" id="ad-leads" style="border-left:6px solid #be185d"><h2>Por zona</h2><div class="empty">Todavía no hay campañas de Meta en este perfil.</div></div>`;
  const cuando = t => t ? fmt(t, {weekday:"short", day:"numeric", month:"short", year:"numeric", hour:"numeric", minute:"2-digit"}) : "";
  const peso = ok => ok ? "tg-good" : "tg-mute";
  const chipsZ = `<div class="chips" style="margin:8px 0">${`<button type="button" class="chip ${v.camp?"":"on"}" data-adcamp="">Todas <b>${v.total}</b></button>` + v.grupos.map(g => `<button type="button" class="chip ${v.camp===g.chip || g.campañas.some(c => c.code===v.camp) ? "on" : ""}" data-adcamp="${esc(g.chip)}">${esc(g.etiqueta)} <b>${g.n}</b></button>`).join("")}</div>`;
  const gSel = v.grupos.find(g => g.chip===v.camp || g.key===v.camp || g.campañas.some(c => c.code===v.camp));
  const sub = gSel && gSel.campañas.length > 1 ? `<div class="chips" style="margin:0 0 8px">${`<button type="button" class="chip ${v.camp===gSel.key?"on":""}" data-adcamp="${esc(gSel.key)}">Toda la zona <b>${gSel.n}</b></button>` + gSel.campañas.map(c => `<button type="button" class="chip ${v.camp===c.code?"on":""}" data-adcamp="${esc(c.code)}">${esc(c.nombre)} <b>${c.n}</b></button>`).join("")}</div>` : "";
  const opc = [`<option value="" ${v.camp?"":"selected"}>Todas (${v.total})</option>`];
  v.grupos.forEach(g => {
    if (g.campañas.length === 1 && !g.zona) opc.push(`<option value="${esc(g.campañas[0].code)}" ${v.camp===g.campañas[0].code?"selected":""}>${esc(g.etiqueta)} (${g.n})</option>`);
    else opc.push(`<option value="${esc(g.key)}" ${v.camp===g.key || g.campañas.some(c => c.code===v.camp)?"selected":""}>${esc(g.etiqueta)} (${g.n})</option>`);
  });
  const R = v.resumen;
  const dinero = typeof money==="function" ? money(R.monto || 0) : ("$" + (R.monto || 0));
  const chipsCubo = `<div class="chips" style="margin:0 0 8px">${LZ.CUBOS.map(([k,l]) => `<button type="button" class="chip ${v.cubo===k?"on":""}" data-adcubo="${k}">${l} <b>${v.cuentas[k] || 0}</b></button>`).join("")}</div>`;
  const filas = v.lista.map(x => `<button type="button" class="item" data-lead="${esc(x.id)}" style="border-left:5px solid ${x.venta ? "var(--good)" : x.cita ? "var(--warn)" : "var(--muted)"}"><div style="min-width:0"><div class="t">${esc(x.nombre)}${x.yaCliente ? ` <span class="tag tg-warn">⚠️ Ya es cliente</span>` : ""}</div><div class="m">${esc(x.zona || "Sin zona")} · ${esc(x.campana)} · Llegó ${cuando(x.llego) || "sin fecha"}</div><div class="m">${x.tel ? esc(telFmt(x.tel)) : "Sin teléfono"}${x.nota ? " · " + esc(x.nota) : ""}</div>${x.cubo==="pendiente" ? `<div class="m" style="font-weight:800;color:#1d4ed8">${esc(x.estado)}${x.volver ? " · volver a llamar " + esc(x.volver) : ""}${x.yaCliente ? " · se puede agendar" : ""}</div>` : ""}<div class="m" style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px"><span class="tag ${peso(x.respondio)}">${esc(x.respondioTxt)}</span><span class="tag ${x.citaCancelada ? "tg-bad" : peso(x.cita)}">${esc(x.citaTxt)}</span><span class="tag ${peso(x.demo)}">${esc(x.demoTxt)}</span><span class="tag ${x.ventaCancelada ? "tg-bad" : peso(x.venta)}">${esc(x.ventaTxt)}</span></div></div></button>`).join("");
  return `<div class="card" id="ad-leads" style="border-left:6px solid #be185d"><h2>Por zona <span class="note">${esc(v.titulo)}</span></h2>
    <p class="note" style="margin-top:-6px">Elige la zona o la campaña. <b>Pendientes</b> junta los de Nuevos y los de Seguimiento: los que no se han llamado y los que ya se llamaron y todavía no son cita, también si dicen Ya es cliente. Cada uno dice si respondió, si se sacó cita, si hubo demostración y si se vendió. Toca el nombre para volver a llamarlo o agendar.</p>
    <label class="f">Zona o campaña<select class="i" id="lz-camp">${opc.join("")}</select></label>
    ${chipsZ}${sub}${chipsCubo}
    <div class="tiles" style="margin:8px 0"><div class="tile acc"><b>${R.leads}</b><span>Leads que llegaron</span><small>${esc(v.titulo)}</small></div></div>
    ${filas ? `<div class="list" id="ad-lista">${filas}</div>` : `<div class="empty">Todavía no ha llegado nadie de esta zona.</div>`}
    <div class="card" id="ad-resumen" style="margin-top:12px;border:1px solid var(--line);box-shadow:none"><h2>Resumen · ${esc(v.titulo)}</h2>
      <div class="tiles"><div class="tile"><b>${R.leads}</b><span>Leads que llegaron</span></div><div class="tile"><b>${R.citas}</b><span>Citas</span>${R.citasCanceladas ? `<small>${R.citasCanceladas} se cancelaron</small>` : ""}</div><div class="tile"><b>${R.demos}</b><span>Demostraciones</span></div><div class="tile"><b>${R.ventas}</b><span>Ventas</span><small>${esc(dinero)}${R.canceladas ? ` · ${R.canceladas} cancelada${R.canceladas>1?"s":""} no entra${R.canceladas>1?"n":""}` : ""}</small></div></div>
    </div></div>`;
}
/* ===== /LEADS ZONA ===== */
/* ===== Juegos más livianos: las fotos van dentro de la base, y si pesan mucho el juego tarda en abrir en Instagram/Facebook.
   Achica (sin cambiar cómo se ven en el celular) la imagen de arriba de cada link de anuncio y las fotos de su programa. */
async function achicarFoto(d, maxW, q, minLen){ if (!/^data:image\//.test(d||"") || d.length < minLen) return d;
  const im = await loadImg(d); const w0 = im.naturalWidth||im.width, h0 = im.naturalHeight||im.height; const W = Math.min(maxW, w0), H = Math.round(W*h0/w0);
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0,0,W,H); x.drawImage(im, 0, 0, W, H);
  const n = c.toDataURL("image/jpeg", q); return n.length < d.length * 0.9 ? n : d; }
const misJuegosAd = () => Object.entries(S.juegos||{}).filter(([,j]) => j && (j.anuncio || j.sorteo) && (j.socioId===S.uid || j.by===S.uid));
function pesoJuegosAd(){ let t = 0; const pids = new Set(); misJuegosAd().forEach(([,j]) => { t += (j.img||"").length; pids.add(j.pid); });
  pids.forEach(pid => { const P = S.programs?.[pid]; if (!P) return; t += (/^data:/.test(P.fondo||"") ? P.fondo.length : 0) + (P.prizes||[]).reduce((a,x) => a + (/^data:/.test(x.img||"") ? x.img.length : 0), 0); }); return t; }
async function aligerarJuegos(){ let antes = 0, despues = 0; const pids = new Set();
  for (const [c,j] of misJuegosAd()){ pids.add(j.pid); if (!j.img) continue; const n = await achicarFoto(j.img, 640, .72, 120000); antes += j.img.length; despues += n.length; if (n !== j.img){ await S.db.doc("juegos/"+c).update({img:n}); j.img = n; } }
  for (const pid of pids){ const P = S.programs?.[pid]; if (!P || P.owner !== S.uid) continue; const up = {};
    if (/^data:/.test(P.fondo||"")){ const n = await achicarFoto(P.fondo, 720, .65, 120000); antes += P.fondo.length; despues += n.length; if (n !== P.fondo) up.fondo = n; }
    let cambio = false; const pr = (P.prizes||[]).map(x => ({...x}));
    for (const x of pr){ if (!/^data:/.test(x.img||"")) continue; const n = await achicarFoto(x.img, 300, .7, 45000); antes += x.img.length; despues += n.length; if (n !== x.img){ x.img = n; cambio = true; } }
    if (cambio) up.prizes = pr; if (Object.keys(up).length){ await S.db.doc("programs/"+pid).update(up); Object.assign(P, up); } }
  return {antes, despues}; }
/* ===== Citas de telemarketing: de todas las que agendaron, cuántas salieron de prospectos de los anuncios =====
   Solo lo ve Katerine. Citas, demos y referencias: por el día de la cita. Ventas: por el día en que se registró (hora del Pacífico).
   «De prospectos» = citas agendadas desde un prospecto de los anuncios mostrados (con el selector, solo los de ese juego). */
/* Una cita con venta cuenta como demostración, aunque no la hayan marcado «hecha». Las ventas canceladas siguen contando como ventas hechas. */
const esDemoAd = a => !!a && a.tipoVisita!=="servicio" && (a.status==="hecha" || !!a.sale);
const esVentaAd = a => !!a && a.tipoVisita!=="servicio" && !!a.sale;
const telAd = v => { const d = String(v||"").replace(/\D/g,""); return d.length >= 10 ? d.slice(-10) : ""; };
/* {apptId: {code, at}}: el prospecto que originó cada cita. 1) la cita agendada desde el prospecto (el primero que la tuvo);
   2) si no, una cita con el mismo teléfono creada desde 1 día antes de que jugó (cubre las que se pasaron a otra persona del territorio) */
function citasDeProspectos(){
  const L = Object.values(S.leads||{}).filter(l => l && l.kind==="jugador").sort((a,b) => (a.at||0)-(b.at||0)); const o = {};
  L.forEach(l => { if (l.apptId && !o[l.apptId]) o[l.apptId] = {code:l.code, at:l.at||0}; });
  const porTel = {}; L.forEach(l => { const t = telAd(l.tel || l.phone); if (t) (porTel[t] = porTel[t] || []).push(l); });
  Object.entries(S.appts||{}).forEach(([id,a]) => { if (o[id] || !a || a.tipoVisita==="servicio") return; const ls = porTel[telAd(a.phone)]; if (!ls) return;
    const cr = +a.createdAt || +a.when || 0; const l = ls.filter(x => (x.at||0) <= cr + 864e5).pop(); if (l) o[id] = {code:l.code, at:l.at||0}; });
  /* Ventas que Katerine unió a mano a un prospecto desde «🔍 Revisar ventas» (config/main.adVinc = {apptId: leadId}) */
  const V = (S.config && S.config.adVinc) || {}; Object.entries(V).forEach(([id, lid]) => { const l = (S.leads||{})[lid]; if (l && S.appts && S.appts[id]) o[id] = {code:l.code, at:l.at||0}; });
  return o; }
/* 🔍 Revisar ventas: todas las ventas cuyo cliente se parece a un prospecto de estos anuncios (mismo teléfono o mismo nombre y apellido),
   y si el reporte la está contando o por qué no. Desde aquí se puede unir a mano. */
const nomAd = v => String(v||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z ]/g," ").split(/\s+/).filter(w => w.length > 1);
function revisarVentasAds(codes){ const primero = citasDeProspectos(); const L = Object.entries(S.leads||{}).filter(([,l]) => l && l.kind==="jugador" && codes.has(l.code));
  const porTel = {}, porNom = {}; L.forEach(([lid,l]) => { const t = telAd(l.tel||l.phone); if (t) porTel[t] = [lid,l]; const n = nomAd(l.name); if (n.length >= 2) porNom[n.slice(0,2).join(" ")] = [lid,l]; });
  const filas = []; Object.entries(S.appts||{}).forEach(([id,a]) => { if (!a || !a.sale || a.tipoVisita==="servicio") return;
    const n = nomAd(a.client); let m = porTel[telAd(a.phone)], como = "tel"; if (!m && n.length >= 2){ m = porNom[n.slice(0,2).join(" ")]; como = "nombre"; } if (!m) return;
    const [lid, l] = m, p = primero[id], ok = !!(p && codes.has(p.code)); let por = "";
    if (!ok){ if (p) por = `Está contada en otro link (${esc((S.juegos[p.code]||{}).ref||p.code)})`;
      else if (como==="nombre") por = "El teléfono de la cita no es el mismo del prospecto";
      else por = "La cita se hizo antes de que jugara"; }
    filas.push({id, a, lid, l, ok, por}); });
  filas.sort((x,y) => (+y.a.when||0) - (+x.a.when||0)); return filas; }
/* 🔄 Recontar con todo Lunaya: suma todas las citas que vienen de anuncios aunque no estén unidas al prospecto
   (las unidas por «Agendar cita» o por teléfono, más las marcadas como lead de Meta / «Anuncio Meta» en las notas). */
function recontarAds(codes){ const primero = citasDeProspectos(); const KEYS = [["leads","Prospectos"],["citas","Citas"],["demos","Demostraciones"],["ventas","Ventas hechas"],["monto","Volumen hecho ($)"],["aprob","Ventas aprobadas"],["montoAp","Volumen aprobado ($)"],["refs","Referidos de esas visitas"]];
  const esMeta = a => a.lead === "meta" || /^Anuncio Meta|amiga de [^·]*(meta|anuncio)/i.test(a.notes||"");
  const A = Object.entries(S.appts||{}).filter(([id,a]) => a && a.tipoVisita!=="servicio" && ((primero[id] && codes.has(primero[id].code)) || esMeta(a))).map(([,a]) => a);
  const vt = A.filter(esVentaAd), vs = vt.filter(a => (a.saleStatus||"pendiente")!=="cancelada"), ap = vs.filter(a => a.saleStatus==="aprobada"), dm = A.filter(esDemoAd);
  const L = Object.values(S.leads||{}).filter(l => l && l.kind==="jugador" && codes.has(l.code));
  const N = {leads:L.length, citas:Math.max(A.length, L.filter(l => l.status==="cita").length), demos:dm.length, ventas:vt.length, monto:vt.reduce((t,a) => t+(+a.amount||0),0), aprob:ap.length, montoAp:ap.reduce((t,a) => t+(+a.amount||0),0), refs:dm.reduce((t,a) => t+(+a.refsDemo||0),0)};
  const RS = (S.config && S.config.adResumen) || {}; const f = (k,v) => k.startsWith("monto") ? money(+v||0) : (+v||0);
  const mayor = {}; KEYS.forEach(([k]) => mayor[k] = Math.max(+N[k]||0, RS[k] !== undefined ? +RS[k] : 0));
  openModal(`<h3>🔄 Recontar con todo Lunaya</h3><p class="note" style="margin-top:-6px">Conté todas las citas que vienen de tus anuncios, también las que no quedaron unidas a su prospecto pero están marcadas como de Meta. Compara y elige.</p>
    <div class="tbl-wrap"><table><thead><tr><th></th><th class="n">Escrito a mano</th><th class="n">Lunaya cuenta</th></tr></thead><tbody>${KEYS.map(([k,l]) => `<tr><td>${l}</td><td class="n">${RS[k] !== undefined ? f(k, RS[k]) : "—"}</td><td class="n"><b>${f(k, N[k])}</b></td></tr>`).join("")}</tbody></table></div>
    <p class="note">Lunaya no tiene lo que pasó antes de que empezara a registrar los anuncios. Si lo escrito a mano es mayor en algo, probablemente es por esa historia.</p>
    <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn" id="rc-mayor">Usar el mayor de cada uno</button><button class="btn ghost" id="rc-lunaya">Usar solo lo de Lunaya</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => {
    const guardar = async o => { try { const g = RS.gasto !== undefined ? {gasto:RS.gasto} : {}; await S.db.doc("config/main").set({adResumen: firebase.firestore.FieldValue.delete()}, {merge:true});
        await S.db.doc("config/main").set({adResumen:{...g, ...o, at:Date.now(), base:{...(S.adAutoT||{})}}}, {merge:true}); closeModal(); toast("Listo: desde aquí sigue sumando solo"); } catch(e){ writeErr(e); } };
    $("#rc-mayor").onclick = () => guardar(mayor); $("#rc-lunaya").onclick = () => guardar({...N}); }); }
function verRevisarVentas(codes){ const F = revisarVentasAds(codes); const st = a => ({aprobada:"✅ Aprobada", cancelada:"❌ Cancelada"})[a.saleStatus] || "⏳ Pendiente";
  const RS = (S.config && S.config.adResumen) || {}, AJ = (S.config && S.config.adAjuste) || {}; const aj = [...codes].filter(c => AJ[c] && (AJ[c].aprob !== undefined || AJ[c].ventas !== undefined));
  const aviso = (RS.aprob !== undefined || RS.ventas !== undefined ? `<p class="note" style="color:#b45309">⚠️ En «Editar resumen» las ventas están escritas a mano (aprobadas: ${RS.aprob ?? "automático"}, hechas: ${RS.ventas ?? "automático"}). Ese número manda sobre lo que Lunaya cuenta y no cambia solo. Para que cuente solo, entra a «✏️ Editar resumen» y toca «Volver a automático».</p>` : "")
    + (aj.length ? `<p class="note" style="color:#b45309">⚠️ ${aj.length} anuncio(s) tienen ventas escritas a mano con ✏️ en la tabla; esas tampoco cambian solas.</p>` : "");
  openModal(`<h3>🔍 Ventas de los prospectos de anuncios</h3>${aviso}<p class="note" style="margin-top:-4px">Ventas cuyo cliente tiene el mismo teléfono, o el mismo nombre y apellido, que alguien que jugó en tus anuncios.</p>
    ${F.length ? `<div class="list">${F.map(x => `<div class="item" style="cursor:default"><div style="min-width:0;flex:1"><div class="t">${esc(x.a.client||"")} · ${money(+x.a.amount||0)}</div><div class="m">${st(x.a)} · jugó como «${esc(x.l.name||"")}» · ${x.ok ? "✅ se cuenta en el reporte" : "❌ no se cuenta: " + x.por}</div></div>${x.ok ? "" : `<button class="btn small" data-vinc="${x.id}|${esc(x.lid)}">Contarla</button>`}</div>`).join("")}</div>` : `<div class="empty">No encontré ventas de clientes que hayan jugado en estos anuncios.</div>`}
    <div class="row" style="margin-top:10px"><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
      document.querySelectorAll("[data-vinc]").forEach(b => b.onclick = async () => { const [id, lid] = b.dataset.vinc.split("|");
        try { await S.db.doc("config/main").set({adVinc:{[id]:lid}}, {merge:true}); (S.config.adVinc = S.config.adVinc || {})[id] = lid; toast("Listo: ya se cuenta"); verRevisarVentas(codes); render(); } catch(e){ writeErr(e); } }); }); }
function citasTMAds(todos, ads, tsel, enR, primero){ const TT = ({ny:{e:"🗽", n:"Nueva York"}, sd:{e:"🌴", n:"San Diego"}})[tsel] || TI(tsel);
  const socios = new Set(todos.map(([,j]) => j.socioId)); const codes = new Set(ads.map(([c]) => c)); const allCodes = new Set(todos.map(([c]) => c));
  const dueno = a => (typeof duenoOrig==="function" && duenoOrig(a)) || a.dueno || a.transferredFrom || a.socioId;
  const deAnuncio = (id, cs) => !!(primero[id] && cs.has(primero[id].code));
  const citaT = a => window.Origen && Origen.fechaCita ? Origen.fechaCita(a) : +(a.when || a.createdAt) || 0;
  const ventaT = a => window.Origen && Origen.fechaVenta ? Origen.fechaVenta(a) : +(a.resultAt || a.saleStatusAt || a.when || a.createdAt) || 0;
  /* Todas las de telemarketing de este reporte: las de sus socios y también las de prospectos de los anuncios que se le dieron a otra persona */
  const tmTodas = Object.entries(S.appts||{}).filter(([id,a]) => a && a.origen==="tm" && a.tipoVisita!=="servicio" && (socios.has(dueno(a)) || deAnuncio(id, allCodes)));
  const tm = tmTodas.filter(([,a]) => enR(citaT(a))); /* citas, demos y referidos: por el día de la cita */
  const deAdF = ([id,a]) => deAnuncio(id, codes) || (!tsel && !primero[id] && a.lead==="meta");
  const deAd = tm.filter(deAdF);
  const vtDe = lista => lista.filter(x => deAdF(x) && esVentaAd(x[1]) && enR(ventaT(x[1])));
  const vtTodas = lista => lista.filter(x => esVentaAd(x[1]) && enR(ventaT(x[1])));
  const cuenta = (L, VT) => { const dm = L.filter(([,a]) => esDemoAd(a)); const vt = VT || L.filter(([,a]) => esVentaAd(a)); const vs = vt.filter(([,a]) => (a.saleStatus||"pendiente")!=="cancelada");
    return {citas:L.length, demos:dm.length, ventas:vt.length, canc:vt.length-vs.length, aprob:vs.filter(([,a]) => a.saleStatus==="aprobada").length, refs:dm.reduce((t,[,a]) => t+(+a.refsDemo||0), 0)}; };
  const A = cuenta(tm, vtTodas(tmTodas)), L = cuenta(deAd, vtDe(tmTodas)); const pc = (a, b) => b ? Math.round(a*100/b)+"%" : "—";
  const fila = (n, x) => `<tr><td><b>${n}</b></td><td class="n">${x.citas}</td><td class="n">${x.demos}</td><td class="n">${x.ventas}${x.canc ? `<div class="note" style="font-size:10px">${x.canc} cancelada${x.canc>1?"s":""}</div>` : ""}</td><td class="n">${x.aprob}</td><td class="n">${x.refs}</td></tr>`;
  const otrasCitas = tm.filter(x => !deAd.includes(x));
  const otrasVentas = tmTodas.filter(x => !deAdF(x) && esVentaAd(x[1]) && enR(ventaT(x[1])));
  return `<div style="margin-top:14px;padding-top:12px;border-top:1px dashed var(--line)"><h3 style="margin:0 0 4px">📞 Citas de telemarketing${tsel ? ` · ${TT.e} ${esc(TT.n)}` : ""}</h3>
    <p class="note" style="margin-top:0">De todas las citas de telemarketing de este periodo (por el día de la cita, hora del Pacífico; las ventas, por el día en que se registró), cuántas salieron de prospectos de ${tsel ? "este juego" : "los anuncios"} (también las que se le pasaron a otra persona del territorio). Las ventas incluyen las canceladas.</p>
    <div class="tiles"><div class="tile"><b>${L.citas}</b><span>Citas de prospectos</span><small>${pc(L.citas, A.citas)} de ${A.citas} citas de telemarketing</small></div><div class="tile"><b>${L.demos}</b><span>Demostraciones hechas</span><small>${pc(L.demos, L.citas)} de esas citas</small></div><div class="tile"><b>${L.ventas}</b><span>Ventas</span><small>${pc(L.ventas, L.demos)} de las demos · ${L.aprob} aprobadas${L.canc ? ` · ${L.canc} cancelada${L.canc>1?"s":""}` : ""}</small></div><div class="tile"><b>${L.refs}</b><span>Referencias sacadas</span><small>de esas demostraciones</small></div></div>
    <div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th></th><th class="n">Citas</th><th class="n">Demos hechas</th><th class="n">Ventas hechas</th><th class="n">Aprobadas</th><th class="n">Referencias</th></tr></thead><tbody>${fila("Todas las citas de telemarketing", A)}${fila(tsel ? "De prospectos de "+esc(TT.n) : "De prospectos de anuncios", L)}${fila("Otras (base de datos, referidos…)", cuenta(otrasCitas, otrasVentas))}</tbody></table></div></div>`; }
/* ===== Campañas de Meta listas para los distribuidores =====
   Katerine comparte sus campañas (raspa, ruleta, pajarito, test) como plantillas; cada distribuidor con permiso
   crea SU propio link con un toque: los prospectos le llegan solo a él y él paga su anuncio en su Meta. */
const KIT = {tiro:[["🎬 Video para Feed (4:5)","kit/pajarito-video-feed.mp4"],["🎬 Video para Historias (9:16)","kit/pajarito-video-historias.mp4"],["🖼️ Imagen (4:5)","kit/pajarito-imagen.jpg?v=3"]],
  rasca:[["🖼️ Imagen Feed","kit/raspa9-feed.jpg"],["🖼️ Imagen Historias","kit/raspa9-historias.jpg"],["🖼️ Imagen cuadrada","kit/raspa9-cuadrada.jpg"]],
  quiz:[["🖼️ Imagen Feed","kit/test-cocina-feed.jpg"],["🖼️ Imagen Historias","kit/test-cocina-historias.jpg"],["🖼️ Imagen cuadrada","kit/test-cocina-cuadrada.jpg"]],
  ruleta:[["🖼️ Imagen","kit/ruleta-imagen.jpg"]]};
const TXT_AD = {tiro:"🎯 ¿Le atinas al pajarito? Dispárale y gana un regalo para tu cocina. ¡Totalmente gratis! Toca aquí y juega ya.", rasca:"🎁 ¡Raspa y descubre tu regalo! Participa y gana un producto de cocina totalmente gratis. ¡Toca aquí y raspa ya!", quiz:"🍳 ¿Qué tan saludable es tu cocina? Haz el test y gana un regalo para tu cocina. ¡Totalmente gratis!", ruleta:"🎡 ¡Gira la ruleta y gana un regalo para tu cocina! Totalmente gratis. Toca aquí y juega ya."};
/* ===== Reporte de los anuncios de Katerine para Andrés (solo el resumen y la tabla, sin sus prospectos) =====
   Cuando Katerine abre sus resultados, se guarda una copia de solo lectura en config/main.adPub; Andrés ve esa copia. */
const verReporteK = () => !S.isOwner && (S.me?.verAdsK===true || /andr[eé]s\s+mantilla/i.test(S.me?.name||""));
function publicarAdPub(ads){ const ahora = Date.now(); if (S.adPubAt && ahora - S.adPubAt < 10*60e3) return;
  try { const html = {}; ["semana","mes","mesant","todo"].forEach(k => { html[k] = anunciosResCard(ads, {ro:true, p:k}).replace(/data-adp=/g, "data-adpk="); });
    const firma = JSON.stringify(html); if (firma === S.adPubFirma) { S.adPubAt = ahora; return; }
    S.adPubAt = ahora; S.adPubFirma = firma; if (firma.length > 700000) return;
    S.db.doc("config/main").set({adPub:{at:ahora, html}}, {merge:true}).catch(e => console.log("adPub", e)); } catch(e){ console.log("adPub", e); } }
function reporteKCard(){ const pub = S.config && S.config.adPub; if (!pub || !pub.html) return `<div class="card"><h2>📊 Resultados de los anuncios de Katerine</h2><div class="empty">Todavía no hay reporte. Se actualiza cuando Katerine abre sus resultados.</div></div>`;
  const k = ["semana","mes","mesant","todo"].includes(S.f.adpK) ? S.f.adpK : "todo"; const h = String(pub.html[k] || "");
  return h.replace("📊 Resultados de los anuncios", "📊 Resultados de los anuncios de Katerine").replace(/data-adpk="([a-z]+)"/g, (m, v) => `data-adpk="${v}"`).replace(/class="chip on" data-adpk/g, 'class="chip" data-adpk').replace(`class="chip" data-adpk="${k}"`, `class="chip on" data-adpk="${k}"`)
    + `<p class="note" style="margin:-6px 0 12px">Actualizado ${fmt(pub.at,{weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}. Solo lectura.</p>`; }
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-adpk]"); if (b){ S.f.adpK = b.dataset.adpk; render(); } });
/* Emprendedores del patrocinador: puede ver su reporte de Meta aparte, nunca como principal.
   Katerine (dueña) no usa este selector: su reporte es solo el de ella. Las telemarketers ya escogen distribuidor. */
function empsParaMeta(){ if (S.isOwner) return []; if (typeof escogeSocio==="function" && escogeSocio()) return [];
  if (!(typeof isDist==="function" && isDist()) && role()!=="admin") return [];
  return (typeof grupoDe==="function" ? grupoDe(S.uid) : []).filter(m => m && m.role==="socio" && m.id!==S.uid)
    .sort((a,b) => String((a.name||(typeof memberName==="function"?memberName(a.id):a.id))||"").localeCompare(String((b.name||(typeof memberName==="function"?memberName(b.id):b.id))||""), "es")); }
function plantillasCard(){ if (!puedeAds()) return "";
  const P = Object.entries(S.config?.plantillasAd || {}); const mios = Object.entries(S.juegos||{}).filter(([,j]) => j.plantilla && j.socioId===S.uid).sort((a,b) => (b[1].createdAt||0)-(a[1].createdAt||0));
  return `<div class="card" style="border:2px solid #be185d"><h2>📣 Mis anuncios en Meta</h2>
    <p class="note" style="margin-top:-6px">1) Crea aquí el link de tu juego. 2) Monta tu anuncio en <b>tu</b> Facebook y pega ese link. Los prospectos te llegan <b>solo a ti</b> aquí en Lunaya.</p>
    <div class="row"><a class="btn" href="https://adsmanager.facebook.com/adsmanager/manage/campaigns" target="_blank" rel="noopener">🌐 Abrir mi Administrador de anuncios</a></div>
    <div class="eyebrow" style="margin-top:14px">➕ Crear link de un juego</div>
    ${P.length ? `<div class="list">${P.map(([code,t]) => { const tp = t.tipo || "ruleta"; return `<div class="item" style="display:block;cursor:default"><div class="t">${TI(tp).e} ${esc(t.nombre||TI(tp).n)} <span class="note">· diseño listo</span></div>
        <div class="row" style="margin-top:6px"><a class="btn small ghost" href="${jgLink(code)}&prueba=1" target="_blank" rel="noopener">👀 Ver el juego</a><button class="btn small" data-pltuse="${code}">✨ Crear mi link</button></div></div>`; }).join("")}</div>` : `<div class="empty">Todavía no hay juegos listos. Pídele a Katerine que comparta uno.</div>`}
    ${mios.length ? `<div class="eyebrow" style="margin-top:14px">🔗 Mis links</div><div class="list">${mios.map(([c,j]) => `<div class="item" style="display:block;cursor:default"><div class="t">${TI(j.tipo||"ruleta").e} ${esc(j.ref||"")}</div><div class="m">👀 ${j.vis||0} entraron · 🎮 ${j.jug||0} jugaron · 📝 ${j.n||0} dejaron sus datos</div>
        <div class="row" style="margin-top:6px"><button class="btn small" data-pltmi="${c}">📋 Copiar link</button><button class="btn small ghost" data-pltkit="${j.plantilla}|${c}">📦 Imágenes, texto y pasos</button><button class="btn small ghost" data-pltimg="${c}">🖼️ Cambiar imagen</button><button class="btn small ghost" data-pltrg="${c}">🎁 ${S.programs?.[j.pid]?.owner===S.uid ? "Editar mis regalos" : "Cambiar regalos"}</button><a class="btn small ghost" href="${jgLink(c)}&prueba=1" target="_blank" rel="noopener">👀 Probar</a></div></div>`).join("")}</div>` : ""}</div>`; }
async function imgJuego(file){ const url = URL.createObjectURL(file); try { const im = await loadImg(url); const W = Math.min(640, im.naturalWidth||im.width); const H = Math.round(W * (im.naturalHeight||im.height) / (im.naturalWidth||im.width));
  const c = document.createElement("canvas"); c.width = W; c.height = H; c.getContext("2d").drawImage(im, 0, 0, W, H); let q = .75, d = c.toDataURL("image/jpeg", q); while (d.length > 150000 && q > .4){ q -= .1; d = c.toDataURL("image/jpeg", q); } return d; } finally { URL.revokeObjectURL(url); } }
const IMG_AYUDA = {tiro:"el fondo donde vuela el pajarito (vertical, 3:4). Deja libre arriba y la canasta abajo en el centro.", rasca:"la imagen de arriba de las casillas (horizontal).", quiz:"la imagen de arriba de la primera pregunta (horizontal).", ruleta:"una imagen arriba de la ruleta (horizontal)."};
function crearMiLink(code){ const t = (S.config?.plantillasAd||{})[code]; if (!t) return; const tp = t.tipo || "ruleta"; let img = "";
  openModal(`<h3>✨ Crear mi link: ${TI(tp).e} ${esc(t.nombre||TI(tp).n)}</h3><p class="note" style="margin-top:-6px">Sale con el diseño de Katerine. Si quieres, cambia la imagen: es ${IMG_AYUDA[tp]||"la imagen del juego."}</p>
    <div class="row"><a class="btn small ghost" href="${jgLink(code)}&prueba=1" target="_blank" rel="noopener">👀 Ver el diseño</a><label class="btn small ghost" style="cursor:pointer">🖼️ Usar mi propia imagen<input type="file" id="cl-f" accept="image/*" hidden></label></div><div id="cl-p" class="note" style="margin-top:6px">Imagen: la del diseño de Katerine.</div>
    <label class="f" style="margin-top:8px">Nombre para reconocerlo (solo lo ves tú)<input class="i" id="cl-n" value="${esc(t.nombre||TI(tp).n)}" maxlength="50"></label>
    <div class="row"><button class="btn" id="cl-ok">Crear mi link</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => {
    document.getElementById("cl-f").onchange = async e => { const f = e.target.files[0]; if (!f) return; document.getElementById("cl-p").textContent = "Preparando…"; try { img = await imgJuego(f); document.getElementById("cl-p").innerHTML = `<img src="${img}" style="max-width:100%;max-height:180px;border-radius:10px"><br>✅ Se usará tu imagen.`; } catch { img = ""; document.getElementById("cl-p").textContent = "No se pudo leer la imagen."; } };
    document.getElementById("cl-ok").onclick = async () => { const b = document.getElementById("cl-ok"); b.disabled = true; b.textContent = "Creando…";
      try { const nc = await usarPlantilla(code, document.getElementById("cl-n").value.trim(), img); closeModal(); render(); if (nc) kitPlantilla(code, nc); } catch(e){ b.disabled = false; b.textContent = "Crear mi link"; writeErr(e); } }; }); }
/* ⧉ Duplicar un juego de anuncio: mismo juego, mismos regalos y misma imagen, con su propio código, para otra zona o prueba.
   Los prospectos y lo invertido de la copia se cuentan aparte. */
function duplicarJuego(c){ const j = S.juegos[c]; if (!j) return toast("No encontré ese juego");
  openModal(`<h3>⧉ Duplicar «${esc(j.ref||c)}»</h3><p class="note" style="margin-top:-6px">Mismo juego, regalos e imagen, con un link nuevo. Sus prospectos y lo invertido se cuentan aparte.</p>
    <label class="f">Nombre del nuevo<input class="i" id="dup-n" maxlength="60" value="${esc(((j.ref||"") + " · ").slice(0,50))}"></label>
    <div class="row"><button class="btn" id="dup-ok">Duplicar</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => {
    document.getElementById("dup-ok").onclick = async () => { const nom = document.getElementById("dup-n").value.trim(); if (nom.length < 3) return toast("Ponle un nombre"); const b = document.getElementById("dup-ok"); b.disabled = true;
      const nc = newCode() + newCode().slice(0,2); const copia = {...j}; ["n","last","vis","jug","createdAt","padre","refLead"].forEach(k => delete copia[k]);
      Object.assign(copia, {ref:nom, n:0, until:0, createdAt:Date.now(), copiaDe:c, by:S.uid});
      try { const bt = S.db.batch(); bt.set(S.db.doc("juegos/"+nc), copia);
        bt.set(S.db.doc("leads/"+nc+"_ref"), {code:nc, pid:copia.pid, name:nom, tel:"", kind:"ref", status:"ref", socioId:copia.socioId||S.uid, up:copia.up||"", tv:!!copia.tv, by:S.uid, ref:nom, at:Date.now()});
        await bt.commit(); S.juegos[nc] = copia; /* los anuncios de Kalud van por la página de Kalud (diseño navideño en diciembre, sin «Lunatikat» en el link) */
        const link = copia.anuncio || copia.alias==="Kalud" ? "https://kaludsalud.github.io/?j=" + nc + "&utm_source=meta&utm_campaign=" + nc : jgLink(nc);
        openModal(`<h3>✅ Listo: ${esc(nom)}</h3><p class="note">Este es el link nuevo. Pásaselo a Claude o pégalo en el anuncio.</p><textarea class="i" readonly style="min-height:70px;width:100%;box-sizing:border-box">${esc(link)}</textarea><div class="row"><button class="btn" id="dup-cp">📋 Copiar link</button><button class="btn ghost" data-close>Cerrar</button></div>`,
          () => { document.getElementById("dup-cp").onclick = async () => { try { await navigator.clipboard.writeText(link); toast("Copiado"); } catch { toast("Mantén presionado para copiar"); } }; });
        render(); } catch(e){ b.disabled = false; writeErr(e); } }; }); }
function cambiarImgLink(c){ const j = S.juegos[c]; if (!j) return; let img = "";
  openModal(`<h3>🖼️ Cambiar imagen</h3><p class="note" style="margin-top:-6px">Es ${IMG_AYUDA[j.tipo||"ruleta"]||"la imagen del juego."}</p><div class="row"><label class="btn small" style="cursor:pointer">📷 Escoger imagen<input type="file" id="ci-f" accept="image/*" hidden></label>${j.img ? `<button class="btn small ghost" id="ci-def">↩️ Volver al diseño de Katerine</button>` : ""}</div><div id="ci-p" class="note" style="margin-top:6px"></div><div class="row"><button class="btn" id="ci-ok" disabled>Guardar</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => {
    const save = v => S.db.doc("juegos/"+c).update({img: v || firebase.firestore.FieldValue.delete()}).then(() => { if (v) j.img = v; else delete j.img; closeModal(); toast("Imagen guardada"); render(); }, writeErr);
    document.getElementById("ci-f").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { img = await imgJuego(f); document.getElementById("ci-p").innerHTML = `<img src="${img}" style="max-width:100%;max-height:180px;border-radius:10px">`; document.getElementById("ci-ok").disabled = false; } catch { toast("No se pudo leer la imagen"); } };
    document.getElementById("ci-ok").onclick = () => save(img); const df = document.getElementById("ci-def"); if (df) df.onclick = () => save(""); }); }
async function usarPlantilla(code, nom, img){ const t = (S.config?.plantillasAd||{})[code]; if (!t) return; if (!S.programs?.[t.pid]){ toast("Esa campaña ya no está disponible"); return; }
  const nc = newCode() + newCode().slice(0,2); const base = juegoBase(S.uid, t.pid); const nombre = ("Meta · " + (nom || t.nombre || TI(t.tipo).n)).slice(0,60);
  const j = {...base, until:0, ref:nombre, alias:"Kalud", kind:"cliente", anuncio:true, plantilla:code, ...(t.tipo ? {tipo:t.tipo} : {}), ...(t.pv ? {pv:t.pv} : {}), ...(t.solo ? {solo:t.solo} : {}), ...(img ? {img} : {})};
  const bt = S.db.batch(); bt.set(S.db.doc("juegos/"+nc), j); bt.set(S.db.doc("leads/"+nc+"_ref"), {code:nc, pid:base.pid, name:nombre, tel:"", kind:"ref", status:"ref", socioId:S.uid, up:base.up, tv:base.tv, by:S.uid, ref:nombre, at:Date.now()});
  await bt.commit(); S.juegos[nc] = j; return nc; }
function kitPlantilla(code, mine){ const t = (S.config?.plantillasAd||{})[code] || {}; const tp = t.tipo || "ruleta"; const link = jgLink(mine); const txt = TXT_AD[tp] || TXT_AD.ruleta;
  openModal(`<h3>📦 Tu campaña: ${esc(t.nombre || TI(tp).n)}</h3>
    <label class="f">1. Tu link (va en Meta donde dice <b>URL del sitio web</b>)<textarea class="i" readonly style="min-height:60px">${esc(link)}</textarea></label><button class="btn small" id="kt-l">📋 Copiar link</button>
    <label class="f" style="margin-top:10px">2. Texto principal del anuncio<textarea class="i" readonly style="min-height:60px">${esc(txt)}</textarea></label><button class="btn small ghost" id="kt-t">📋 Copiar texto</button>
    <div class="f" style="margin-top:10px"><span>3. Imágenes y video (ábrelos y guárdalos en tus Fotos)</span><div class="row">${(KIT[tp]||[]).map(([n,u]) => `<a class="btn small ghost" href="${u}" target="_blank" rel="noopener" download>${n}</a>`).join("")}</div></div>
    <div class="f" style="margin-top:10px"><span>4. En tu Administrador de anuncios de Meta</span><ol class="note" style="margin:4px 0 0;padding-left:18px"><li>Crear → objetivo <b>Tráfico</b> → destino <b>Sitio web</b>.</li><li>Ubicación: tu condado o tus ciudades. Edad 25–65. No apliques «Advantage+» al público.</li><li>Presupuesto: desde $7 al día.</li><li>Sube la imagen o el video, pega el texto y el link, botón <b>Más información</b>.</li><li>No actives imágenes ni textos con IA.</li><li>Publica. Los prospectos te llegan aquí en <b>Prospectos que llegaron</b>.</li></ol></div>
    <div class="row" style="margin-top:10px"><a class="btn ghost" href="${link}&prueba=1" target="_blank" rel="noopener">👀 Probar mi link</a><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    const cp = async v => { try { await navigator.clipboard.writeText(v); toast("Copiado"); } catch { toast("Mantén presionado para copiar"); } };
    document.getElementById("kt-l").onclick = () => cp(link); document.getElementById("kt-t").onclick = () => cp(txt); }); }
/* Cada distribuidor, emprendedor o director (menos Katerine) tiene las mismas áreas de Leads, pero con SUS propias listas:
   se guardan dentro de su perfil (members/{uid}/...) y empiezan vacías. Así nadie ve los clientes de Katerine
   (cumpleaños, cartucho, crédito, canceladas) ni los de otro distribuidor. Katerine, el bot y las telemarketers siguen igual. */
function leadsPropios(){ return window.Perfil ? Perfil.usaListasPropias({isOwner:S.isOwner, bot:esBot(), role:S.me?.role}) : (!S.isOwner && !esBot() && ["socio","admin"].includes(S.me?.role)); }
const portalDoc = id => leadsPropios() ? S.db.doc("members/"+S.uid+"/portallists/"+id) : S.db.doc("portallists/"+id);
const credDoc = id => leadsPropios() ? S.db.doc("members/"+S.uid+"/hcredito/"+id) : S.db.doc("hcredito/"+id);
function veLeadsOp(r){ return !!(S.isOwner || esBot() || (r==="tele" && !S.me?.upline) || leadsPropios()); }
function viewJuego(r){
  const op = veLeadsOp(r);
  const area = S.f.leadArea || (S.f.credito && op ? "credito" : "");
  if (!area) return op ? viewLeadsAreas() : viewLeadsAreas(true);
  if (area==="cartucho" && op) return viewCartucho();
  if (area==="credito" && op) return viewCredito();
  if (area==="cumple" && op) return viewCumples();
  if (area==="cancel" && veCanceladas(r)) return viewCanceladas();
  if (area==="mios" && leadsPropios()) return viewMiPerfil();
  return viewLeadsMeta(r, true, area==="ref" ? "ref" : "meta");
}
function viewLeadsAreas(solo2){
  const pasaArea = (l, k) => window.LeadsZona && LeadsZona.pasaFiltro ? LeadsZona.pasaFiltro(l, k) : (k==="seguimiento" ? ((l.status||"nuevo")!=="nuevo" && l.status!=="cita" && l.status!=="no_interesa" && !l.apptId) : ((l.status||"nuevo")==="nuevo"));
  const bandeja = g => { const ls = prospVisibles().filter(([,l]) => grupoLead(l)===g); return { n: ls.filter(([,l]) => pasaArea(l, "nuevo")).length, s: ls.filter(([,l]) => pasaArea(l, "seguimiento")).length }; };
  const meta = bandeja("meta"), refs = bandeja("ref");
  const marca = b => b.n ? [b.n, "nuevo(s)"] : [b.s, b.s ? "en seguimiento" : "nuevo(s)"];
  const cart = Object.values(S.portal||{}).filter(x => (x.lista==="filtros" || x.lista==="mant") && (!x.status || x.status==="nuevo") && !(x.quitado===true)).length;
  const cred = Object.values(S.hcredito||{}).filter(x => x.califica===true && (!x.status || x.status==="nuevo")).length;
  const card = (id, color, titulo, nota, n, etiqueta) => `<button class="card" data-leadarea="${id}" style="display:block;width:100%;text-align:left;border-left:6px solid ${color};cursor:pointer"><div class="row" style="justify-content:space-between;align-items:center"><div><h2 style="margin:0">${titulo}</h2><p class="note" style="margin:4px 0 0">${nota}</p></div><span class="tag ${n?"tg-warn":"tg-mute"}">${n?n+" "+etiqueta:"Al día"}</span></div></button>`;
  const [metaN, metaE] = marca(meta), [refN, refE] = marca(refs);
  return `<div class="card"><h2>Leads</h2><p class="note" style="margin-top:-6px">Elige el área. Cada una conserva sus propias llamadas, notas y citas.</p></div>
    ${leadsPropios() && !solo2 ? `<div class="banner" style="border-left:6px solid ${typeof colorSoc==="function"?colorSoc(S.uid):"#64748b"}">🔒 <b>Tu perfil es solo tuyo.</b> Cartucho, crédito, cumpleaños y canceladas empiezan vacíos: tú subes tus propias listas si quieres. Nadie más las ve ni las cambia.</div>` : ""}
    ${card("meta","#be185d","📣 Leads de Meta","Solo los que jugaron directo en un anuncio de Facebook o Instagram. Adentro abres en Nuevos: los que no se han llamado. Los que ya se llamaron están en Seguimiento.", metaN, metaE)}
    ${card("ref","#15803d","👥 Programa de referencias de clientes (4 en 14)","Los juegos que mandan los clientes a sus amigas (ruleta, raspa, rompecabezas…), links desde una cita, hoja o cuaderno y campañas por mensaje. No son de Meta. Adentro abres en Nuevos. Los que ya se llamaron están en Seguimiento.", refN, refE)}
    ${solo2 ? "" : `${card("cartucho","#0f766e","Cartucho","Filtros del mes y mantenimiento del filtro a los 6 meses.", cart, "sin llamar")}
    ${card("credito","#1d4ed8","Niveles de crédito","Clientes al día que pueden bajar a nivel 3. Cita, crédito y regalo.", cred, "sin llamar")}
    ${card("cumple","#c026d3","🎂 Cumpleaños","Clientes que cumplen años: esta semana, este mes o todo el año.", cumplesLista().filter(x => (!x[1].status || x[1].status==="nuevo")).length, "en el año")}
    ${veCanceladas() ? card("cancel","#9f1239","Ventas canceladas",(leadsPropios() ? "Tus propias ventas canceladas para volver a llamar. Empieza vacía; tú las cargas." : "Las de Katerine y sus emprendedores directos, y las órdenes de RoyalOne para volver a llamar."), (typeof nCancelPend==="function" ? nCancelPend() : 0), "pendiente(s)") : ""}
    ${leadsPropios() ? card("mios","#475569","📁 Mis documentos, enlaces y contactos","Opcional. Sube tus documentos, pega el enlace de tu Drive o Dropbox y guarda tus contactos en orden. Solo tú los ves.", Object.keys(S.miPerfil||{}).length, "guardado(s)") : ""}`}`;
}
function viewLeadsMeta(r, volver, sec){
  const SEC = sec || (S.f.lorig==="ref" ? "ref" : "meta"); S.f.lorig = SEC;
  const f = (S.f.lead === "llamar" || !S.f.lead) ? "nuevo" : (S.f.lead === "llamado" ? "seguimiento" : S.f.lead); const pick = escogeSocio();
  const pasaK = (l, k) => { if (window.LeadsZona && LeadsZona.pasaFiltro) return LeadsZona.pasaFiltro(l, k); const st = (l && l.status) || "nuevo"; if (k==="todos") return true; if (k==="seguimiento") return st!=="nuevo" && st!=="cita" && st!=="no_interesa" && !l.apptId; if (k==="nuevo") return st==="nuevo"; return st===k; };
  const pasaLead = l => pasaK(l, f);
  const qLead = window.LeadsZona && LeadsZona.fold ? LeadsZona.fold(S.f.lq) : String(S.f.lq||"").toLowerCase();
  const emps = (!pick && SEC==="meta") ? empsParaMeta() : [];
  const vistaEmp = !!(emps.length && S.f.adVista==="emps");
  if (vistaEmp && !emps.some(m => m.id===S.f.adEmp)) S.f.adEmp = emps[0].id;
  if (!pick) S.f.lsoc = socioPropio();
  const dueñoVista = (vistaEmp && S.f.adEmp) ? S.f.adEmp : "";
  const todos = dueñoVista ? prospVisibles(dueñoVista) : prospVisibles();
  const socs = pick ? [...new Set(todos.map(([,l]) => l.socioId||""))] : [dueñoVista || socioPropio()];
  const enSec = todos.filter(([,l]) => grupoLead(l)===SEC);
  /* Un distribuidor a la vez: nunca se mezclan los prospectos de uno con los de otro */
  const cuentaLead = (id, g, filtro) => todos.filter(([,l]) => (l.socioId||"")===id && (!g || grupoLead(l)===g) && pasaK(l, filtro)).length;
  if (pick && !socs.includes(S.f.lsoc)) S.f.lsoc = socs.includes(S.uid) && (cuentaLead(S.uid, SEC, "nuevo") || cuentaLead(S.uid, SEC, "seguimiento")) ? S.uid : (socs.map(id => [id, cuentaLead(id, SEC, "nuevo"), cuentaLead(id, SEC, "seguimiento")]).sort((a,b) => b[1]-a[1] || b[2]-a[2])[0] || [""])[0];
  const fs = dueñoVista || S.f.lsoc || "";
  const tiposRef = [["cliente","👥 4 en 14"],["amiga","👭 Referidas"],["hoja","📋 Hoja / cuaderno"],["campana","✉️ Campaña"]];
  const sub = SEC==="ref" && tiposRef.some(([k]) => k===S.f.lsub) ? S.f.lsub : "";
  const delSoc = enSec.filter(([,l]) => (l.socioId||"")===fs);
  const coincide = l => !qLead || (window.LeadsZona && LeadsZona.fold ? LeadsZona.fold([l.name, l.tel, l.phone, l.notes, l.volver].join(" ")) : String([l.name, l.tel, l.notes].join(" ")).toLowerCase()).includes(qLead);
  const leads = delSoc.filter(([,l]) => coincide(l) && (qLead || (pasaLead(l) && (!sub || origenLead(l)===sub)))).sort((a,b) => window.LeadsZona && LeadsZona.ordenPorLlamar ? LeadsZona.ordenPorLlamar(a[1], b[1], typeof today==="function" ? today() : "") : ((b[1].at||0)-(a[1].at||0)));
  const grp = (S.f.lgrp||"cliente")!=="junto"; const gs = grp ? gruposLeads(leads) : [];
        /* Todos los programas: los del 4 en 14 del distribuidor (aunque no tengan prospectos) o sus anuncios activos */
        const codes = !grp || !window.Origen ? [] : SEC==="ref" ? (sub && sub!=="cliente" ? [] : Object.entries(S.juegos||{}).filter(([,j]) => j.socioId===fs && Origen.es4en14(j)).map(([c]) => c))
          : Object.entries(S.juegos||{}).filter(([c,j]) => j.socioId===fs && Origen.esAd(j) && (S.f.adFin || adOn(c))).map(([c]) => c);
        const fichaVacia = c => ({code:c, ref:S.juegos[c].ref||"Sin nombre", prog:progName(S.juegos[c].pid), socio:S.juegos[c].socioId, items:[], nuevos:0, last:S.juegos[c].createdAt||0});
        const gsTodos = grp ? gruposLeads(delSoc) : [];
        /* En Nuevos no se listan campañas que solo tienen seguimiento. En Seguimiento no se listan campañas vacías. */
        const codVacios = !grp || f==="seguimiento" ? [] : codes.filter(c => !(f==="nuevo" ? gsTodos : gs).some(g => g.code===c));
        const vacios = codVacios.map(fichaVacia).sort((a,b) => String(a.ref).localeCompare(String(b.ref)));
  const progs = misProgramas(); const mine = Object.entries(S.programs||{}).filter(([,p]) => p.owner===S.uid);
  const links = Object.entries(S.juegos||{}).sort((a,b)=>(b[1].createdAt||0)-(a[1].createdAt||0));
  const porAvisar = SEC==="ref" ? links.filter(([c,j]) => j.kind!=="campana" && !j.anuncio && !j.sorteo && avanceDe(c).ganados > (j.avisados||0)) : [];
  /* Siempre se entra por un área (Meta o Referencias): se puede volver a escoger */
  const volverBtn = `<div class="row" style="margin-bottom:8px"><button class="btn ghost small" id="la-back">← Áreas</button></div>`;
  const selEmp = (SEC==="meta" && emps.length) ? `<div class="card"><div class="chips" style="flex-wrap:wrap">
      <button class="chip ${vistaEmp?"":"on"}" data-advista="mios">📊 Mis anuncios</button>
      <button class="chip ${vistaEmp?"on":""}" data-advista="emps">📣 Meta de mis emprendedores</button>
    </div>
    ${vistaEmp ? `<p class="note" style="margin:8px 0 6px">Elige a un emprendedor. Su reporte queda aparte; no se mezcla con el tuyo.</p>
      <div class="chips" style="flex-wrap:wrap">${emps.map(m => `<button class="chip ${fs===m.id?"on":""}" data-ademp="${esc(m.id)}" style="display:inline-flex;align-items:center;gap:6px">${typeof av==="function"?av(m.id,20):""}${esc((typeof cortoSoc==="function"?cortoSoc(m.id):"") || memberName(m.id))}</button>`).join("")}</div>` : `<p class="note" style="margin:8px 0 0">Este es tu reporte. Para ver el de un emprendedor, toca «Meta de mis emprendedores».</p>`}</div>` : "";
  const adsMeta = (window.Origen && Origen.adsDe) ? Origen.adsDe(S.juegos, fs) : links.filter(([,j]) => (j.anuncio || j.sorteo) && j.socioId===fs);
  const zonaOn = SEC==="meta" && S.f.metaSub==="zona";
  const subTabs = SEC==="meta" ? `<div class="chips" id="meta-sub" style="margin:0 0 10px"><button type="button" class="chip ${zonaOn?"":"on"}" data-metasub="">Prospectos</button><button type="button" class="chip ${zonaOn?"on":""}" data-metasub="zona">Por zona</button></div>` : "";
  const cabeza = `${volverBtn}${selEmp}
    ${socs.length ? `<div class="card" style="border-left:6px solid ${colorSoc(fs)}">${pick ? `<div class="eyebrow" style="margin-bottom:6px">¿De qué distribuidor? (uno a la vez)</div>
      <div class="chips" style="flex-wrap:wrap;margin-bottom:10px">${socs.map(id => [id, cuentaLead(id, SEC, "nuevo"), cuentaLead(id, SEC, "seguimiento")]).sort((a,b) => b[1]-a[1] || b[2]-a[2]).map(([id, n, s]) => `<button class="chip ${fs===id?"on":""}" data-lsoc="${id}" style="display:inline-flex;align-items:center;gap:6px;border:2px solid ${colorSoc(id)}">${typeof av==="function"?av(id,20):""}${esc(cortoSoc(id))} <b>${n}</b> <span style="font-size:11px;opacity:.8">nuevos · ${s} seguimiento (📣 ${cuentaLead(id,"meta","nuevo")} · 👥 ${cuentaLead(id,"ref","nuevo")})</span></button>`).join("")}</div>` : ""}
      <div style="display:flex;align-items:center;gap:10px;background:${colorSoc(fs)};color:#fff;border-radius:12px;padding:10px 12px">${typeof av==="function"?av(fs,40):""}<div><div style="font-size:18px;font-weight:800">${pick ? "Perfil de "+esc(nomSocio(fs)) : vistaEmp ? "Meta de "+esc(nomSocio(fs)) : "Mis leads · "+esc(nomSocio(fs))}</div><div style="font-size:13px;opacity:.95">${SEC==="meta"?"📣 Leads de Meta":"👥 Referencias de clientes (4 en 14)"} · todo lo de abajo es solo de ${esc(cortoSoc(fs))}.</div></div></div>
</div>` : ""}`;
  if (zonaOn) return cabeza + subTabs + leadsZonaCard(adsMeta, fs);
  return cabeza + subTabs + `
    ${porAvisar.filter(([,j]) => !fs || j.socioId===fs).map(([c,j]) => `<div class="banner good" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span>🎁 <b>${esc(j.ref)}</b> se ganó su regalo${avanceDe(c).ganados>1?" #"+avanceDe(c).ganados:""} (${avanceDe(c).base} ${avanceDe(c).unidad}). ¡Avísale!</span><button class="btn small" data-avance="${c}">Avisarle</button></div>`).join("")}
    <div class="card"><div class="row"><button class="btn" id="jg-ins">🎁 Inscribir cliente</button><button class="btn dark" id="jg-camp">📣 Campaña por mensaje</button><button class="btn ghost" id="jg-newp">➕ Nuevo programa</button></div>
      ${progs.length?"":`<p class="note" style="margin-bottom:0">Primero crea un programa: los regalos con su foto, la probabilidad de cada uno y la meta de referidos.</p>`}</div>
    ${SEC==="meta" && !vistaEmp ? plantillasCard() : ""}
    ${SEC==="meta" && !vistaEmp && window.anunciosCard ? anunciosCard() : ""}
    <div class="card" style="border-left:6px solid ${SEC==="meta"?"#be185d":"#15803d"}"><h2>${SEC==="meta"?"📣 Leads de Meta":"👥 Referencias de clientes (4 en 14)"}${fs?" · "+esc(cortoSoc(fs)):""}<span class="note">${delSoc.filter(([,l]) => pasaK(l, "nuevo")).length} nuevo(s) · ${delSoc.filter(([,l]) => pasaK(l, "seguimiento")).length} en seguimiento</span></h2>
      <p class="note" style="margin:-4px 0 8px">${SEC==="meta" ? "Solo los que jugaron directo en un anuncio de Facebook o Instagram." : "Llegaron por el link de un cliente (4 en 14 o desde una cita), por una amiga que reenvió su link, por la hoja o cuaderno o por una campaña por mensaje. No son de Meta, aunque el cliente haya llegado por un anuncio."} <b>Nuevos</b> es la lista corta: los que todavía no se han llamado. Al marcar Ya se llamó, y mientras no sea cita ni No le interesa, pasa a <b>Seguimiento</b>. Ahí se abre cada campaña, lo de Volver a llamar de hoy o atrasado sube arriba, y Ya es cliente sigue etiquetado para agendar.</p>
      ${SEC==="meta" ? llegadasMeta(fs) : ""}
      <input class="i" id="lq" type="search" placeholder="Buscar por nombre o teléfono" value="${esc(S.f.lq||"")}" autocomplete="off" style="margin-bottom:8px">
      ${qLead ? `<p class="note" style="margin:-2px 0 8px">La búsqueda mira todos los estados de este distribuidor, también Seguimiento.</p>` : ""}
      ${SEC==="ref" ? `<div class="chips" style="flex-wrap:wrap;margin-bottom:10px">${[["","Todos los referidos"], ...tiposRef].map(([k,l]) => [k, l, k ? delSoc.filter(([,x]) => origenLead(x)===k).length : delSoc.length]).filter(([k,,n]) => !k || n || sub===k).map(([k,l,n]) => `<button class="chip ${sub===k?"on":""}" data-lsub="${k}">${l} <b>${n}</b></button>`).join("")}</div>` : ""}
      <div class="row" style="margin-bottom:10px"><button class="btn small ghost" id="jg-csv">⬇️ Descargar para el Drive</button>${fs && S.drives?.[fs]?.url ? `<a class="btn small ghost" href="${esc(S.drives[fs].url)}" target="_blank" rel="noopener">📂 Drive de ${esc(firstName(memberName(fs)))}</a>` : ""}</div>
      <div class="chips" style="margin-bottom:10px">${[["nuevo","Nuevos"],["seguimiento","Seguimiento"],["cita","Con cita"],["no_interesa","No le interesa"],["todos","Todos"]].map(([k,l])=>`<button class="chip ${f===k?"on":""}" data-lf="${k}">${l} <b>${delSoc.filter(([,x]) => pasaK(x, k)).length}</b></button>`).join("")}</div>
      <div class="chips" style="margin-bottom:10px">${[["cliente","👥 Por cliente"],["junto","📋 Todos juntos"]].map(([k,l])=>`<button class="chip ${(S.f.lgrp||"cliente")===k?"on":""}" data-lgrp="${k}">${l}</button>`).join("")}</div>
      ${SEC==="meta" ? (() => { const mis = Object.entries(S.juegos||{}).filter(([,j]) => j.socioId===fs && window.Origen && Origen.esAd(j)); const fin = mis.filter(([c]) => !adOn(c)).length;
        return `<p class="note" style="margin:-4px 0 8px">📣 ${mis.length - fin} anuncio(s) activo(s)${fin ? ` · ${fin} terminado(s) ${S.f.adFin ? "a la vista" : "ocultos"} <button class="chip ${S.f.adFin?"on":""}" data-adfin="1" style="padding:2px 10px">${S.f.adFin ? "Ocultar terminados" : "Ver anuncios terminados"}</button>` : ""}</p>`; })() : ""}
      ${!leads.length && (qLead || !vacios.length) ? `<div class="empty">${qLead?"Nadie con ese nombre o teléfono.":f==="nuevo"?"No hay prospectos nuevos. Cuando alguien juegue con uno de tus links, aparece aquí. Los que ya se llamaron están en Seguimiento.":f==="seguimiento"?"No hay seguimientos. Cuando marques Ya se llamó, el lead pasa aquí hasta que agendes la cita o marques No le interesa.":"No hay prospectos aquí."}</div>`
        : (S.f.lgrp||"cliente")==="junto" ? (leads.length ? `<div class="list">${leads.slice(0,200).map(leadItem).join("")}</div>${leads.length>200?`<p class="note">Mostrando 200 de ${leads.length}. Usa la búsqueda para ver el resto.</p>`:""}` : `<div class="empty">No hay prospectos aquí.</div>`)
        : [...gruposLeads(leads), ...(qLead?[]:vacios)].map(g => `<details class="lgrp" ${g.items.length?"open":""} style="border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px"><summary style="cursor:pointer;list-style:none"><div class="row" style="justify-content:space-between;gap:8px"><div><b style="font-size:16px">${esc(g.ref)}</b> <span class="note">${esc(g.prog)}${g.socio!==S.uid?" · "+esc(memberName(g.socio)):""}</span></div><div class="row" style="gap:4px">${f==="seguimiento" && g.items.length ? `<span class="tag tg-warn">${g.items.length} en seguimiento</span>` : `${g.nuevos?`<span class="tag tg-warn">${g.nuevos} nuevo(s)</span>`:""}<span class="tag tg-mute">${g.items.length}</span>`}</div></div></summary>
          ${g.items.length ? `<div class="list" style="margin-top:8px">${g.items.map(leadItem).join("")}</div>` : `<div class="note" style="margin-top:6px">Sin prospectos todavía.</div>`}${g.code && S.juegos[g.code] && !S.juegos[g.code].anuncio && !S.juegos[g.code].sorteo ? `<button class="btn small ghost" data-avance="${g.code}" style="margin-top:8px">Ver avance de ${esc(firstName(g.ref))}</button>` : ""}</details>`).join("")}</div>
    ${(() => { const rowL = ([c,j])=>{ const m = j.meta || S.programs?.[j.pid]?.meta || {refs:14,cada:4}; const venc = j.until && j.until < Date.now();
        const av = avanceDe(c); return `<div class="item" style="cursor:default"><div style="min-width:0;flex:1"><div class="t">${j.kind==="campana"?"📣 ":j.kind==="amiga"?"👭 ":""}${esc(j.ref||"")}${j.modo==="cuaderno"?` <span class="tag" style="background:#ede9fe;color:#5b21b6">📒 Cuaderno · lo llevamos nosotros</span>`:""}${av.ganados?` <span class="tag tg-good">🎁 ${av.ganados} ganado${av.ganados>1?"s":""}</span>`:""}</div>${j.sorteo ? `<div class="m">📣 ${j.sorteo.modo==="regalo"?"Participa y gana (formulario)":"Sorteo"} · ${j.n||0} participaron · creado ${fmt(j.createdAt||0,{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})} · <a href="${jgLink(c)}" target="_blank" rel="noopener"><b>👀 Abrir como cliente</b></a></div>` : ""}${j.anuncio && !j.sorteo && role()==="admin" && j.socioId===S.uid ? `<div class="m"><button class="btn small ${S.config?.plantillasAd?.[c] ? "" : "ghost"}" data-plt="${c}" style="padding:2px 10px">${S.config?.plantillasAd?.[c] ? "✅ Compartida con distribuidores (tocar para quitar)" : "📋 Compartir con distribuidores"}</button></div>` : ""}${j.anuncio && !j.sorteo ? `<div class="m">📣 Anuncio · 👀 <b>${j.vis||0}</b> entraron · 🎮 <b>${j.jug||0}</b> jugaron · 📝 <b>${j.n||0}</b> dejaron sus datos${j.jug && (j.n||0) <= j.jug ? ` (${Math.round((j.n||0)*100/j.jug)}%)` : ""} · <a href="${jgLink(c)}&prueba=1" target="_blank" rel="noopener"><b>👀 Abrir como cliente</b></a></div>` : ""}<div class="m" ${j.sorteo||j.anuncio?'style="display:none"':""}>${esc(progName(j.pid))} · ${av.amigas} amiga${av.amigas===1?"":"s"} · ${av.visitas} visita${av.visitas===1?"":"s"}${j.kind!=="campana"?` · faltan ${av.falta} para ${regaloDe(j,av.ganados) ? "🎁 "+esc(regaloDe(j,av.ganados)) : `el ${av.ganados?"siguiente ":""}regalo`}`:""}${venc?" · vencido":j.until?" · hasta "+fmt(j.until,{day:"numeric",month:"short"}):""}${j.socioId!==S.uid?" · "+esc(memberName(j.socioId)):""}</div><div class="bar"><i style="width:${Math.min(100, av.base*100/(av.m.refs||14))}%"></i></div></div><div class="row" style="flex-wrap:nowrap;flex:none">${j.kind!=="campana"?`<button class="btn small ghost" data-avance="${c}">Avance</button><button class="btn small ghost" data-editlink="${c}" title="Editar">✏️</button>`:""}${j.modo==="cuaderno" ? `<button class="btn small" data-avance="${c}">📋 Referidos</button>` : `<button class="btn small" data-share="${c}">Mandar</button>`}${j.by===S.uid || j.socioId===S.uid ? `<button class="btn small ghost" data-jdel="${c}" aria-label="Borrar link">🗑️</button>` : ""}</div></div>`; };
      const ads0 = (window.Origen && Origen.adsDe) ? Origen.adsDe(S.juegos, fs) : links.filter(([,j]) => (j.anuncio || j.sorteo) && j.socioId===fs);
      const ads = ads0, cli = links.filter(([,j]) => !(j.anuncio || j.sorteo) && (!fs || j.socioId===fs));
      const optRep = vistaEmp ? {emp:true, nombre:(typeof nomSocio==="function"?nomSocio(fs):memberName(fs))} : {};
      return (SEC==="meta" ? ((verReporteK() && !vistaEmp) ? reporteKCard() : "") + anunciosResCard(ads0, optRep) + ((S.isOwner && !vistaEmp) ? ventaDirCard() : "") + `<div class="card" style="border-left:6px solid #be185d"><h2>📣 Links de anuncios (Meta)${vistaEmp?" de "+esc(cortoSoc(fs)):""}<span class="note">${ads.length}</span></h2>${ads.length?`<div class="list">${ads.slice(0,40).map(rowL).join("")}</div>`:`<div class="empty">Todavía no hay links de anuncios.</div>`}</div>` : "") + (SEC==="ref" ? `      <div class="card"><h2>👭 Links del 4 en 14 y clientes<span class="note">${cli.length}</span></h2>${cli.length?`<div class="list">${cli.slice(0,40).map(rowL).join("")}</div>`:`<div class="empty">Todavía no hay links. Toca “Inscribir cliente”.</div>`}</div>` : ""); })()}
    ${misProgramas().length ? `<div class="card"><h2>👀 Prueba los juegos</h2><p class="note" style="margin-top:-6px">Juégalos tú misma para ver cómo los ve el cliente. No se guarda nada.</p><div style="margin:-2px 0 8px"><button class="btn small" id="try-ad">🎬 Ver como anuncio (para grabar video)</button><span class="note"> Sale «¡Gira y gana!» sin nombre, como en Meta.</span></div><div class="opts">${juegosDe(S.programs?.[misProgramas()[0][0]]).map(([k,t])=>`<button class="opt" data-try="${k}">${t.e} ${t.n}</button>`).join("")}</div></div>` : ""}
    <div class="card"><h2>Mis programas</h2>${mine.length?`<div class="list">${mine.map(([id,p])=>`<button class="item" data-prog="${id}"><div><div class="t">${TI(p.tipo).e} ${esc(p.name)}</div><div class="m">${(p.prizes||[]).map(x=>esc(x.n)).join(" · ")}</div><div class="m">Meta: ${p.meta?.refs||14} referidos, un regalo cada ${p.meta?.cada||4}${p.activo===false?" · pausado":""}</div></div><span class="note">Editar</span></button>`).join("")}</div>`:`<div class="empty">No has creado programas.${progs.length?" Puedes usar los de tu equipo.":""}</div>`}</div>
    ${(() => { const cp = Object.entries(S.programs||{}).filter(([,p]) => p.owner!==S.uid && p.activo!==false && S.members[p.owner]?.role==="admin"); return cp.length ? `<div class="card"><h2>Diseña tu propia ruleta</h2><p class="note" style="margin-top:-6px">La ruleta de Lunaya ya está lista para usar: solo toca "Inscribir cliente". Si quieres una a tu gusto, cópiala y cámbiale lo que quieras: colores, textos, regalos, fotos y mensaje. La copia es solo tuya.</p><div class="list">${cp.map(([id,p])=>`<div class="item" style="cursor:default"><div><div class="t">${TI(p.tipo).e} ${esc(p.name)}</div><div class="m">${(p.prizes||[]).map(x=>esc(x.n)).join(" · ")}</div></div><button class="btn small" data-pcopy="${id}">Copiar y diseñar</button></div>`).join("")}</div></div>` : ""; })()}`;
}
function bindJuego(){
  document.querySelectorAll("[data-leadarea]").forEach(b => b.onclick = () => {
    const id = b.dataset.leadarea;
    if (window.irLugar) irLugar("juego/"+id, "push");
    else { S.f.leadArea = id; S.f.credito = id==="credito"; render(); }
  });
  const back = document.getElementById("la-back"); if (back) back.onclick = () => { if (window.atras) atras(); else { S.f.leadArea = ""; S.f.credito = false; render(); } };
  if (document.querySelector("[data-leadarea]")) return;
  if (document.getElementById("mi-perfil")) return bindMiPerfil();
  if (document.getElementById("cu-q")) return bindCumples();
  if (document.getElementById("vc-q") || document.getElementById("vc-imp")) return bindCanceladas();
  if (document.getElementById("p-mes")) return bindCartucho();
  if (document.querySelector("[data-hc]") || document.getElementById("hc-imp")) return bindCredito();
  document.querySelectorAll("[data-adp]").forEach(b => b.onclick = () => { S.f.adp = b.dataset.adp; render(); });
  document.querySelectorAll("[data-metasub]").forEach(b => b.onclick = () => { S.f.metaSub = b.dataset.metasub || ""; render(); });
  document.querySelectorAll("[data-adcamp]").forEach(b => b.onclick = ev => { ev.preventDefault(); const desdeTabla = !b.closest("#ad-leads"); S.f.adCamp = b.dataset.adcamp || ""; if (desdeTabla) S.f.metaSub = "zona"; S._lzIr = desdeTabla; render(); });
  document.querySelectorAll("[data-adcubo]").forEach(b => b.onclick = () => { S.f.adCubo = b.dataset.adcubo || "todos"; render(); });
  { const lz = document.getElementById("lz-camp"); if (lz) lz.onchange = () => { S.f.adCamp = lz.value || ""; render(); }; }
  if (S._lzIr) { S._lzIr = false; const el = document.getElementById("ad-leads"); if (el && el.scrollIntoView) setTimeout(() => el.scrollIntoView({behavior:"smooth", block:"start"}), 40); }
  document.querySelectorAll("[data-adt]").forEach(b => b.onclick = () => { S.f.adt = b.dataset.adt; render(); });
  document.querySelectorAll("[data-aligerar]").forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = "Achicando fotos…";
    try { const r = await aligerarJuegos(); toast(r.antes > r.despues ? `Listo: de ${Math.round(r.antes/1024)} KB a ${Math.round(r.despues/1024)} KB` : "Las fotos ya estaban livianas"); render(); }
    catch(e){ b.disabled = false; b.textContent = "⚡ Hacer que los juegos carguen más rápido"; writeErr(e); } });
  document.querySelectorAll("[data-plt]").forEach(b => b.onclick = async () => { const c = b.dataset.plt, j = S.juegos[c] || {}; const on = !!S.config?.plantillasAd?.[c];
    try { await S.db.doc("config/main").set({plantillasAd:{[c]: on ? firebase.firestore.FieldValue.delete() : {nombre:String(j.ref||"Campaña").replace(/^Meta\s*·\s*/,"").slice(0,50), tipo:j.tipo || S.programs?.[j.pid]?.tipo || "ruleta", pid:j.pid, ...(j.pv ? {pv:j.pv} : {}), ...(j.solo ? {solo:j.solo} : {}), at:Date.now()}}}, {merge:true}); toast(on ? "Ya no se comparte" : "Compartida: los distribuidores con permiso la ven lista para usar"); render(); } catch(e){ writeErr(e); } });
  document.querySelectorAll("[data-pltuse]").forEach(b => b.onclick = () => crearMiLink(b.dataset.pltuse));
  document.querySelectorAll("[data-pltimg]").forEach(b => b.onclick = () => cambiarImgLink(b.dataset.pltimg));
  /* Regalos propios: la primera vez se hace una copia de la plantilla para él (la de Katerine no cambia); después edita su copia */
  document.querySelectorAll("[data-pltrg]").forEach(b => b.onclick = () => { const c = b.dataset.pltrg, j = S.juegos[c] || {}; if (!S.programs?.[j.pid]) return toast("Esa campaña ya no está disponible");
    if (S.programs[j.pid].owner===S.uid) return openPrograma(j.pid);
    toast("Esta es tu copia: cambia los regalos y fotos como quieras. La de Katerine no cambia.");
    const P0 = JSON.parse(JSON.stringify(S.programs[j.pid])); if (Array.isArray(j.solo) && j.solo.length) P0.prizes = (P0.prizes||[]).filter((x,i) => j.solo.includes(i)); S.programs.__copia = P0;
    openPrograma(null, "__copia", async np => { await S.db.doc("juegos/"+c).update({pid:np, ...(j.solo ? {solo:firebase.firestore.FieldValue.delete()} : {})}); if (S.juegos[c]){ S.juegos[c].pid = np; delete S.juegos[c].solo; } }); delete S.programs.__copia; });
  document.querySelectorAll("[data-pltmi]").forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(jgLink(b.dataset.pltmi)); toast("Link copiado"); } catch { toast(jgLink(b.dataset.pltmi)); } });
  document.querySelectorAll("[data-pltkit]").forEach(b => b.onclick = () => { const [c,m] = b.dataset.pltkit.split("|"); kitPlantilla(c, m); });
  { const ex = document.getElementById("adexcl"); if (ex) ex.onclick = () => metaExcluir(); }
  document.querySelectorAll("[data-addup]").forEach(b => b.onclick = () => duplicarJuego(b.dataset.addup));
  { const rv = document.getElementById("adrev"); if (rv) rv.onclick = () => verRevisarVentas(new Set(S.adCodesRep || [])); }
  { const rc = document.getElementById("adrecount"); if (rc) rc.onclick = () => recontarAds(new Set(S.adCodesRep || [])); }
  { const ar = document.getElementById("adres"); if (ar) ar.onclick = () => { const a = (S.config.adResumen||{});
    const F = [["gasto","💵 Invertido en total ($)"],["leads","Prospectos"],["citas","Citas"],["demos","Demostraciones"],["ventas","Ventas hechas"],["monto","Volumen hecho ($)"],["aprob","Ventas aprobadas"],["montoAp","Volumen aprobado ($)"],["refs","Referidos de esas visitas"]];
    openModal(`<h3>✏️ Editar resumen de anuncios</h3><p class="note" style="margin-top:-6px">Escribe los números correctos. <b>Deja vacío</b> lo que quieras que Lunaya siga sumando sola. El costo por prospecto, por cita y por venta se calcula solo con estos números.</p>
      <div class="grid2">${F.map(([k,l]) => `<label class="f">${l}<input class="i" type="number" inputmode="decimal" min="0" step="${k==="gasto"||k.startsWith("monto")?"0.01":"1"}" data-rs="${k}" value="${a[k] ?? ""}" placeholder="automático"></label>`).join("")}</div>
      <div class="row"><button class="btn" id="rs-ok">Guardar</button>${Object.keys(a).length ? `<button class="btn ghost" id="rs-x">Volver a automático</button>` : ""}<button class="btn ghost" data-close>Cancelar</button></div>`, () => {
      $("#rs-ok").onclick = async () => { const o = {}; document.querySelectorAll("[data-rs]").forEach(i => { const v = i.value.trim(); if (v!=="") o[i.dataset.rs] = Math.max(0, +v); });
        try { await S.db.doc("config/main").set({adResumen: firebase.firestore.FieldValue.delete()}, {merge:true}); if (Object.keys(o).length) await S.db.doc("config/main").set({adResumen:{...o, at:Date.now(), base:{...(S.adAutoT||{})}}}, {merge:true}); closeModal(); toast("Resumen guardado"); } catch(e){ writeErr(e); } };
      const x = document.getElementById("rs-x"); if (x) x.onclick = async () => { try { await S.db.doc("config/main").set({adResumen: firebase.firestore.FieldValue.delete()}, {merge:true}); closeModal(); toast("El resumen vuelve a sumar solo"); } catch(e){ writeErr(e); } }; }); }; }
  document.querySelectorAll("[data-adaj]").forEach(b => b.onclick = () => { const c = b.dataset.adaj, j = (S.juegos||{})[c] || {}, a = ((S.config.adAjuste||{})[c]) || {};
    const L = [["leads","Prospectos"],["llamados","Llamados"],["citas","Citas"],["demos","Demostraciones"],["ventas","Ventas hechas"],["monto","Volumen hecho ($)"],["aprob","Ventas aprobadas"],["montoAp","Volumen aprobado ($)"],["refs","Referidos"]];
    openModal(`<h3>✏️ Editar resultados · ${esc(j.ref||"Anuncio")}</h3><p class="note" style="margin-top:-6px">Escribe el número correcto donde Lunaya no cuadre. <b>Deja vacío</b> lo que quieras que siga contando solo. Se ve en «Desde el inicio».</p>
      <div class="grid2">${L.map(([k,l]) => `<label class="f">${l}<input class="i" type="number" inputmode="decimal" min="0" step="${k.startsWith("monto")?"0.01":"1"}" data-aj="${k}" value="${a[k] ?? ""}" placeholder="automático"></label>`).join("")}</div>
      <div class="row"><button class="btn" id="aj-ok">Guardar</button>${Object.keys(a).length ? `<button class="btn ghost" id="aj-x">Volver todo a automático</button>` : ""}<button class="btn ghost" data-close>Cancelar</button></div>`, () => {
      $("#aj-ok").onclick = async () => { const o = {}; document.querySelectorAll("[data-aj]").forEach(i => { const v = i.value.trim(); if (v!=="") o[i.dataset.aj] = Math.max(0, +v); }); o.at = Date.now(); o.by = S.uid;
        try { await S.db.doc("config/main").update(new firebase.firestore.FieldPath("adAjuste", c), Object.keys(o).length > 2 ? o : firebase.firestore.FieldValue.delete()); closeModal(); toast("Resultados guardados"); } catch(e){ writeErr(e); } };
      const x = document.getElementById("aj-x"); if (x) x.onclick = async () => { try { await S.db.doc("config/main").update(new firebase.firestore.FieldPath("adAjuste", c), firebase.firestore.FieldValue.delete()); closeModal(); toast("Vuelve a contar solo"); } catch(e){ writeErr(e); } }; }); });
  bindVentaDir();
  document.querySelectorAll("[data-adg]").forEach(b => b.onclick = () => { const c = b.dataset.adg, j = (S.juegos||{})[c] || {}, cur = ((S.config.adGasto||{})[c]||{}).m || "";
    openModal(`<h3>💵 Inversión · ${esc(j.ref||"Anuncio")}</h3><p class="note" style="margin-top:-6px">Pon el <b>total gastado</b> en este anuncio desde que empezó. Lo ves en Meta, en la campaña, donde dice <b>«Importe gastado»</b>. Cada vez que lo actualices, pon el total nuevo (no lo de un solo día).</p>
      <label class="f">Total gastado ($)<input class="i" type="number" inputmode="decimal" min="0" step="0.01" id="adg-m" value="${cur}"></label>
      <div class="row"><button class="btn" id="adg-ok">Guardar</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => { $("#adg-ok").onclick = () => { const m = Math.round((+$("#adg-m").value||0)*100)/100; if (m < 0) return;
        S.db.doc("config/main").set({adGasto:{[c]:{m, at:Date.now(), by:S.uid}}}, {merge:true}).then(() => { closeModal(); toast("Inversión guardada"); render(); }, writeErr); }; }); });
  try { const by = sessionStorage.getItem("ly-back-y"); if (by !== null){ sessionStorage.removeItem("ly-back-y"); setTimeout(() => window.scrollTo(0, +by||0), 60); } } catch {}
  document.querySelectorAll("[data-try]").forEach(b => b.onclick = () => probarJuego(S.programs?.[misProgramas()[0]?.[0]], b.dataset.try));
  if (document.getElementById("try-ad")) document.getElementById("try-ad").onclick = () => { const pr = misProgramas(); if (!pr.length) return;
    if (pr.length === 1) { probarJuego(pr[0][1], pr[0][1].tipo, true); return; }
    openModal(`<h3>¿Qué juego quieres grabar?</h3><div class="opts">${pr.map(([pid,p]) => `<button class="opt" data-tad="${pid}">${TI(p.tipo).e} ${esc(p.name||"Programa")}${p.owner!==S.uid?" · de "+esc(firstName(memberName(p.owner))):""}</button>`).join("")}</div><div class="row"><button class="btn ghost" data-close>Cancelar</button></div>`, () => {
      document.querySelectorAll("[data-tad]").forEach(x => x.onclick = () => { const p = S.programs[x.dataset.tad]; probarJuego(p, p.tipo, true); }); }); };
  const m = document.getElementById("main"); if (!m) return; const on = (sel, fn) => m.querySelectorAll(sel).forEach(fn);
  const q = id => document.getElementById(id);
  if (q("jg-newp")) q("jg-newp").onclick = () => openPrograma();
  if (q("jg-ins")) q("jg-ins").onclick = () => openInscribir();
  if (q("jg-camp")) q("jg-camp").onclick = () => openCampana();
  on("[data-lf]", b => b.onclick = () => { S.f.lead = b.dataset.lf; render(); });
  { const lq = document.getElementById("lq"); if (lq) lq.oninput = () => { S.f.lq = lq.value; const p = lq.selectionStart; render(); const n = document.getElementById("lq"); if (n){ n.focus(); try { n.setSelectionRange(p, p); } catch {} } }; }
  document.querySelectorAll("[data-lsoc]").forEach(b => b.onclick = () => { S.f.lsoc = b.dataset.lsoc; render(); });
  document.querySelectorAll("[data-advista]").forEach(b => b.onclick = () => { S.f.adVista = b.dataset.advista; render(); });
  document.querySelectorAll("[data-ademp]").forEach(b => b.onclick = () => { S.f.adVista = "emps"; S.f.adEmp = b.dataset.ademp; render(); });
  document.querySelectorAll("[data-lorig]").forEach(b => b.onclick = () => { const k = b.dataset.lorig; S.f.lorig = k; S.f.lsub = "";
    if (S.f.leadArea && window.irLugar) irLugar("juego/"+k, "replace"); else render(); });
  document.querySelectorAll("[data-lsub]").forEach(b => b.onclick = () => { S.f.lsub = b.dataset.lsub; render(); });
  document.querySelectorAll("[data-adfin]").forEach(b => b.onclick = () => { S.f.adFin = !S.f.adFin; render(); });
  if (q("jg-csv")) q("jg-csv").onclick = () => { const vistaEmp = !!(empsParaMeta().length && S.f.adVista==="emps"); const fs = (vistaEmp && S.f.adEmp) || S.f.lsoc || ""; const l = prospVisibles(fs || undefined).filter(([,x]) => !fs || x.socioId===fs).sort((a,b) => (a[1].at||0) - (b[1].at||0));
    if (!l.length){ toast("No hay prospectos para descargar"); return; }
    csvDownload(`prospectos-${fs ? firstName(memberName(fs)).toLowerCase() : "todos"}-${today()}.csv`, [["Fecha","Programa","Cliente que refirió","Nombre","Teléfono","Regalo","De dónde","Socio","Estado","Notas"],
      ...l.map(([,x]) => [fmt(x.at||Date.now(),{year:"numeric",month:"2-digit",day:"2-digit"}), `${progName(x.pid)} de ${x.ref||""}`, x.ref||"", x.name||"", telFmt(x.tel), x.prize||"", x.kind==="hoja"?"Hoja de referidos":"Jugó la ruleta", memberName(x.socioId), JG_ST[x.status]||x.status||"", x.notes||""])]);
    toast("Descargado. Ábrelo y pégalo en la hoja del Drive"); };
  on("[data-lead]", b => b.onclick = () => openLead(b.dataset.lead));
  on("[data-share]", b => b.onclick = () => openShare(b.dataset.share));
  on("[data-avance]", b => b.onclick = () => openAvance(b.dataset.avance));
  if (window.bindAnuncios) bindAnuncios(m);
  on("[data-lgrp]", b => b.onclick = () => { S.f.lgrp = b.dataset.lgrp; render(); });
  on("[data-editlink]", b => b.onclick = () => openEditLink(b.dataset.editlink));
  on("[data-jdel]", b => b.onclick = async function(){ const code = this.dataset.jdel, j = S.juegos[code] || {};
    if (!this.dataset.sure){ this.dataset.sure = "1"; this.textContent = "¿Borrar?"; this.classList.add("danger"); setTimeout(() => { if (this.isConnected){ delete this.dataset.sure; this.textContent = "🗑️"; this.classList.remove("danger"); } }, 4000); return; }
    try { const ids = Object.keys(S.leads).filter(k => S.leads[k].code===code || k===code+"_ref"); for (const k of ids){ await S.db.doc("leads/"+k).delete().catch(() => {}); delete S.leads[k]; }
      await S.db.doc("juegos/"+code).delete(); delete S.juegos[code]; toast(`Link de ${firstName(j.ref)} borrado`); render(); } catch(e){ writeErr(e); } });
  syncAvance();
  on("[data-prog]", b => b.onclick = () => openPrograma(b.dataset.prog));
  on("[data-pcopy]", b => b.onclick = () => openPrograma(null, b.dataset.pcopy));
}

/* Foto del regalo: cuadrada y liviana para que quepa en la base de datos gratis */
async function fotoChica(file, sz=300){ const url = URL.createObjectURL(file); try { const img = await loadImg(url); const c = document.createElement("canvas"); c.width = c.height = sz; const x = c.getContext("2d"); const s = Math.min(img.width, img.height);
  x.fillStyle = "#fff"; x.fillRect(0,0,sz,sz); x.drawImage(img, (img.width-s)/2, (img.height-s)/2, s, s, 0, 0, sz, sz); return c.toDataURL("image/jpeg", 0.72); } finally { URL.revokeObjectURL(url); } }

function openPrograma(pid, copia, onSaved){
  const P = pid ? JSON.parse(JSON.stringify(S.programs[pid])) : copia ? {...JSON.parse(JSON.stringify(S.programs[copia])), name:(S.programs[copia].name||"")+" (mío)", createdAt:0, owner:""} : {name:"", tema:"oro", textos:{}, tipo:"ruleta", prizes:[{n:"",w:25,img:""},{n:"",w:25,img:""},{n:"",w:25,img:""},{n:"",w:25,img:""}], meta:{refs:14, cada:4}, dias:0, msg:""};
  const rowsHtml = () => P.prizes.map((p,i)=>`<div class="row" style="flex-wrap:nowrap;gap:8px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:8px">
      <label style="cursor:pointer;flex:none">${p.img?`<img src="${p.img}" style="width:56px;height:56px;border-radius:50%;object-fit:cover;display:block">`:`<span style="width:56px;height:56px;border-radius:50%;background:var(--soft);display:grid;place-items:center;font-size:12px;text-align:center;font-weight:700;color:var(--muted)">📷<br>Foto</span>`}<input type="file" accept="image/*" data-pimg="${i}" hidden></label>
      <input class="i" data-pn="${i}" value="${esc(p.n)}" placeholder="Regalo ${i+1}" style="flex:1;min-width:0">
      <label class="note" style="display:flex;align-items:center;gap:3px;flex:none"><input class="i" type="number" min="0" max="100" data-pw="${i}" value="${p.w}" style="width:64px;padding:8px 6px">%</label>
      <button class="btn small ghost" data-pdel="${i}" aria-label="Quitar" style="flex:none">✕</button></div>`).join("");
  const tot = () => P.prizes.reduce((t,p)=>t+(+p.w||0),0); const minReg = () => P.tipo==="puzzle" ? 1 : 2;
  openModal(`<h3>${pid?"Editar programa":"Nuevo programa"}</h3>
    <label class="f">Nombre del programa<input class="i" id="pg-name" value="${esc(P.name)}" placeholder="Ej.: Ruleta 4 en 14"></label>
    <div><div class="eyebrow" style="margin-bottom:6px">Tipo de juego</div><div class="opts">${Object.entries(TIPOS_JG).map(([k,t])=>`<button class="opt ${(P.tipo||"ruleta")===k?"on":""}" data-ptipo="${k}">${t.e} ${t.n}</button>`).join("")}</div><p class="note" id="pg-td" style="margin:4px 0 0">${esc(TI(P.tipo).d)}</p></div>
    <div id="pg-precio" ${P.tipo==="precio"?"":"hidden"} style="border:1px solid var(--line);border-radius:12px;padding:10px"><div class="eyebrow" style="margin-bottom:6px">💲 Producto para adivinar</div><div class="grid2"><label class="f">Nombre del producto<input class="i" id="pg-pn" value="${esc(P.precio?.n||"")}" placeholder="Ej.: Extractor de jugos" maxlength="60"></label><label class="f">Precio real (USD)<input class="i" type="number" min="5" id="pg-pv" value="${P.precio?.v||""}" placeholder="Ej.: 899"></label></div><label class="note" style="cursor:pointer;display:flex;gap:8px;align-items:center"><span id="pg-pimg">${P.precio?.img?`<img src="${P.precio.img}" style="width:48px;height:48px;border-radius:10px;object-fit:cover">`:"📷"}</span> Foto del producto (opcional)<input type="file" accept="image/*" id="pg-pfile" hidden></label><p class="note" style="margin:4px 0 0">Se muestran 3 precios: el real y dos falsos. Acierte o no, igual raspa y gana su regalo.</p></div>
    <div id="pg-pz" ${P.tipo==="puzzle"?"":"hidden"} style="border:1px solid var(--line);border-radius:12px;padding:10px"><label class="f">🧩 Segundos para armar el rompecabezas<input class="i" type="number" min="20" max="180" id="pg-seg" value="${P.seg||60}"></label><p class="note" style="margin:4px 0 0">El rompecabezas es la foto del regalo que le toca (por eso conviene ponerle foto a cada regalo). Si se le acaba el tiempo, lo puede volver a intentar.</p></div>
    <div id="pg-quiz" ${P.tipo==="quiz"?"":"hidden"} style="border:1px solid var(--line);border-radius:12px;padding:10px"><div class="eyebrow" style="margin-bottom:6px">📝 Preguntas del test</div><ol class="note" style="margin:0;padding-left:18px">${QUIZ.map(x=>`<li>${esc(x.q)}</li>`).join("")}</ol><p class="note" style="margin:6px 0 0">Al final le sale su nivel (🟢 verde, 🟡 amarillo o 🔴 rojo) con un consejo, raspa su regalo y el resultado te llega en el prospecto.</p></div>
    <div><div class="eyebrow" style="margin-bottom:6px">Regalos · toca el círculo para poner la foto</div><div id="pg-rows" style="display:grid;gap:8px">${rowsHtml()}</div>
      <div class="row" style="margin-top:8px;justify-content:space-between"><button class="btn small ghost" id="pg-add">+ Agregar regalo</button><span class="note" id="pg-tot"></span></div>
      <p class="note" style="margin:4px 0 0">Pon 0% al regalo que quieres que se vea pero que nunca salga.</p></div>
    <label class="f">Cada regalo se gana por<select class="i" id="pg-cuenta"><option value="visitas" ${P.meta.cuenta!=="amigas"?"selected":""}>Visitas hechas a sus referidos (demostración)</option><option value="amigas" ${P.meta.cuenta==="amigas"?"selected":""}>Amigas que juegan</option></select></label>
    <div class="grid2"><label class="f">Meta de referidos<input class="i" type="number" min="1" id="pg-refs" value="${P.meta.refs}"></label><label class="f">Un regalo cada<input class="i" type="number" min="1" id="pg-cada" value="${P.meta.cada}"></label><label class="f">Días que dura cada link<input class="i" type="number" min="0" max="60" id="pg-dias" value="${P.diasFijo && P.dias>0 ? P.dias : 0}"><span class="note">0 = el link dura siempre. Pon un número solo si quieres que venza.</span></label></div>
    <label class="f">Mensaje que el cliente manda a sus amigas ({link} es donde va el link)<textarea class="i" id="pg-msg" style="min-height:160px">${esc(P.msg || defMsg(P.tipo))}</textarea></label>
    <div><div class="eyebrow" style="margin-bottom:6px">Diseño</div>
      <div class="opts">${Object.entries(TEMAS).map(([k,t])=>`<button class="opt ${(P.tema||"oro")===k?"on":""}" data-tema="${k}" style="display:flex;gap:8px;align-items:center"><span style="width:28px;height:28px;border-radius:50%;flex:none;background:linear-gradient(135deg,${t.g[0]},${t.g[1]} 50%,${t.bg[2]});border:2px solid ${t.ink}"></span>${t.n}</button>`).join("")}</div></div>
    <div><div class="eyebrow" style="margin-bottom:6px">Fondo</div><div class="opts" id="pg-fondos"></div><input type="file" accept="image/*" id="pg-ffile" hidden></div>
    <div class="grid2">${[["top","Texto de arriba"],["pill","Debajo del nombre"],["sub","Frase de invitación"],["btn","Botón"]].map(([k,l])=>`<label class="f">${l}<input class="i" data-tx="${k}" value="${esc((P.textos||{})[k]||TXT_DEF(P.tipo)[k]||"")}" maxlength="60"></label>`).join("")}</div>
    <div class="row"><button class="btn small" id="pg-try" type="button">▶️ Probar el juego</button><button class="btn small ghost" id="pg-prev" type="button">🖼️ Ver la imagen con QR</button></div><div id="pg-pv"></div>
    <label class="f">⏰ Cuenta regresiva para reservar el regalo<select class="i" id="pg-reloj">${[[0,"Sin cuenta regresiva"],[24,"24 horas"],[48,"48 horas"],[72,"72 horas"]].map(([v,l])=>`<option value="${v}" ${(+P.reloj||0)===v?"selected":""}>${l}</option>`).join("")}</select><span class="note">Al ganar, le sale un reloj: si no deja sus datos a tiempo, pierde el regalo. Hace que respondan más rápido.</span></label>
    <label class="note" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="pg-otra" ${P.otraVez!==false?"checked":""}> 🔄 Otra oportunidad: el primer intento no gana (ruleta: casilla "¡Otra vez!"; caja: sale vacía; rasca: "sigue participando"; tiro: el pajarito esquiva) y en el segundo sí gana</label>
    <label class="note" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="pg-mus" ${P.musica!==false?"checked":""}> Música alegre en el juego (la persona la puede apagar)</label>
    ${pid?`<label class="note" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="pg-act" ${P.activo!==false?"checked":""}> Programa activo (se puede usar para inscribir clientes)</label>`:""}
    <div class="row"><button class="btn" id="pg-save">Guardar programa</button><button class="btn ghost" data-close>Cancelar</button></div>`, bind);
  function bind(){
    const q = id => document.getElementById(id);
    const paint = () => { q("pg-rows").innerHTML = rowsHtml(); const t = tot(); q("pg-tot").innerHTML = `Total: <b>${t}%</b>${t!==100?" (se ajusta solo)":""}`; binds(); };
    function binds(){
      document.querySelectorAll("[data-pn]").forEach(x => x.oninput = () => { P.prizes[+x.dataset.pn].n = x.value; });
      document.querySelectorAll("[data-pw]").forEach(x => x.oninput = () => { P.prizes[+x.dataset.pw].w = Math.max(0, +x.value||0); const t = tot(); q("pg-tot").innerHTML = `Total: <b>${t}%</b>${t!==100?" (se ajusta solo)":""}`; });
      document.querySelectorAll("[data-pdel]").forEach(x => x.onclick = () => { if (P.prizes.length <= minReg()){ toast(minReg()===1 ? "Deja al menos 1 regalo" : "Deja al menos 2 regalos (en el rompecabezas puede ser 1)"); return; } P.prizes.splice(+x.dataset.pdel, 1); paint(); });
      document.querySelectorAll("[data-pimg]").forEach(x => x.onchange = async () => { const f = x.files[0]; if (!f) return; try { P.prizes[+x.dataset.pimg].img = await fotoChica(f); paint(); } catch { toast("No se pudo leer esa foto"); } });
    }
    paint();
    document.querySelectorAll("[data-tema]").forEach(b => b.onclick = () => { P.tema = b.dataset.tema; document.querySelectorAll("[data-tema]").forEach(x => x.classList.toggle("on", x===b)); });
    const paintF = () => { const f = P.fondo || ""; q("pg-fondos").innerHTML = [["colores","Solo colores"],["cocina","Cocina"],["foto","📷 Subir mi foto"]].map(([k,l]) => `<button class="opt ${(k==="foto" ? /^data:/.test(f) : k==="cocina" ? (!f || f==="cocina") : f===k) ? "on" : ""}" data-fondo="${k}" type="button" style="display:flex;gap:8px;align-items:center">${k==="cocina"?`<img src="fondo-cocina-ad.jpg?v=1" style="width:34px;height:34px;border-radius:8px;object-fit:cover">`:k==="foto"&&/^data:/.test(f)?`<img src="${f}" style="width:34px;height:34px;border-radius:8px;object-fit:cover">`:""}${l}</button>`).join("");
      document.querySelectorAll("[data-fondo]").forEach(b => b.onclick = () => { const k = b.dataset.fondo; if (k==="foto") q("pg-ffile").click(); else { P.fondo = k; paintF(); } }); };
    paintF();
    q("pg-ffile").onchange = async () => { const f = q("pg-ffile").files[0]; if (!f) return; try { const url = URL.createObjectURL(f); const img = await loadImg(url); URL.revokeObjectURL(url); const k = Math.min(1, 720/Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); P.fondo = c.toDataURL("image/jpeg", 0.65); paintF(); } catch { toast("No se pudo leer esa foto"); } };
    const readTx = () => { const t = {}; document.querySelectorAll("[data-tx]").forEach(i => { const v = i.value.trim(); if (v && v !== (TXT_DEF(P.tipo)[i.dataset.tx]||"")) t[i.dataset.tx] = v.slice(0,60); }); return t; };
    q("pg-prev").onclick = async () => { q("pg-prev").disabled = true; try { const bl = await promoImg({ref:"Amada Segura"}, {...P, textos:readTx(), prizes:P.prizes.filter(x=>x.n)}, APP_URL+"?j=EJEMPLO1"); q("pg-pv").innerHTML = `<img src="${URL.createObjectURL(bl)}" style="width:100%;border-radius:12px;margin-top:6px">`; } catch(e){ console.log(e); toast("No se pudo crear la vista previa"); } q("pg-prev").disabled = false; };
    q("pg-try").onclick = () => { const pr = P.prizes.map(p => ({n:(p.n||"").trim(), w:Math.max(0,+p.w||0), img:p.img||""})).filter(p => p.n); if (pr.length < minReg()){ toast("Pon al menos "+minReg()+" regalo"+(minReg()>1?"s":"")+" con nombre para probar"); return; }
      const precio = P.tipo==="precio" ? {n:q("pg-pn").value.trim() || "Producto", v:Math.round(+q("pg-pv").value||0) || 100, img:P.precio?.img||""} : null;
      probarJuego({...P, prizes:pr, textos:readTx(), otraVez:q("pg-otra").checked, musica:q("pg-mus").checked, reloj:+q("pg-reloj").value||0, seg:+(q("pg-seg")?.value)||60, ...(precio?{precio}:{})}); };
    q("pg-add").onclick = () => { if (P.prizes.length >= 8){ toast("Máximo 8 regalos"); return; } P.prizes.push({n:"", w:0, img:""}); paint(); };
    q("pg-pfile").onchange = async () => { const f = q("pg-pfile").files[0]; if (!f) return; try { P.precio = {...(P.precio||{}), img: await fotoChica(f)}; q("pg-pimg").innerHTML = `<img src="${P.precio.img}" style="width:48px;height:48px;border-radius:10px;object-fit:cover">`; } catch { toast("No se pudo leer esa foto"); } };
    document.querySelectorAll("[data-ptipo]").forEach(b => b.onclick = () => { const old = P.tipo; P.tipo = b.dataset.ptipo; document.querySelectorAll("[data-ptipo]").forEach(x => x.classList.toggle("on", x===b)); q("pg-td").textContent = TI(P.tipo).d; q("pg-precio").hidden = P.tipo!=="precio"; q("pg-quiz").hidden = P.tipo!=="quiz"; q("pg-pz").hidden = P.tipo!=="puzzle"; if (q("pg-msg").value === defMsg(old)) q("pg-msg").value = defMsg(P.tipo);
      document.querySelectorAll("[data-tx]").forEach(i => { const k = i.dataset.tx; if (!i.value.trim() || i.value.trim() === (TXT_DEF(old)[k]||"")) i.value = TXT_DEF(P.tipo)[k] || ""; }); });
    q("pg-save").onclick = async () => {
      P.name = q("pg-name").value.trim(); const prizes = P.prizes.map(p => ({n:p.n.trim().slice(0,40), w:Math.max(0,+p.w||0), img:p.img||""})).filter(p => p.n);
      if (!P.name){ toast("Ponle un nombre al programa"); return; } if (prizes.length < minReg()){ toast(minReg()===1 ? "Pon al menos 1 regalo con nombre" : "Pon al menos 2 regalos con nombre (en el rompecabezas puede ser 1)"); return; }
      if (!prizes.some(p => p.w > 0)) prizes.forEach(p => p.w = 1);
      const msg = q("pg-msg").value.trim(); if (!msg.includes("{link}")){ toast("El mensaje necesita {link} para poner el link"); return; }
      const precio = P.tipo==="precio" ? {n:q("pg-pn").value.trim().slice(0,60), v:Math.round(+q("pg-pv").value||0), img:P.precio?.img||""} : null;
      if (precio && (!precio.n || precio.v < 5)){ toast("Pon el nombre y el precio real del producto"); return; }
      const doc = {name:P.name.slice(0,60), tipo:P.tipo, prizes, meta:{refs:Math.max(1,+q("pg-refs").value||14), cada:Math.max(1,+q("pg-cada").value||4), cuenta:q("pg-cuenta").value}, dias:Math.min(60,Math.max(0,Math.round(+q("pg-dias").value||0))), diasFijo:(+q("pg-dias").value||0) > 0, msg, owner:pid ? P.owner : S.uid, activo: pid ? q("pg-act").checked : true, musica: q("pg-mus").checked, tema: P.tema || "oro", textos: readTx(), fondo: P.fondo || "", reloj: +q("pg-reloj").value || 0, otraVez: q("pg-otra").checked, ...(P.tipo==="puzzle" ? {seg: Math.min(180, Math.max(20, +q("pg-seg").value || 60))} : {}), ...(precio ? {precio} : {}), createdAt:P.createdAt||Date.now(), updatedAt:Date.now()};
      if (JSON.stringify(doc).length > 900000){ toast("Las fotos pesan mucho. Quita alguna e intenta de nuevo."); return; }
      q("pg-save").disabled = true;
      try { if (pid) await S.db.doc("programs/"+pid).set(doc); else { const nr = await S.db.collection("programs").add(doc); if (onSaved) await onSaved(nr.id); } closeModal(); toast("Programa guardado"); } catch(e){ q("pg-save").disabled = false; writeErr(e); }
    };
  }
}

/* Para quién se crea el link: la telemarketer escoge el socio; el socio, él mismo */
function socioOpts(sel){ const r = role(); const l = r==="tele" ? sociosPara(S.me ? {...S.me, id:S.uid} : null) : r==="admin" ? [{id:S.uid, name:S.me?.name||"Yo"}, ...socios().filter(s=>s.id!==S.uid && S.members[s.id]?.upline===S.uid)] : [{id:S.uid, name:S.me?.name||"Yo"}];
  return l.map(s => `<option value="${s.id}" ${s.id===sel?"selected":""}>${s.id===S.uid?"Yo ("+esc(s.name)+")":esc(s.name)}</option>`).join(""); }
function juegoBase(sid, pid){ const sm = S.members[sid] || {}; const p = S.programs[pid] || {};
  return {pid, socioId:sid, up: sm.upline || "", tv: S.members[pagadorDe(sid)]?.role==="admin", by:S.uid, n:0, until: (p.diasFijo && p.dias > 0) ? Date.now() + p.dias*864e5 : 0, createdAt:Date.now(), meta:p.meta||{refs:14,cada:4}}; }
function progSel(id){ const l = misProgramas(); return `<label class="f">Programa<select class="i" id="${id}">${l.map(([pid,p])=>`<option value="${pid}">${TI(p.tipo).e} ${esc(p.name)}${p.owner!==S.uid?(esDir(p.owner)?" · Lunaya (listo para usar)":" · de "+esc(firstName(memberName(p.owner)))):""}</option>`).join("")}</select></label>`; }

/* Regalos por los que participa cada cliente: uno por cada nivel (ej.: a las 4, 8 y 12 visitas) */
const nivelesDe = meta => { const m = {refs:14, cada:4, ...(meta||{})}; return Math.max(1, Math.floor(m.refs/m.cada)); };
const regaloDe = (j, i) => String((j?.regalos||[])[i]||"").trim();
const regalosVacios = j => !(j?.regalos||[]).some(x => String(x||"").trim());
function regalosHtml(pre, meta, vals, pid){ const m = {refs:14, cada:4, ...(meta||{})}; const n = nivelesDe(m); const P = S.programs?.[pid] || {};
  return `<div class="f"><span>¿Por qué regalo participa? <span class="note">(opcional)</span></span><datalist id="${pre}-dl">${(P.prizes||[]).map(x => `<option value="${esc(x.n)}">`).join("")}</datalist>
    <div class="grid2">${[...Array(n)].map((_,i) => `<label class="f" style="font-weight:600">Regalo ${n>1?i+1:""} · a las ${(i+1)*m.cada} ${m.cuenta==="amigas"?"amigas":"visitas"}<input class="i" data-rg="${pre}" list="${pre}-dl" value="${esc((vals||[])[i]||"")}" placeholder="Ej.: Tazón" autocomplete="off"></label>`).join("")}</div></div>`; }
const leerRegalos = pre => [...document.querySelectorAll(`[data-rg="${pre}"]`)].map(x => x.value.trim().slice(0,60));
function openInscribir(){
  if (!misProgramas().length){ toast("Primero crea un programa"); openPrograma(); return; }
  openModal(`<h3>Inscribir cliente</h3>
    <div class="chips"><button class="chip on" data-inm="ruleta">🎡 Con juego (le mandamos el link)</button><button class="chip" data-inm="cuaderno">📒 Por cuaderno (nosotros llamamos)</button></div>
    <p class="note" style="margin:0" id="in-exp">El cliente le manda el link a sus amigas. Ellas giran, ganan y te llegan como prospectos.</p>
    ${progSel("in-p")}<div id="in-jw">${juegoSel("in-j")}</div>
    <label class="f">Para el socio<select class="i" id="in-s">${socioOpts(S.world && role()==="tele" ? S.world : S.uid)}</select></label>
    <div class="grid2"><label class="f">Nombre del cliente<input class="i" id="in-n" placeholder="Ej.: Amada Segura" autocomplete="off"></label><label class="f">Su teléfono<input class="i" id="in-t" inputmode="tel" autocomplete="off"></label></div>
    <div id="in-h"></div>
    <div id="in-rgw"></div>
    <div class="row"><button class="btn" id="in-ok">Crear link</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => {
    const q = id => document.getElementById(id);
    bindJuegoSel("in-j", "in-p"); let modo = "ruleta";
    document.querySelectorAll("[data-inm]").forEach(b => b.onclick = () => { modo = b.dataset.inm; document.querySelectorAll("[data-inm]").forEach(z => z.classList.toggle("on", z===b));
      q("in-jw").style.display = modo==="cuaderno" ? "none" : ""; q("in-ok").textContent = modo==="cuaderno" ? "Crear su 4 en 14" : "Crear link";
      q("in-exp").innerHTML = modo==="cuaderno" ? "El cliente no quiere mandar mensajes: te dio los nombres y teléfonos (en el cuaderno). <b>Ustedes le dan el seguimiento</b>: después de crearlo pegas sus referidos y cada visita hecha le suma a su 4 en 14." : "El cliente le manda el link a sus amigas. Ellas giran, ganan y te llegan como prospectos."; });
    const rg = () => { const pid = q("in-p").value; const vals = leerRegalos("in"); q("in-rgw").innerHTML = regalosHtml("in", S.programs?.[pid]?.meta, vals, pid); }; rg(); q("in-p").addEventListener("change", rg);
    q("in-t").onchange = async () => { const h = await getHistAny(q("in-s").value, q("in-t").value); q("in-h").innerHTML = histHtml(h); if (h && h.name && !q("in-n").value.trim()) q("in-n").value = h.name; };
    q("in-ok").onclick = async () => { const name = q("in-n").value.trim(), t = telOk(q("in-t").value), pid = q("in-p").value, sid = q("in-s").value;
      if (!name){ toast("Escribe el nombre del cliente"); return; } if (q("in-t").value.trim() && !t){ toast("El teléfono debe tener 10 dígitos"); return; }
      q("in-ok").disabled = true; const code = newCode() + newCode().slice(0,2); const base = juegoBase(sid, pid);
      try { const bt = S.db.batch(); const regalos = leerRegalos("in"); const tj = q("in-j").value; bt.set(S.db.doc("juegos/"+code), {...base, ref:name.slice(0,60), kind:"cliente", tipo:tj, ...(modo==="cuaderno"?{modo:"cuaderno"}:{}), ...(regalos.some(Boolean)?{regalos}:{})});
        bt.set(S.db.doc("leads/"+code+"_ref"), {code, pid, name:name.slice(0,60), tel:t||"", kind:"ref", status:"ref", socioId:sid, up:base.up, tv:base.tv, by:S.uid, ref:name.slice(0,60), at:Date.now()}); await bt.commit();
        S.juegos[code] = {...base, ref:name, kind:"cliente", regalos, tipo:tj, ...(modo==="cuaderno"?{modo:"cuaderno"}:{})}; S.leads[code+"_ref"] = {name, tel:t, kind:"ref"}; closeModal(); if (modo==="cuaderno"){ toast("Listo: ahora pega sus referidos del cuaderno"); setTimeout(() => openAvance(code), 300); } else openShare(code); } catch(e){ q("in-ok").disabled = false; writeErr(e); } };
  });
}

/* Desde una cita: se crea (o se reusa) el link de la ruleta del cliente con su nombre y teléfono, y se abre listo para mandarlo */
const juegoDeCita = apptId => (Object.entries(S.juegos||{}).find(([,j]) => j.cita===apptId) || [])[0];
async function ruletaDeCita(apptId, opt){ const a = S.appts?.[apptId]; if (!a) return; const ya = juegoDeCita(apptId); if (ya){ openShare(ya); return; }
  const pr = misProgramas(); if (!pr.length){ toast("Primero crea un programa"); openPrograma(); return; }
  if (!opt){ openModal(`<h3>Mandarle un juego a ${esc(a.client||"el cliente")}</h3>${progSel("rc-p")}${juegoSel("rc-j")}<div class="row"><button class="btn" id="rc-ok">Crear link</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => {
      bindJuegoSel("rc-j", "rc-p"); document.getElementById("rc-ok").onclick = () => ruletaDeCita(apptId, {pid:document.getElementById("rc-p").value, tipo:document.getElementById("rc-j").value}); }); return; }
  const pid = opt.pid || pr[0][0], sid = a.socioId, name = String(a.client||"Cliente").trim().slice(0,60), t = telOk(a.phone) || "";
  const code = newCode() + newCode().slice(0,2); const base = juegoBase(sid, pid);
  try { const bt = S.db.batch(); bt.set(S.db.doc("juegos/"+code), {...base, ref:name, kind:"cliente", cita:apptId, tipo:opt.tipo||""});
    bt.set(S.db.doc("leads/"+code+"_ref"), {code, pid, name, tel:t, kind:"ref", status:"ref", socioId:sid, up:base.up, tv:base.tv, by:S.uid, ref:name, at:Date.now()}); await bt.commit();
    S.juegos[code] = {...base, ref:name, kind:"cliente", cita:apptId, tipo:opt.tipo||""}; S.leads[code+"_ref"] = {name, tel:t, kind:"ref"}; closeModal(); openShare(code); } catch(e){ writeErr(e); } }
window.ruletaDeCita = ruletaDeCita; window.juegoDeCita = juegoDeCita;
/* Editar los datos de un link: nombre real, nombre que sale en la ruleta y la imagen, teléfono, dirección, notas y vigencia */
function openEditLink(code){ const j = S.juegos[code]; if (!j) return; const R = S.leads[code+"_ref"] || {}; const hasta = j.until ? new Date(j.until).toISOString().slice(0,10) : "";
  openModal(`<h3>Editar link de ${esc(j.ref||"")}</h3>
    <div class="grid2"><label class="f">Nombre del cliente (el real, lo ven ustedes)<input class="i" id="el-n" value="${esc(j.ref||"")}" autocomplete="off"></label>
      <label class="f">Teléfono<input class="i" id="el-t" value="${esc(telFmt(R.tel||""))}" inputmode="tel" autocomplete="off"></label>
      <label class="f">Dirección<input class="i" id="el-d" value="${esc(R.dir||"")}" autocomplete="off"></label>
      <label class="f">Ciudad<input class="i" id="el-c" value="${esc(R.ciudad||"")}" autocomplete="off"></label></div>
    <label class="f">Nombre que sale en la ruleta y en la imagen<input class="i" id="el-a" value="${esc(j.alias||"")}" placeholder="${esc(j.ref||"")}" autocomplete="off"><span class="note">Vacío = sale el nombre del cliente. Si no quiere que salga, escribe otro o marca la casilla.</span></label>
    <label class="note" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="el-o" ${j.alias==="Tu amiga"?"checked":""}> No mostrar su nombre (sale "Tu amiga")</label>
    ${j.kind!=="campana" ? regalosHtml("el", j.meta || S.programs?.[j.pid]?.meta, j.regalos, j.pid) : ""}
    <label class="f">Notas<textarea class="i" id="el-no">${esc(R.notas||"")}</textarea></label>
    ${j.kind!=="amiga" ? `<label class="f">Válido hasta<input class="i" type="date" id="el-u" value="${hasta}" max="${new Date(Date.now()+60*864e5).toISOString().slice(0,10)}" ${j.until?"":"disabled"}></label>
    <label class="note" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="el-ui" ${j.until?"":"checked"}> Sin vencimiento (ilimitado)</label>` : ""}
    <div class="row"><button class="btn" id="el-s">Guardar</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => {
    const q = x => document.getElementById(x);
    if (q("el-ui")) q("el-ui").onchange = () => { q("el-u").disabled = q("el-ui").checked; if (!q("el-ui").checked && !q("el-u").value) q("el-u").value = new Date(Date.now()+30*864e5).toISOString().slice(0,10); };
    q("el-o").onchange = () => { if (q("el-o").checked) q("el-a").value = "Tu amiga"; else if (q("el-a").value==="Tu amiga") q("el-a").value = ""; };
    q("el-s").onclick = async () => { const nm = q("el-n").value.trim().slice(0,60), tv = q("el-t").value.trim(), t = telOk(tv);
      if (nm.length < 2){ toast("Escribe el nombre"); return; } if (tv && !t){ toast("El teléfono debe tener 10 dígitos"); return; }
      const al = q("el-o").checked ? "Tu amiga" : q("el-a").value.trim().slice(0,60); const o = {ref:nm, alias:al}; if (j.kind!=="campana") o.regalos = leerRegalos("el");
      if (q("el-ui") && q("el-ui").checked){ if (j.until) o.until = 0; }
      else if (q("el-u") && q("el-u").value){ const u = new Date(q("el-u").value+"T23:59:00").getTime(); if (u !== j.until) o.until = u; }
      q("el-s").disabled = true;
      try { await S.db.doc("juegos/"+code).update(o); Object.assign(j, o);
        const lr = {name:nm, ref:nm, tel:t||"", dir:q("el-d").value.trim().slice(0,120), ciudad:q("el-c").value.trim().slice(0,60), notas:q("el-no").value.trim().slice(0,500)};
        const ex = !!S.leads[code+"_ref"];
        await (ex ? S.db.doc("leads/"+code+"_ref").update(lr) : S.db.doc("leads/"+code+"_ref").set({code, pid:j.pid, kind:"ref", status:"ref", socioId:j.socioId, up:j.up||"", tv:!!j.tv, by:j.by, at:Date.now(), ...lr}))
          .then(() => { S.leads[code+"_ref"] = {...(S.leads[code+"_ref"]||{kind:"ref"}), ...lr}; }).catch(e => { console.log("ref", e); toast("El nombre se guardó; el teléfono y la dirección no (pega las reglas nuevas)"); });
        toast("Guardado"); closeModal(); render(); } catch(e){ q("el-s").disabled = false; writeErr(e); } };
  }); }
/* Avance del cliente: cuántas amigas, cuántas visitas, regalos ganados y mensaje listo para mandarle */
function openAvance(code){ const j = S.juegos[code]; if (!j) return; const a = avanceDe(code); const cli = S.leads[code+"_ref"] || {}; const tel = telOk(cli.tel);
  const ls = refsDe(code).map(([id,l]) => ({...l, _id:id})).sort((x,y)=>(y.at||0)-(x.at||0)); const R = S.leads[code+"_ref"] || {};
  openModal(`<h3>Avance de ${esc(j.ref)}</h3>
    <button class="btn small ghost" id="av-ed" style="justify-self:start">✏️ Editar datos del link</button>
    <div class="tiles"><div class="tile"><b>${ls.length}</b><span>Referidos</span><small>${a.amigas} jugaron la ruleta</small></div><div class="tile"><b>${a.visitas}</b><span>Visitas hechas</span></div><div class="tile acc"><b>${a.ganados}</b><span>Regalos ganados</span><small>de ${a.max} · uno cada ${a.m.cada} ${a.m.cuenta==="amigas"?"amigas":"visitas"}</small></div></div>
    ${regalosVacios(j) ? `<button class="btn small ghost" id="av-rg" style="justify-self:start">🎁 Poner por qué regalo participa</button>` : `<div class="list">${[...Array(a.max)].map((_,i) => regaloDe(j,i) ? `<div class="item ${i<a.ganados?"":""}" style="cursor:default;padding:8px 12px"><span>${i<a.ganados?"✅":"🎁"} <b>${esc(regaloDe(j,i))}</b> <span class="note">a las ${(i+1)*a.m.cada} ${a.m.cuenta==="amigas"?"amigas":"visitas"}</span></span><span class="note">${i<a.ganados?"ganado":i===a.ganados?`le faltan ${a.falta}`:""}</span></div>` : "").join("")}</div>`}
    ${a.falta?`<p class="note" style="margin:0">Le faltan <b>${a.falta}</b> ${a.m.cuenta==="amigas"?"amigas":"visitas"} para el ${a.ganados?"siguiente ":""}regalo.</p>`:`<div class="banner good">🏆 Llegó a la meta.</div>`}
    <div class="eyebrow">Referidos de ${esc(firstName(j.ref))}</div>
    ${propiosDe(code).length ? `<div class="banner warn">🔁 ${esc(firstName(j.ref))} jugó su propio link (${propiosDe(code).map(([,l]) => esc(l.name||"")).join(", ")}): <b>no suma</b> a su 4 en 14. Queda en Leads como «${esc(Propio.ETIQUETA)}».</div>` : ""}
    ${ls.length?`<div class="list">${ls.map(l => { const ap = l.apptId && S.appts?.[l.apptId]; const t = telOk(l.tel); return `<div class="item" style="cursor:default"><div style="min-width:0"><div class="t">${esc(l.name||"Sin nombre")} <span class="note">${l.kind==="jugador"?"🎡 jugó":"📋 hoja"}</span></div><div class="m">${telFmt(l.tel)} · ${ap ? (ap.status==="hecha" ? "✅ Visita hecha" : ap.status==="agendada" ? "📅 Cita "+fmtWhen(ap.when) : APPT_ST[ap.status]||ap.status) : (JG_ST[l.status]||l.status)}${l.enviado?" · mensaje enviado":""}</div></div>${t && l.kind==="hoja" && !ap ? `<a class="btn small ${l.enviado?"ghost":""}" target="_blank" rel="noopener" data-envia="${l._id}" href="https://wa.me/1${t}?text=${encodeURIComponent(msgReferido(code, l.name))}">${l.enviado?"Reenviar":"Mandar ruleta"}</a>` : ""}</div>`; }).join("")}</div>`:`<div class="empty">Todavía no hay referidos. Agrégalos de la hoja aquí abajo.</div>`}
    <details ${ls.length?"":"open"}><summary class="btn small ghost" style="display:inline-flex">📋 Agregar contactos de la hoja</summary>
      <label class="f" style="margin-top:8px">Uno por línea: nombre y teléfono<textarea class="i" id="av-hoja" style="min-height:120px" placeholder="Rosa Linares 619 555 1234&#10;Claudia (858) 555-9876"></textarea></label>
      <div class="row" style="margin-top:6px"><button class="btn small" id="av-add">Agregar a ${esc(firstName(j.ref))}</button><label class="btn small ghost" style="cursor:pointer">📷 ${R.foto?"Cambiar foto de la hoja":"Subir foto de la hoja"}<input type="file" accept="image/*" id="av-foto" hidden></label></div>
      ${R.foto?`<a href="${R.foto}" target="_blank" rel="noopener"><img src="${R.foto}" alt="Hoja de referidos" style="width:100%;border-radius:10px;margin-top:8px;border:1px solid var(--line)"></a><p class="note" style="margin:4px 0 0">La telemarketer puede pasar los contactos de la foto a la lista de arriba.</p>`:""}</details>
    <p class="note" style="margin:0">Cuenta como visita cuando la cita de esa amiga se agenda desde Ruleta y se marca “Demostración hecha”.</p>
    <label class="f">Mensaje para ${esc(firstName(j.ref))}<textarea class="i" id="av-m" style="min-height:150px">${esc(msgAvance(code))}</textarea></label>
    <div class="row"><a class="btn" id="av-wa" target="_blank" rel="noopener">WhatsApp${tel?" a "+esc(firstName(j.ref)):""}</a><a class="btn dark" id="av-sms">Mensaje de texto</a><button class="btn ghost" data-close>Cerrar</button></div>
    ${j.by===S.uid || j.socioId===S.uid ? `<button class="btn small ghost" id="av-del" style="justify-self:start">🗑️ Borrar este link y sus prospectos</button>` : ""}`, () => {
    const q = x => document.getElementById(x);
    q("av-ed").onclick = () => openEditLink(code); if (q("av-rg")) q("av-rg").onclick = () => openEditLink(code);
    const upd = () => { const t = q("av-m").value; q("av-wa").href = `https://wa.me/${tel?"1"+tel:""}?text=${encodeURIComponent(t)}`; q("av-sms").href = `sms:${tel?"+1"+tel:""}&body=${encodeURIComponent(t)}`; }; upd(); q("av-m").oninput = upd;
    const marcar = () => { if (a.ganados > (j.avisados||0)){ j.avisados = a.ganados; S.db.doc("juegos/"+code).update({avisados:a.ganados}).catch(e => console.log(e)); setTimeout(render, 300); } };
    q("av-wa").addEventListener("click", marcar); q("av-sms").addEventListener("click", marcar);
    document.querySelectorAll("[data-envia]").forEach(x => x.addEventListener("click", () => { S.db.doc("leads/"+x.dataset.envia).update({enviado:Date.now()}).catch(e => console.log(e)); setTimeout(() => openAvance(code), 800); }));
    if (q("av-del")) q("av-del").onclick = async function(){ if (!this.dataset.sure){ this.dataset.sure = "1"; this.textContent = "Toca otra vez: se borra el link de "+firstName(j.ref)+" y sus "+ls.length+" referido(s)"; this.classList.add("danger"); return; }
      try { const ids = Object.keys(S.leads).filter(k => S.leads[k].code===code || k===code+"_ref"); for (const k of ids){ await S.db.doc("leads/"+k).delete().catch(() => {}); delete S.leads[k]; }
        await S.db.doc("juegos/"+code).delete(); delete S.juegos[code]; closeModal(); toast("Link borrado"); render(); } catch(e){ writeErr(e); } };
    q("av-add").onclick = async () => { const nuevos = []; const ya = new Set(refsDe(code).map(([,l]) => l.tel)); { const td = window.Propio ? Propio.telDueno(j, S.leads[code+"_ref"]) : ""; if (td) ya.add(td); }
      q("av-hoja").value.split(/\n+/).map(x => x.trim()).filter(Boolean).forEach(line => { const t = telOk((line.match(/[\d\s().+-]{10,}/)||[""])[0]) || telOk(line.replace(/[^\d]/g,"")); const nm = line.replace(/[\d().+-]/g,"").replace(/[,;:]+/g," ").replace(/\s+/g," ").trim();
        if (t && !ya.has(t) && !nuevos.some(x => x.tel===t)) nuevos.push({tel:t, name:nm.slice(0,60)}); });
      if (!nuevos.length){ toast("No encontré teléfonos nuevos de 10 dígitos"); return; } q("av-add").disabled = true;
      try { const bt = S.db.batch(); nuevos.forEach(x => bt.set(S.db.doc(`leads/${code}_h_${x.tel}`), {code, pid:j.pid, name:x.name, tel:x.tel, kind:"hoja", status:"nuevo", origenBase:"nuevo", socioId:j.socioId, up:j.up||"", tv:!!j.tv, by:j.by, ref:j.ref||"", at:Date.now(), addedBy:S.uid})); await bt.commit();
        nuevos.forEach(x => S.leads[`${code}_h_${x.tel}`] = {code, pid:j.pid, name:x.name, tel:x.tel, kind:"hoja", status:"nuevo", origenBase:"nuevo", socioId:j.socioId, ref:j.ref, at:Date.now()}); const rep = nuevos.filter(x => Object.values(S.leads).some(y => esProsp(y) && y.tel===x.tel && y.code!==code)).length;
        toast(`${nuevos.length} referido(s) agregados a ${firstName(j.ref)}${rep?` · ${rep} ya estaba(n) en otro programa`:""}`); openAvance(code); } catch(e){ q("av-add").disabled = false; writeErr(e); } };
    q("av-foto").onchange = async () => { const f = q("av-foto").files[0]; if (!f) return; try { const url = URL.createObjectURL(f); const img = await loadImg(url); URL.revokeObjectURL(url); const k = Math.min(1, 1300/Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const foto = c.toDataURL("image/jpeg", 0.6); await S.db.doc("leads/"+code+"_ref").update({foto}); S.leads[code+"_ref"] = {...R, foto}; toast("Foto de la hoja guardada"); openAvance(code); } catch(e){ writeErr(e); } };
  });
}

/* Mandar el link: al cliente por WhatsApp o texto, imagen con QR, copiar */
function openShare(code){
  const j = S.juegos[code]; if (!j) return; const p = conJuego(S.programs[j.pid] || {}, j); const link = jgLink(code); const cli = S.leads[code+"_ref"] || {};
  const msg = j.kind==="campana" || j.anuncio ? "" : fillMsg(p.msg || defMsg(p.tipo), {link});
  const tel = telOk(cli.tel);
  openModal(`<h3>${j.kind==="campana"?"Campaña":"Link de "+esc(j.ref)}</h3>
    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">${qrSvg(link, 132)}<div style="flex:1;min-width:180px" class="note">${j.anuncio ? `📣 Link del anuncio <b>${esc(j.ref)}</b>. Cópialo y pégalo en Meta donde dice <b>Sitio web</b>.` : `Este link es solo de <b>${esc(j.ref)}</b>: cada amiga que juegue cuenta para su meta`}${j.until?` · vence el ${fmt(j.until,{day:"numeric",month:"long"})}`:""}.<div style="word-break:break-all;margin-top:6px">${esc(link)}</div></div></div>
    ${msg?`<label class="f">Mensaje para que ${esc(firstName(j.ref))} se lo reenvíe a sus amigas<textarea class="i" id="sh-m" style="min-height:150px">${esc(msg)}</textarea></label>`:""}
    <div class="opts">
      ${msg?`<a class="btn" id="sh-wa" target="_blank" rel="noopener">WhatsApp${tel?" a "+esc(firstName(j.ref)):""}</a><a class="btn dark" id="sh-sms">Mensaje de texto</a>`:""}
      ${j.anuncio ? `<a class="btn ghost" href="${link}&prueba=1" target="_blank" rel="noopener">🧪 Probar como cliente nuevo</a>` : ""}<button class="btn ghost" id="sh-img">🖼️ Imagen con QR</button><button class="btn ${j.anuncio?"":"ghost"}" id="sh-copy">${msg?"Copiar mensaje":"📋 Copiar link"}</button></div>
    <div id="sh-out"></div><div class="row"><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    const q = id => document.getElementById(id); const txt = () => q("sh-m") ? q("sh-m").value : link;
    const upd = () => { if (q("sh-wa")) q("sh-wa").href = `https://wa.me/${tel?"1"+tel:""}?text=${encodeURIComponent(txt())}`; if (q("sh-sms")) q("sh-sms").href = `sms:${tel?"+1"+tel:""}&body=${encodeURIComponent(txt())}`; };
    upd(); if (q("sh-m")) q("sh-m").oninput = upd;
    q("sh-copy").onclick = async () => { try { await navigator.clipboard.writeText(txt()); toast("Copiado"); } catch { toast("No se pudo copiar"); } };
    q("sh-img").onclick = async () => { q("sh-img").disabled = true; try { const blob = await promoImg(j, p, link); const file = new File([blob], "ruleta.png", {type:"image/png"});
      if (navigator.canShare && navigator.canShare({files:[file]})) { try { await navigator.share({files:[file], text: txt()}); } catch {} }
      else { const u = URL.createObjectURL(blob); q("sh-out").innerHTML = `<p class="note">Mantén presionada la imagen para guardarla o compartirla.</p><img src="${u}" style="width:100%;border-radius:12px">`; } }
      catch(e){ console.log(e); toast("No se pudo crear la imagen"); } q("sh-img").disabled = false; };
  });
}

/* Imagen para compartir: estilo crema y dorado, nombre en grande (apellido en letra cursiva), ruleta con fotos y QR */
function fitText(x, txt, max, w, weight, fam){ let f = max; do { x.font = `${weight} ${f}px ${fam}`; f -= 2; } while (x.measureText(txt).width > w && f > 20); return f+2; }
function goldGrad(x, x0, y0, x1, y1){ const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, JGT.g[0]); g.addColorStop(.45, JGT.g[1]); g.addColorStop(.7, JGT.g[2]); g.addColorStop(1, JGT.g[3]); return g; }
function rr(x, X, Y, w, h, r){ x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else x.rect(X, Y, w, h); }
function drawGift(x, X, Y, w){ const k = w/120; x.save(); x.translate(X, Y); x.scale(k, k); x.shadowColor = "rgba(120,90,20,.3)"; x.shadowBlur = 24; x.shadowOffsetY = 10;
  x.fillStyle = "#fffdf7"; x.fillRect(14, 52, 92, 62); x.shadowColor = "transparent"; x.fillStyle = "#ffffff"; x.fillRect(8, 38, 104, 20); x.strokeStyle = "#ead9ad"; x.lineWidth = 1; x.strokeRect(14,52,92,62); x.strokeRect(8,38,104,20);
  const g = goldGrad(x, 0, 0, 120, 120); x.fillStyle = g; x.fillRect(52, 38, 16, 76);
  x.beginPath(); x.moveTo(60,38); x.bezierCurveTo(40,10,14,16,26,32); x.bezierCurveTo(32,40,50,40,60,38); x.moveTo(60,38); x.bezierCurveTo(80,10,106,16,94,32); x.bezierCurveTo(88,40,70,40,60,38); x.fill();
  x.strokeStyle = g; x.lineWidth = 7; x.lineCap = "round"; x.beginPath(); x.moveTo(60,38); x.lineTo(44,62); x.moveTo(60,38); x.lineTo(76,62); x.stroke(); x.fillStyle = "#c9971f"; x.beginPath(); x.arc(60,38,7,0,7); x.fill(); x.restore(); }
function drawHeart(x, X, Y, w){ const k = w/60; x.save(); x.translate(X, Y); x.scale(k, k); x.beginPath(); x.moveTo(30,46); x.bezierCurveTo(8,30,2,20,6,11); x.bezierCurveTo(10,2,24,2,30,14); x.bezierCurveTo(36,2,50,2,54,11); x.bezierCurveTo(58,20,52,30,30,46); x.strokeStyle = goldGrad(x,0,0,60,50); x.lineWidth = 3.2; x.stroke(); x.restore(); }
function drawCrown(x, cx, Y, w){ const k = w/40; x.save(); x.translate(cx - w/2, Y); x.scale(k, k); x.fillStyle = goldGrad(x,0,0,40,26); x.beginPath(); x.moveTo(3,22); x.lineTo(1,6); x.lineTo(11,13); x.lineTo(20,2); x.lineTo(29,13); x.lineTo(39,6); x.lineTo(37,22); x.closePath(); x.fill(); rr(x,3,22,34,3,1.5); x.fill(); x.restore(); }
async function promoImg(j, p, link){
  setTema(p.tema); const TX = txtDe(p);
  try { await Promise.all([document.fonts.load('80px "Great Vibes"'), document.fonts.load('700 80px "Source Serif 4"'), document.fonts.load('800 30px Manrope')]); } catch {}
  const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
  const SERIF = '"Source Serif 4", Georgia, serif', SANS = "Manrope, system-ui, sans-serif", SCRIPT = '"Great Vibes", cursive';
  const g = x.createRadialGradient(W/2, 0, 80, W/2, H*0.6, 1200); g.addColorStop(0, JGT.bg[0]); g.addColorStop(.6, JGT.bg[1]); g.addColorStop(1, JGT.bg[2]); x.fillStyle = g; x.fillRect(0,0,W,H);
  const fsrc = fondoSrc(p); let fimg = null; if (fsrc) { try { fimg = await loadImg(fsrc); } catch {} }
  if (fimg){ const sc = Math.max(W/fimg.width, H/fimg.height), dw = fimg.width*sc, dh = fimg.height*sc; x.drawImage(fimg, (W-dw)/2, H-dh, dw, dh);
    const vg = x.createLinearGradient(0,0,0,H*.55); vg.addColorStop(0, "rgba(250,245,238,.8)"); vg.addColorStop(1, "rgba(250,245,238,0)"); x.fillStyle = vg; x.fillRect(0,0,W,H*.55); }
  /* luces desenfocadas */
  if (!fimg) for (let i=0;i<26;i++){ const bx = Math.random()*W, by = Math.random()*H, br = 20+Math.random()*60; const rg = x.createRadialGradient(bx,by,0,bx,by,br); rg.addColorStop(0, `rgba(${JGT.glow},.55)`); rg.addColorStop(1, `rgba(${JGT.glow},0)`); x.fillStyle = rg; x.fillRect(bx-br,by-br,2*br,2*br); }
  /* listones dorados */
  if (!fimg){ x.save(); x.lineCap = "round"; x.globalAlpha = .9; x.lineWidth = 22; x.strokeStyle = goldGrad(x,0,0,W,H);
  x.beginPath(); x.moveTo(-60, 820); x.bezierCurveTo(120, 760, 60, 1000, 200, 1050); x.bezierCurveTo(300, 1090, 210, 1250, 330, 1380); x.stroke();
  x.beginPath(); x.moveTo(W+60, 640); x.bezierCurveTo(900, 720, 1060, 860, 940, 960); x.bezierCurveTo(840, 1040, 1000, 1150, 1120, 1120); x.stroke(); x.restore(); }
  /* encabezado */
  x.textAlign = "center"; drawCrown(x, W/2, 46, 54);
  x.strokeStyle = goldGrad(x, W/2-260, 0, W/2-60, 0); x.lineWidth = 2; x.beginPath(); x.moveTo(W/2-260, 72); x.lineTo(W/2-50, 72); x.moveTo(W/2+50, 72); x.lineTo(W/2+260, 72); x.stroke();
  x.fillStyle = JGT.ink; x.font = `800 30px ${SANS}`; x.fillText(TX.top.toUpperCase().split("").join(" ").replace(/   /g,"   "), W/2, 128);
  const words = String(j.alias||j.ref||"Tu amiga").trim().split(/\s+/); const n1 = words.length > 1 ? words.slice(0,-1).join(" ") : "", n2 = words[words.length-1];
  let f1 = 104, f2 = 136; const measure = () => { x.font = `600 ${f1}px ${SERIF}`; const w1 = n1 ? x.measureText(n1).width + 26 : 0; x.font = `${f2}px ${SCRIPT}`; return [w1, x.measureText(n2).width]; };
  let [w1, w2] = measure(); while (w1 + w2 > W - 200 && f1 > 50){ f1 -= 4; f2 -= 5; [w1, w2] = measure(); }
  const nx = W/2 - (w1 + w2)/2, ny = 262; x.textAlign = "left";
  if (n1){ x.fillStyle = JGT.ink; x.font = `600 ${f1}px ${SERIF}`; x.fillText(n1, nx, ny); }
  x.fillStyle = goldGrad(x, nx+w1, ny-f2, nx+w1+w2, ny); x.font = `${f2}px ${SCRIPT}`; x.fillText(n2, nx + w1, ny + 8); drawHeart(x, nx + w1 + w2 - 18, ny - f2*0.85, 70);
  x.textAlign = "center"; const pill = TX.pill; fitText(x, pill, 46, W-260, 700, SERIF); const pw = x.measureText(pill).width + 90;
  x.save(); x.shadowColor = "rgba(20,33,61,.3)"; x.shadowBlur = 18; x.shadowOffsetY = 6; rr(x, W/2-pw/2, 300, pw, 76, 38); const pg = x.createLinearGradient(0,300,0,376); pg.addColorStop(0, JGT.ink); pg.addColorStop(1, JGT.ink); x.fillStyle = pg; x.fill(); x.restore();
  x.fillStyle = "#fff"; x.fillText(pill, W/2, 354);
  /* ruleta */
  const prizes = p.prizes||[], n = prizes.length||1, cx = W/2, cy = fimg ? 665 : 760, R = fimg ? 240 : 300, a = 2*Math.PI/n; const SL = JG_SL(n);
  const imgs = await Promise.all(prizes.map(pr => pr.img ? loadImg(pr.img).catch(()=>null) : null));
  if ((p.tipo||"ruleta") === "ruleta"){
  x.save(); x.shadowColor = "rgba(120,90,20,.4)"; x.shadowBlur = 44; x.shadowOffsetY = 18; x.beginPath(); x.arc(cx, cy, R+32, 0, 7); x.fillStyle = goldGrad(x, cx-R, cy-R, cx+R, cy+R); x.fill(); x.restore();
  prizes.forEach((pr,i) => { const a0 = -Math.PI/2 + i*a; x.beginPath(); x.moveTo(cx,cy); x.arc(cx,cy,R,a0,a0+a); x.closePath(); x.fillStyle = SL[i%SL.length]; x.fill(); x.strokeStyle = JGT.g[1]; x.lineWidth = 5; x.stroke(); });
  prizes.forEach((pr,i) => { const mid = -Math.PI/2 + i*a + a/2, ir = R*0.56, ix = cx + ir*Math.cos(mid), iy = cy + ir*Math.sin(mid), s = Math.min(230, 2*Math.PI*ir/n*0.78);
    x.save(); x.shadowColor = "rgba(0,0,0,.18)"; x.shadowBlur = 14; x.beginPath(); x.arc(ix, iy, s/2+8, 0, 7); x.fillStyle = "#fff"; x.fill(); x.restore();
    x.beginPath(); x.arc(ix, iy, s/2+8, 0, 7); x.strokeStyle = JGT.g[1]; x.lineWidth = 4; x.stroke();
    if (imgs[i]){ x.save(); x.beginPath(); x.arc(ix, iy, s/2, 0, 7); x.clip(); x.drawImage(imgs[i], ix-s/2, iy-s/2, s, s); x.restore(); } else { x.font = `${s*0.5}px serif`; x.fillText("🎁", ix, iy+s*0.18); }
    const lbl = String(pr.n).slice(0,18); x.font = `800 ${n>6?22:28}px ${SANS}`; const tw = x.measureText(lbl).width + 32, ty = Math.sin(mid) < -0.2 ? iy - s/2 - 22 : iy + s/2 + 34;
    x.fillStyle = JGT.ink; rr(x, ix-tw/2, ty-30, tw, 46, 23); x.fill(); x.fillStyle = "#fff"; x.fillText(lbl, ix, ty+3); });
  for (let i=0;i<32;i++){ const t = i*2*Math.PI/32, bx = cx+(R+16)*Math.cos(t), by = cy+(R+16)*Math.sin(t); const rg = x.createRadialGradient(bx,by,0,bx,by,18); rg.addColorStop(0,"rgba(255,250,225,1)"); rg.addColorStop(.35,`rgba(${JGT.glow},.95)`); rg.addColorStop(1,`rgba(${JGT.glow},0)`); x.fillStyle = rg; x.fillRect(bx-18,by-18,36,36); }
  x.beginPath(); x.arc(cx, cy, 58, 0, 7); x.fillStyle = JGT.ink; x.fill(); x.lineWidth = 10; x.strokeStyle = goldGrad(x, cx-60, cy-60, cx+60, cy+60); x.stroke(); drawGift(x, cx-40, cy-44, 80);
  x.beginPath(); x.moveTo(cx-34, cy-R-56); x.lineTo(cx+34, cy-R-56); x.lineTo(cx, cy-R+14); x.closePath(); x.fillStyle = JGT.ink; x.fill(); x.strokeStyle = JGT.g[1]; x.lineWidth = 3; x.stroke();
  } else {
    /* Los demás juegos: círculo dorado con el dibujo del juego en el centro y los regalos alrededor */
    x.save(); x.shadowColor = "rgba(120,90,20,.4)"; x.shadowBlur = 44; x.shadowOffsetY = 18; x.beginPath(); x.arc(cx, cy, R+32, 0, 7); x.fillStyle = goldGrad(x, cx-R, cy-R, cx+R, cy+R); x.fill(); x.restore();
    const fg = x.createRadialGradient(cx, cy-R*0.3, 20, cx, cy, R); fg.addColorStop(0, "#ffffff"); fg.addColorStop(1, JGT.sl[1]); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fillStyle = fg; x.fill();
    x.textAlign = "center"; drawGift(x, cx - R*0.3, cy - R*0.66, R*0.6);
    const ttl = TI(p.tipo).n; x.font = `800 40px ${SANS}`; const tw0 = x.measureText(ttl).width + 50; x.fillStyle = JGT.ink; rr(x, cx-tw0/2, cy + R*0.18, tw0, 64, 32); x.fill(); x.fillStyle = "#fff"; x.fillText(ttl, cx, cy + R*0.18 + 45);
    const show = prizes.slice(0, 8), m = show.length, sz = m > 5 ? 104 : m > 4 ? 120 : 150;
    const ANG = m === 1 ? [35] : m > 4 ? [-140,-40,180,0,140,40,-112,-68] : [-145,-35,145,35]; show.forEach((pr, k) => { const ang = ANG[k] * Math.PI/180;
      const ix = cx + (R+20)*Math.cos(ang), iy = cy + (R+20)*Math.sin(ang);
      x.save(); x.shadowColor = "rgba(0,0,0,.2)"; x.shadowBlur = 14; x.beginPath(); x.arc(ix, iy, sz/2+8, 0, 7); x.fillStyle = "#fff"; x.fill(); x.restore();
      x.beginPath(); x.arc(ix, iy, sz/2+8, 0, 7); x.strokeStyle = JGT.g[1]; x.lineWidth = 5; x.stroke();
      if (imgs[k]){ x.save(); x.beginPath(); x.arc(ix, iy, sz/2, 0, 7); x.clip(); x.drawImage(imgs[k], ix-sz/2, iy-sz/2, sz, sz); x.restore(); } else { x.font = `${sz*0.5}px serif`; x.fillText("🎁", ix, iy+sz*0.18); }
      const lbl = String(pr.n).slice(0,18); x.font = `800 24px ${SANS}`; const lw = x.measureText(lbl).width + 28; const ly = iy + sz/2 + 30; x.fillStyle = JGT.ink; rr(x, ix-lw/2, ly-28, lw, 40, 20); x.fill(); x.fillStyle = "#fff"; x.fillText(lbl, ix, ly); });
  }
  if (!fimg) drawGift(x, 34, 970, 190);
  /* tarjeta con QR */
  const cardX = fimg ? 145 : 250, cardY = fimg ? 1120 : 1110, cardW = 790, cardH = 200;
  x.save(); x.shadowColor = "rgba(120,90,20,.25)"; x.shadowBlur = 30; x.shadowOffsetY = 10; rr(x, cardX, cardY, cardW, cardH, 100); x.fillStyle = "rgba(255,253,247,.96)"; x.fill(); x.restore(); rr(x, cardX, cardY, cardW, cardH, 100); x.strokeStyle = JGT.g[1]; x.lineWidth = 3; x.stroke();
  const q = qrcode(0, "M"); q.addData(link); q.make(); const nm = q.getModuleCount(), qs = 160, cell = qs/nm, qx = cardX + 60, qy = cardY + 20;
  rr(x, qx-10, qy-10, qs+20, qs+20, 16); x.fillStyle = "#fff"; x.fill(); x.strokeStyle = JGT.g[1]; x.lineWidth = 3; x.stroke(); x.fillStyle = JGT.ink;
  for (let r=0;r<nm;r++) for (let k=0;k<nm;k++) if (q.isDark(r,k)) x.fillRect(qx+k*cell, qy+r*cell, Math.ceil(cell), Math.ceil(cell));
  x.textAlign = "left"; const tx = qx+qs+40; x.fillStyle = JGT.ink; x.font = `700 50px ${SERIF}`; x.fillText(TI(p.tipo).corto, tx, cardY+68);
  x.font = `italic 700 30px ${SERIF}`; x.fillText("Escanea el código o toca el link", tx, cardY+110);
  x.fillStyle = "#5b5547"; x.font = `600 23px ${SANS}`; x.fillText("¡Totalmente gratis!", tx, cardY+148); x.fillText("Solo mayores de 18 años", tx, cardY+178);
  return await new Promise(res => c.toBlob(res, "image/png"));
}

function openLead(id){
  const l = S.leads[id]; if (!l) return; const t = telOk(l.tel) || l.tel;
  openModal(`${zonaNYLead(l) ? `<div class="banner" style="background:#dbe6ff;border-color:#1d4ed8;color:#13306e;margin-bottom:8px">🗽 Este prospecto es de <b>${esc(zonaNYLead(l))}, Nueva York</b>. Llama en horario de Nueva York.</div>` : ""}${marcaClienteLead(l) ? `<div class="banner warn">${marcaClienteLead(l)}</div>` : ""}<h3>${esc(l.name)}</h3><div style="display:flex;gap:4px;flex-wrap:wrap;margin:-4px 0 6px">${origenTag(l)}${socioTag(l.socioId)}${l.status!=="cita" ? `<span class="tag tg-mute">Todavía no es cita</span>` : ""}</div><div class="note" style="margin-top:-6px">${l.kind==="hoja" ? "📋 Contacto de la hoja (todavía no juega la ruleta)" : (esSorteoLead(l) ? `📣 Del anuncio · <b>${esc(ganoTxt(l))}</b>. Ofrécele la demostración; no le digas que ganó.` : `🎁 Ganó: <b>${esc(l.prize)}</b>${l.quiz?` · ${esc(l.quiz)}`:""}`)} · ${viene(l)} ${esc(l.ref||"—")} · ${esc(progName(l.pid))} · ${fmtWhen(l.at)}${l.socioId!==S.uid?` · para ${esc(memberName(l.socioId))}`:""}</div>
    <div class="row"><a class="btn" href="tel:+1${t}">📞 Llamar</a><a class="btn dark" target="_blank" rel="noopener" href="https://wa.me/1${t}?text=${encodeURIComponent(`¡Hola ${firstName(l.name)}! 🎉 Te escribo de Royal Prestige por el regalo que ganaste en ${TI(S.programs[l.pid]?.tipo).una}: ${l.prize}. ¿Cuándo te queda bien para coordinar la entrega?`)}">WhatsApp</a><a class="btn ghost" href="sms:+1${t}">Mensaje</a></div>
    ${l.kind==="hoja" && S.juegos[l.code] ? `<a class="btn small ghost" target="_blank" rel="noopener" href="https://wa.me/1${t}?text=${encodeURIComponent(msgReferido(l.code, l.name))}">🎡 Mandarle la ruleta de ${esc(firstName(l.ref))}</a>` : ""}
    <div class="note">${telFmt(t)}${zonaTel(t)?` · 📍 ${esc(zonaTel(t))} (por el código de área)`:""}</div>
    <div style="border:1px solid var(--line);border-radius:12px;padding:10px;margin:6px 0"><div class="eyebrow" style="margin-bottom:6px">¿Cómo te fue con la llamada?</div><div class="opts">${Object.entries(INT_R).map(([k,v]) => `<button class="opt" data-int="${k}">${v}</button>`).join("")}</div>
      ${(l.intentos||[]).length ? `<div class="note" style="margin-top:6px">${(l.intentos||[]).slice().reverse().map(x => `${INT_R[x.r]||x.r} · ${fmt(x.at,{weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})} · ${esc(memberName(x.by))}`).join("<br>")}</div>` : `<div class="note" style="margin-top:6px">Todavía nadie lo ha llamado.</div>`}</div>
    ${repetidoHtml(id)}<div id="ld-h"></div>
    <label class="f">Estado<select class="i" id="ld-st">${Object.entries(JG_ST).map(([k,v])=>`<option value="${k}" ${l.status===k?"selected":""}>${v}</option>`).join("")}</select></label>
    <label class="f">Volver a llamar<input class="i" type="date" id="ld-volver" value="${esc(String(l.volver||"").slice(0,10))}"></label>
    <p class="note" style="margin-top:-4px">Opcional. Si ya se llamó, pasa a Seguimiento (no se mezcla con los nuevos) hasta que sea cita o marques No le interesa. Ya es cliente sigue ahí, etiquetado, y se puede agendar.</p>
    <label class="f">Notas<textarea class="i" id="ld-n" placeholder="Qué te dijo, cuándo volver a llamar…">${esc(l.notes||"")}</textarea></label>
    ${l.kind!=="hoja" ? (() => { const L = (role()==="tele" ? sociosPara({...S.me, id:S.uid}) : socios()).filter(m => m.role!=="baja"); const ord = m => (m.id===l.socioId ? "0" : m.id===ownerUid() ? "1" : m.role==="admin" ? "2" : "3") + (m.name||""); return `<label class="f">¿Para quién es la cita?<select class="i" id="ld-para">${L.sort((a,b) => ord(a).localeCompare(ord(b))).map(m => `<option value="${m.id}" ${m.id===l.socioId?"selected":""}>${esc(m.name)}${m.role==="admin"?" · dirección":m.tipo?" · "+esc(m.tipo):""}${m.id===S.uid?" (tú)":""}</option>`).join("")}</select></label>`; })() : ""}
    <div class="row"><button class="btn" id="ld-cita">📅 Agendar cita</button><button class="btn ghost" id="ld-save">Guardar</button><button class="btn ghost" data-close>Cerrar</button></div>
    ${l.by===S.uid || l.socioId===S.uid || role()==="admin" ? `<button class="btn small ghost" id="ld-del" style="justify-self:start">🗑️ Borrar prospecto</button>` : ""}`, () => {
    const q = x => document.getElementById(x);
    getHistAny(l.socioId, t).then(h => { const e = q("ld-h"); if (e) e.innerHTML = histHtml(h); });
    const upd = async (o) => { try { await S.db.doc("leads/"+id).update({...o, statusAt:Date.now()}); return true; } catch(e){ writeErr(e); return false; } };
    if (q("ld-del")) q("ld-del").onclick = function(){ if (!this.dataset.sure){ this.dataset.sure = "1"; this.textContent = "Toca otra vez para borrarlo"; this.classList.add("danger"); return; }
      S.db.doc("leads/"+id).delete().then(() => { delete S.leads[id]; closeModal(); toast("Prospecto borrado"); render(); }, writeErr); };
    document.querySelectorAll("[data-int]").forEach(b => b.onclick = async () => { const r = b.dataset.int; const it = {at:Date.now(), by:S.uid, r};
      const o = {intentos: firebase.firestore.FieldValue.arrayUnion(it)}; if (r==="ok" && l.status==="nuevo") o.status = "llamado";
      if (await upd(o)){ (S.leads[id].intentos ||= []).push(it); if (o.status) S.leads[id].status = o.status; if (o.status==="llamado" && (S.f.lead==="llamar" || S.f.lead==="llamado")) S.f.lead = "nuevo"; toast(r==="ok" ? "Anotado: contestó. Pasó a Seguimiento hasta que agendes la cita." : "Anotado ✓"); openLead(id); } });
    q("ld-save").onclick = async () => { let st = q("ld-st").value; const volver = (q("ld-volver").value||"").slice(0,10); if (volver && st==="nuevo") st = "llamado"; const o = {status:st, notes:q("ld-n").value.trim().slice(0,1000), volver}; if (!(l.intentos||[]).length && st!=="nuevo") o.intentos = firebase.firestore.FieldValue.arrayUnion({at:Date.now(), by:S.uid, r:"ok"}); if (await upd(o)){ Object.assign(S.leads[id], {status:st, notes:o.notes, volver}); if (st==="llamado" && (S.f.lead==="llamar" || S.f.lead==="llamado")) S.f.lead = "nuevo"; closeModal(); toast(st==="no_interesa" ? "Listo: ya no sale en Nuevos ni en Seguimiento." : st==="cita" ? "Guardado" : st==="llamado" ? "Guardado. Pasó a Seguimiento hasta que sea cita." : "Guardado. Sigue en Nuevos."); render(); } };
    q("ld-cita").onclick = () => { const para = (q("ld-para") && q("ld-para").value) || l.socioId; const own = para===S.uid; if (!own){ if (!S.members[para]){ toast("Ese socio ya no está en el equipo"); return; } S.world = para; }
      /* Anuncio de Meta: no es referida de nadie ni le suma al 4 en 14 de nadie. Referida: queda con quien la refirió */
      const esMeta = grupoLead(l)==="meta"; const extra = (l.quiz?" · "+l.quiz:"") + (l.notes?" · "+l.notes:"");
      const obLead = (typeof origenBaseDeLead==="function" ? origenBaseDeLead(l) : "") || l.origenBase || ((S.leads||{})[(l.code||"")+"_ref"]||{}).origenBase || ((S.juegos||{})[l.code]||{}).origenBase || (l.kind==="jugador"||l.kind==="hoja"||esMeta ? "nuevo" : "");
      const pre = {name:l.name, phone:telFmt(t), avisarCita:true, ...(esMeta ? {src:"Anuncio Meta"} : {refBy:l.ref||"", code:l.code}),
        notes: esMeta ? `Anuncio Meta: ${ganoTxt(l)} · anuncio «${l.ref||""}»${extra}` : `${l.kind==="hoja" ? "Referido" : "Ganó "+l.prize+" en "+TI(S.programs[l.pid]?.tipo).una} · referida por ${l.ref||""}${extra}`,
        leadMeta: esMeta, ...(obLead==="nuevo"||obLead==="vieja"?{origenBase:obLead}:{}), onSaved: aid => S.db.doc("leads/"+id).update({status:"cita", apptId:aid, statusAt:Date.now()}).catch(()=>{})};
      closeModal(); openCitaForm(own ? "" : (esMeta ? "Anuncio Meta" : "Ruleta"), own, pre); };
  });
}

/* Campaña: la telemarketer o el socio le manda el link a una lista de personas, uno por uno, por WhatsApp o texto */
function openCampana(code){
  if (!code && !misProgramas().length){ toast("Primero crea un programa"); openPrograma(); return; }
  if (!code){
    openModal(`<h3>📣 Campaña por mensaje</h3><p class="note" style="margin:0">Crea un link de ${esc(role()==="tele"?"un socio":"tu ruleta")} y mándaselo a una lista de personas, una por una, con su nombre.</p>
      ${progSel("cp-p")}${juegoSel("cp-j")}<label class="f">De parte de<select class="i" id="cp-s">${socioOpts(S.world && role()==="tele" ? S.world : S.uid)}</select></label>
      <div class="f"><span>¿Son prospectos nuevos o una base de datos vieja?</span>
        <div class="chips" id="cp-ob">${[["nuevo","Prospectos nuevos"],["vieja","Base de datos vieja"]].map(([k,l]) => `<button type="button" class="chip" data-cpob="${k}">${l}</button>`).join("")}</div>
        <span class="note">Si es una lista vieja que se vuelve a repasar, no cuenta como referencias nuevas en el embudo.</span></div>
      <label class="f">Contactos: uno por línea, nombre y teléfono<textarea class="i" id="cp-l" style="min-height:140px" placeholder="María López, 619 555 1234&#10;Rosa Pérez, (858) 555-9876"></textarea></label>
      <button class="btn small ghost" id="cp-from" type="button">Agregar prospectos nuevos de la ruleta</button>
      <label class="f">Mensaje ({nombre}, {yo}, {socio} y {link} se llenan solos)<textarea class="i" id="cp-m" style="min-height:130px">${esc(defCamp(S.programs[misProgramas()[0]?.[0]]?.tipo))}</textarea></label>
      <div class="row"><button class="btn" id="cp-ok">Crear campaña</button><button class="btn ghost" data-close>Cancelar</button></div>`, () => {
      const q = id => document.getElementById(id);
      let cpOb = "";
      document.querySelectorAll("[data-cpob]").forEach(b => b.onclick = ev => { ev.preventDefault(); cpOb = b.dataset.cpob; document.querySelectorAll("[data-cpob]").forEach(x => x.classList.toggle("on", x===b)); });
      q("cp-from").onclick = () => { const sid = q("cp-s").value; const l = Object.values(S.leads).filter(x => x.kind==="jugador" && x.status==="nuevo" && x.socioId===sid); if (!l.length){ toast("No hay prospectos nuevos de ese socio"); return; } q("cp-l").value = (q("cp-l").value.trim() ? q("cp-l").value.trim()+"\n" : "") + l.map(x => `${x.name}, ${telFmt(x.tel)}`).join("\n"); if (!cpOb){ cpOb = "nuevo"; document.querySelectorAll("[data-cpob]").forEach(x => x.classList.toggle("on", x.dataset.cpob==="nuevo")); } };
      q("cp-ok").onclick = async () => { const pid = q("cp-p").value, sid = q("cp-s").value; const lista = [];
        if (cpOb!=="nuevo" && cpOb!=="vieja"){ toast("Escoge si son prospectos nuevos o una base de datos vieja"); return; }
        q("cp-l").value.split(/\n+/).map(s=>s.trim()).filter(Boolean).forEach(line => { const t = telOk(line.replace(/[^\d+]/g," ").trim().split(/\s+/).join("")) || telOk((line.match(/[\d\s().+-]{10,}/)||[""])[0]); const nm = line.replace(/[\d().+-]/g,"").replace(/[,;]+/g," ").trim(); if (t && !lista.some(x=>x.t===t)) lista.push({n:nm.slice(0,60), t, s:0}); });
        if (!lista.length){ toast("No encontré teléfonos de 10 dígitos en la lista"); return; }
        q("cp-ok").disabled = true; const code = newCode() + newCode().slice(0,2); const base = juegoBase(sid, pid); const sname = memberName(sid);
        try { const bt = S.db.batch(); const tj = q("cp-j").value; bt.set(S.db.doc("juegos/"+code), {...base, ref:sname.slice(0,60), kind:"campana", tipo:tj, origenBase:cpOb});
          bt.set(S.db.doc("leads/"+code+"_ref"), {code, pid, name:"Campaña "+fmt(Date.now(),{day:"numeric",month:"short"}), tel:"", kind:"ref", status:"ref", socioId:sid, up:base.up, tv:base.tv, by:S.uid, ref:sname.slice(0,60), at:Date.now(), lista, msg:q("cp-m").value.slice(0,1500), origenBase:cpOb}); await bt.commit();
          S.juegos[code] = {...base, ref:sname, kind:"campana", tipo:tj, origenBase:cpOb}; S.leads[code+"_ref"] = {kind:"ref", lista, msg:q("cp-m").value, origenBase:cpOb}; closeModal(); openCampana(code); } catch(e){ q("cp-ok").disabled = false; writeErr(e); } };
    }); return; }
  const j = S.juegos[code], L = S.leads[code+"_ref"] || {}; const lista = L.lista || []; const link = jgLink(code);
  const yo = firstName(S.me?.name), socio = memberName(j.socioId);
  const msgFor = c => fillMsg(L.msg || defCamp(j.tipo || S.programs[j.pid]?.tipo), {nombre:firstName(c.n), yo, socio, link});
  openModal(`<h3>📣 Campaña · ${lista.filter(c=>c.s).length} de ${lista.length} enviados</h3><p class="note" style="margin:0">Toca WhatsApp o Texto en cada persona. Cada mensaje sale con su nombre.</p>
    <div class="list">${lista.map((c,i)=>`<div class="item" style="cursor:default;${c.s?"opacity:.55":""}"><div><div class="t">${c.s?"✅ ":""}${esc(c.n||"Sin nombre")}</div><div class="m">${telFmt(c.t)}</div></div><div class="row" style="flex-wrap:nowrap"><a class="btn small" target="_blank" rel="noopener" data-cs="${i}" href="https://wa.me/1${c.t}?text=${encodeURIComponent(msgFor(c))}">WhatsApp</a><a class="btn small dark" data-cs="${i}" href="sms:+1${c.t}&body=${encodeURIComponent(msgFor(c))}">Texto</a></div></div>`).join("")}</div>
    <div class="row"><button class="btn ghost" id="cp-img">🖼️ Imagen con QR</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.querySelectorAll("[data-cs]").forEach(a => a.addEventListener("click", () => { const i = +a.dataset.cs; if (lista[i].s) return; lista[i].s = Date.now();
      S.db.doc("leads/"+code+"_ref").update({lista}).catch(e => console.log(e)); setTimeout(() => openCampana(code), 800); }));
    document.getElementById("cp-img").onclick = () => openShare(code);
  });
}

window.addEventListener("popstate", () => { if (document.getElementById("jg") && window.__demo){ try { musicStop(); } catch {} location.reload(); } });

/* Prospecto de un anuncio con sorteo: no ganó todavía, solo participó */
const esSorteoLead = l => !!(S.juegos?.[l.code]?.sorteo || String(l.prize||"").startsWith("Sorteo:"));
const ganoTxt = l => esSorteoLead(l) ? "participó en el sorteo de " + String(l.prize||"").replace(/^Sorteo:\s*/,"") + " (todavía NO ha ganado)" : "ganó " + l.prize;

/* Los links ya no vencen: los que se crearon con el vencimiento automático de 7 días pasan a durar siempre (no toca sorteos ni programas con días fijos) */
const lsHechos = new Set();
function linksSiempre(m){ Object.entries(m||{}).forEach(([c,j]) => { if (!j.until || j.sorteo || lsHechos.has(c)) return; const p = S.programs?.[j.pid]; if (p && p.diasFijo) return;
  if (j.by!==S.uid && j.socioId!==S.uid) return; lsHechos.add(c); S.db.doc("juegos/"+c).update({until:0}).catch(e => console.log("until", c, e)); }); }

/* Lista de personas que ya participaron (en cualquier juego) o ya tuvieron cita, en el formato que pide Meta para
   "Público personalizado → Lista de clientes". Se sube en Meta y se EXCLUYE del conjunto de anuncios para que no les vuelva a salir. */
function metaExcluir(){ const tel = t => { let d = String(t||"").replace(/\D/g,""); if (d.length===10) d = "1"+d; return d.length>=11 && d.length<=15 ? d : ""; };
  const seen = new Set(), rows = [["phone","fn","ln","country"]];
  const add = (t, nombre) => { const ph = tel(t); if (!ph || seen.has(ph)) return; seen.add(ph); const w = String(nombre||"").trim().split(/\s+/);
    rows.push([ph, (w[0]||"").toLowerCase(), (w.length>1 ? w[w.length-1] : "").toLowerCase(), "US"]); };
  Object.values(S.leads||{}).forEach(l => add(l.tel, l.name));
  Object.values(S.appts||{}).forEach(a => add(a.phone, a.name));
  if (rows.length < 2) { toast("No encontré teléfonos para la lista"); return; }
  const cell = v => /[",\n]/.test(v) ? `"${String(v).replace(/"/g,'""')}"` : v;
  const url = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(",")).join("\n")], {type:"text/csv"}));
  const el = document.createElement("a"); el.href = url; el.download = `excluir-meta-${today()}.csv`; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(`✅ ${rows.length-1} teléfonos en la lista`); }

function viewCredito(){
  const f = S.f.cf || (S.isOwner || esBot() || leadsPropios() ? "todos" : "califica");
  const all = Object.entries(S.hcredito || {});
  const importa = S.isOwner || esBot() || leadsPropios();
  const ll = S.f.cll || "";
  const aviso = x => (window.Credito && Credito.llamar ? Credito.llamar(x.creditoDisponible == null || x.creditoDisponible === "" ? null : +x.creditoDisponible) : { listo: false, texto: "", tag: "" });
  const debeDe = x => x.debe != null && x.debe !== "" ? x.debe : (x.saldo != null ? x.saldo : null);
  const rows = all.filter(([,x]) => {
    if (!importa && x.califica !== true) return false;
    if (ll==="listo" && !aviso(x).listo) return false;
    if (ll==="esperar" && aviso(x).listo) return false;
    if (f==="todos") return true;
    if (f==="no") return x.califica === false;
    if (f==="nuevos") return (x.status||"nuevo")==="nuevo";
    return x.califica===true && (x.status||"nuevo")!=="no_interesa";
  });
  rows.sort((a,b) => String(a[1].nombre).localeCompare(String(b[1].nombre), "es"));
  const telFmtP = t => t && String(t).length===10 ? `(${t.slice(0,3)}) ${t.slice(3,6)}-${t.slice(6)}` : (t||"sin teléfono");
  const item = ([id,x]) => { const ult = (x.intentos||[]).slice(-1)[0]; const ap = x.apptId && S.appts?.[x.apptId]; const av = aviso(x);
    const fondo = av.listo ? "background:#dcfce7;border-left:6px solid #15803d" : "background:#fff7ed;border-left:6px solid #c2410c";
    return `<button class="item" data-hc="${esc(id)}" style="display:block;${fondo}"><div class="t">${esc(x.nombre)} ${marcaEstado(x.direccion, x.tel, "", "")} <span class="tag ${av.listo?"tg-good":"tg-warn"}">${esc(av.texto)}</span> ${av.listo?"":`<span class="tag tg-bad">no llamar todavía</span>`} <span class="tag ${x.califica?"tg-good":"tg-warn"}">${x.califica?"Califica":"No califica"}</span> ${etiquetaCita(x.cuenta, x.tel, "")}</div><div class="m">Número de cuenta ${esc(x.cuenta)} · Debe ${debeDe(x)==null?"—":money(debeDe(x))} · Crédito disponible ${x.creditoDisponible==null||x.creditoDisponible===""?"sin dato":money(x.creditoDisponible)} · Cuota ${x.cuota==null||x.cuota===""?"—":money(x.cuota)}</div><div class="m">Nivel ${x.nivel} · ${x.pagos} pagos · ${esc(telFmtP(x.tel))}${x.emprendedor?" · "+esc(x.emprendedor):""}</div><div class="m">${(x.intentos||[]).length?`${(x.intentos||[]).length} intento(s) · último ${esc(INT_R[ult.r]||ult.r)} · ${fmt(ult.at,{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})} · ${esc(memberName(ult.by))}`:"Nadie lo ha llamado"}${ap?" · cita: "+esc(APPT_ST[ap.status]||ap.status)+(ap.sale?" · vendió":""):""}${x.motivo&&!x.califica?" · "+esc(x.motivo):""}</div></button>`; };
  const chips = [["califica","Califican"],["nuevos","Sin llamar"]].concat(importa?[["no","No califican"],["todos","Todos"]]:[]);
  return `<div class="card"><div class="row" style="justify-content:space-between"><button class="btn ghost small" id="la-back">← Áreas</button>${importa?`<button class="btn small" id="hc-imp">Importar CSV o JSON</button>`:""}</div>
    <h2>Niveles de crédito <span class="note">${rows.length}</span></h2>
    <p class="note">Al día y con los pagos que pide Hy Cite: 7 si está en nivel 9, 6 si está en nivel 4 a 8. Con $1,000 o más de crédito disponible se puede llamar. Con menos, se espera.</p>
    <div class="chips"><button class="chip ${ll===""?"on":""}" data-cll="">Todos</button><button class="chip ${ll==="listo"?"on":""}" data-cll="listo">Listos para llamar</button><button class="chip ${ll==="esperar"?"on":""}" data-cll="esperar">Esperar</button></div>
    <div class="chips">${chips.map(([k,l]) => `<button class="chip ${f===k?"on":""}" data-cf="${k}">${l}</button>`).join("")}</div></div>
    <div class="card">${rows.length?`<div class="list">${rows.map(item).join("")}</div>`:`<div class="empty">${importa?"Importa la lista con nombre, cuenta, teléfono, correo, dirección, nivel, pagos, último pago, saldo y emprendedor.":"No hay clientes en este filtro."}</div>`}</div>`;
}
function bindCredito(){
  document.querySelectorAll("[data-cf]").forEach(b => b.onclick = () => { S.f.cf = b.dataset.cf; render(); });
  document.querySelectorAll("[data-cll]").forEach(b => b.onclick = () => { S.f.cll = b.dataset.cll; render(); });
  document.querySelectorAll("[data-hc]").forEach(b => b.onclick = () => openCredito(b.dataset.hc));
  const imp = document.getElementById("hc-imp"); if (imp) imp.onclick = () => openModal(`<h3>Importar nivel de crédito</h3><p class="note">Columnas: nombre, cuenta, telefono, correo, direccion, nivel, pagos, ultimo_pago, saldo, emprendedor. También, si vienen: debe (cuánto debe), credito_disponible y cuota. Opcional: aldia (si/no). La misma cuenta se actualiza, no se duplica.</p><textarea class="i" id="hc-txt" style="min-height:160px" placeholder="nombre,cuenta,telefono,correo,direccion,nivel,pagos,ultimo_pago,saldo,emprendedor,debe,credito_disponible,cuota"></textarea><div class="row"><button class="btn" id="hc-ok">Importar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    document.getElementById("hc-ok").onclick = async () => {
      const C = window.Credito; if (!C) return;
      let got; try { got = C.filas(document.getElementById("hc-txt").value); } catch(e) { return toast("No pude leer la tabla."); }
      if (!got.rows.length) return toast(got.warnings[0] || "No hay filas.");
      let n = 0;
      for (let i = 0; i < got.rows.length; i += 400) {
        const b = S.db.batch();
        got.rows.slice(i, i+400).forEach(row => {
          const base = {cuenta:row.cuenta, nombre:row.nombre, tel:row.tel||"", correo:row.correo||"", direccion:row.direccion||"", nivel:row.nivel, pagos:row.pagos, ultimoPago:row.ultimoPago||"", saldo:row.saldo||0, emprendedor:row.emprendedor||"", califica:!!row.califica, motivo:row.motivo||"", by:S.uid, updatedAt:Date.now()};
          if (row.debe != null) base.debe = row.debe;
          if (row.creditoDisponible != null) base.creditoDisponible = row.creditoDisponible;
          if (row.cuota != null) base.cuota = row.cuota;
          const prev = (S.hcredito||{})[row.cuenta];
          if (prev) b.set(credDoc(row.cuenta), base, {merge:true});
          else b.set(credDoc(row.cuenta), Object.assign({status:"nuevo", notes:"", socioId:"", apptId:"", statusAt:0, intentos:[]}, base));
          n++;
        });
        await b.commit();
      }
      closeModal(); toast("Listas " + n + " cuentas. " + got.rows.filter(r => r.califica).length + " califican.");
    };
  });
}
function openCredito(id){
  const x = (S.hcredito||{})[id]; if (!x) return;
  const tel = x.tel || "";
  const ap = x.apptId && S.appts?.[x.apptId];
  const gente = (role()==="tele" ? sociosPara({...S.me, id:S.uid}) : socios()).filter(m => m.role!=="baja");
  const av = window.Credito && Credito.llamar ? Credito.llamar(x.creditoDisponible == null || x.creditoDisponible === "" ? null : +x.creditoDisponible) : { listo:false, texto:"" };
  openModal(`<h3>${esc(x.nombre)} ${marcaEstado(x.direccion, x.tel)}</h3><p class="note" style="margin:0">Número de cuenta ${esc(x.cuenta)} · nivel ${x.nivel} · ${x.pagos} pagos${x.ultimoPago?" · último pago "+esc(x.ultimoPago):""}</p>
    <div class="banner ${av.listo?"good":""}">${esc(av.texto)}${av.listo?"":" · no llamar todavía"}</div>
    <div class="grid2"><label class="f">Cuánto debe<input class="i" id="hc-debe" type="number" min="0" step="0.01" value="${x.debe!=null&&x.debe!==""?x.debe:(x.saldo!=null?x.saldo:"")}"></label>
      <label class="f">Crédito disponible<input class="i" id="hc-cred" type="number" min="0" step="0.01" value="${x.creditoDisponible!=null&&x.creditoDisponible!==""?x.creditoDisponible:""}"></label>
      <label class="f">Cuota<input class="i" id="hc-cuota" type="number" min="0" step="0.01" value="${x.cuota!=null&&x.cuota!==""?x.cuota:""}"></label></div>
    <p class="note" style="margin:0">${x.califica?"Califica para bajar a nivel 3.":esc(x.motivo||"No califica.")}${x.emprendedor?" Emprendedor: "+esc(x.emprendedor)+".":""}</p>
    ${x.direccion?`<p class="note" style="margin:0">${esc(x.direccion)}</p>`:""}
    ${x.correo?`<p class="note" style="margin:0">${esc(x.correo)}</p>`:""}
    <div class="row">${tel?`<a class="btn" href="tel:+1${esc(tel)}">📞 Llamar</a><a class="btn dark" target="_blank" rel="noopener" href="https://wa.me/1${esc(tel)}">WhatsApp</a><a class="btn ghost" href="sms:+1${esc(tel)}">Mensaje</a>`:`<span class="note">Sin teléfono</span>`}</div>
    <div style="border:1px solid var(--line);border-radius:12px;padding:10px"><div class="eyebrow" style="margin-bottom:6px">¿Cómo te fue con la llamada?</div><div class="opts">${Object.entries(INT_R).map(([k,v]) => `<button class="opt" data-hcint="${k}">${v}</button>`).join("")}</div>
      ${(x.intentos||[]).length?`<div class="note" style="margin-top:6px">${x.intentos.slice().reverse().map(it => `${esc(INT_R[it.r]||it.r)} · ${fmt(it.at,{weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})} · ${esc(memberName(it.by))}`).join("<br>")}</div>`:`<div class="note" style="margin-top:6px">Todavía nadie lo ha llamado.</div>`}</div>
    ${ap?`<div class="banner ${ap.sale?"good":""}">Cita: ${esc(APPT_ST[ap.status]||ap.status)}${ap.sale?" · vendió "+money(ap.amount):""} · ${fmt(ap.when,{weekday:"short",day:"numeric",month:"short"})}</div>`:""}
    <label class="f">Estado<select class="i" id="hc-st">${Object.entries(JG_ST).map(([k,v]) => `<option value="${k}" ${(x.status||"nuevo")===k?"selected":""}>${v}</option>`).join("")}</select></label>
    <label class="f">Notas<textarea class="i" id="hc-n">${esc(x.notes||"")}</textarea></label>
    <label class="f">¿Para quién es la cita?<select class="i" id="hc-para"><option value="">Escoge</option>${gente.map(m => `<option value="${m.id}" ${x.socioId===m.id?"selected":""}>${esc(m.name)}</option>`).join("")}</select></label>
    <div class="row"><button class="btn" id="hc-cita">📅 Agendar cita</button><button class="btn ghost" id="hc-save">Guardar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    const guardar = async (extra) => {
      extra = extra || {};
      const num = idn => { const el = document.getElementById(idn); if (!el || el.value==="") return null; const n = Math.round((+el.value||0)*100)/100; return n < 0 ? 0 : n; };
      const o = {status: extra.status || document.getElementById("hc-st").value, notes:document.getElementById("hc-n").value.trim().slice(0,1000), socioId:document.getElementById("hc-para").value||"", statusAt:Date.now(), debe:num("hc-debe"), creditoDisponible:num("hc-cred"), cuota:num("hc-cuota")};
      if (extra.intentos) o.intentos = extra.intentos;
      const payload = Object.assign({}, o);
      ["debe","creditoDisponible","cuota"].forEach(k => { if (payload[k]==null) payload[k] = firebase.firestore.FieldValue.delete(); });
      try { await credDoc(id).update(payload); Object.assign(S.hcredito[id], o); if (extra.r) (S.hcredito[id].intentos = S.hcredito[id].intentos||[]).push({at:o.statusAt, by:S.uid, r:extra.r}); toast("Guardado"); openCredito(id); }
      catch(e){ console.log(e); toast("No se pudo guardar."); }
    };
    document.querySelectorAll("[data-hcint]").forEach(b => b.onclick = () => guardar({r:b.dataset.hcint, intentos: firebase.firestore.FieldValue.arrayUnion({at:Date.now(), by:S.uid, r:b.dataset.hcint}), status: b.dataset.hcint==="ok" ? "llamado" : document.getElementById("hc-st").value}));
    document.getElementById("hc-save").onclick = () => guardar();
    document.getElementById("hc-cita").onclick = () => { const para = document.getElementById("hc-para").value; if (!para) return toast("Elige para quién es la cita."); const own = para===S.uid; if (!own) { if (!S.members[para]) return toast("Esa persona ya no está en el equipo."); S.world = para; }
      const pre = {name:x.nombre, phone: tel.length===10 ? `(${tel.slice(0,3)}) ${tel.slice(3,6)}-${tel.slice(6)}` : tel, cuenta:String(x.cuenta||"").replace(/\D/g,""), desdeLista:true, notes:"Nivel de crédito Hy Cite. Cuenta "+x.cuenta+". Nivel "+x.nivel+", "+x.pagos+" pagos.", onSaved: aid => credDoc(id).update({status:"cita", apptId:aid, socioId:para, statusAt:Date.now()}).catch(()=>{})};
      closeModal(); openCitaForm(own ? "" : "Leads", own, pre); };
  });
}

const PL_ST = {nuevo:"Sin llamar", llamo:"Se llamó", nc:"No contestó", no:"No quiso cita", cita:"Cita agendada", msj:"Le dejé mensaje", otro:"Otro"};
function portalVisible(x){
  const PL = window.PortalListas;
  if (PL && PL.estaQuitado) return !PL.estaQuitado(x);
  return !(x && x.quitado===true);
}
function puedeQuitarLista(){ return !!(S.isOwner || (typeof esBot==="function" && esBot())); }
function portalFilas(lista){
  const all = Object.entries(S.portal || {}).filter(([,x]) => x.mes===S.pMes && x.lista===lista && portalVisible(x));
  const f = S.pFilt || "todos";
  const rows = all.filter(([,x]) => f==="todos" ? true : f==="llamar" ? (x.status==="nuevo" || !x.status || (x.sigue && x.sigue <= today())) : f==="seguimiento" ? !!x.sigue : (x.intentos||[]).length);
  rows.sort((a,b) => String(a[1].vence||a[1].nombre).localeCompare(String(b[1].vence||b[1].nombre), "es"));
  return rows;
}
function fichaDeLista(x){
  const PL = window.PortalListas;
  if (!PL || !PL.cruzar) return { tel: x.tel||"", tel2: x.tel2||"", direccion: x.direccion||"", ciudad: "", estado: "", codigo: "", cuenta: String(x.cuenta||"").replace(/\D/g,""), debe: x.saldo==null?null:+x.saldo||0, cuota: null, disponible: null };
  return PL.cruzar(x, PL.indiceCredito(Object.values(S.hcredito || {})));
}
function colorEstado(codigo){
  const PL = window.PortalListas;
  const nombre = codigo && PL && PL.nombreEstado ? PL.nombreEstado(codigo) : "";
  if (codigo==="CA") return { borde:"#1d4ed8", fondo:"#eff6ff", etiqueta: nombre || "California" };
  if (codigo==="NY") return { borde:"#c2410c", fondo:"#fff7ed", etiqueta: nombre || "Nueva York" };
  if (codigo) return { borde:"#15803d", fondo:"#dcfce7", etiqueta: nombre || codigo };
  return { borde:"#9ca3af", fondo:"#f3f4f6", etiqueta:"Sin estado" };
}
function marcaEstado(direccion, tel, tel2, codigo){
  const PL = window.PortalListas;
  const r = PL && PL.estadoCliente ? PL.estadoCliente({direccion:direccion||"", tel:tel||"", tel2:tel2||"", codigo:codigo||""}) : {codigo:codigo||"", nombre:""};
  const col = colorEstado(r.codigo);
  return `<span class="tag" style="background:#fff;color:${col.borde};border:1px solid ${col.borde}">${esc(col.etiqueta)}</span>`;
}
function leyendaEstados(){
  return `<div class="row" style="gap:6px;flex-wrap:wrap;margin:6px 0"><span class="tag" style="background:#eff6ff;color:#1d4ed8;border:1px solid #1d4ed8">California</span><span class="tag" style="background:#fff7ed;color:#c2410c;border:1px solid #c2410c">Nueva York</span><span class="tag" style="background:#dcfce7;color:#15803d;border:1px solid #15803d">Otro estado</span><span class="tag" style="background:#f3f4f6;color:#4b5563;border:1px solid #9ca3af">Sin estado</span></div>`;
}
function mapaLink(direccion){
  const PL = window.PortalListas;
  const url = PL && PL.mapaUrl ? PL.mapaUrl(direccion) : "";
  if (!url) return "Sin dirección";
  return `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(direccion)}</a>`;
}
function telLlama(tel){
  const d = String(tel||"").replace(/\D/g,"");
  const n = d.length===11 && d[0]==="1" ? d.slice(1) : d;
  if (n.length!==10) return tel ? esc(tel) : "sin teléfono";
  return `<a href="tel:+1${n}" style="font-weight:800;color:var(--accent)">(${n.slice(0,3)}) ${n.slice(3,6)}-${n.slice(6)}</a>`;
}
function dineroLista(n){ return n==null || n==="" ? "—" : (typeof money==="function" ? money(n) : ("$"+n)); }
function avisoCabe(n){
  if (window.Credito && Credito.llamar) return Credito.llamar(n==null || n==="" ? null : +n);
  if (n==null || n==="" || !Number.isFinite(+n)) return { texto:"Esperar – falta el crédito disponible", listo:false };
  if (+n < 1000) return { texto:"Esperar – crédito menor a $1,000", listo:false };
  return { texto:"Listo para llamar", listo:true };
}
function notaCitaVisible(a){
  const log = Array.isArray(a.notasLog) ? a.notasLog : [];
  const ultima = log.length ? String(log[log.length-1].t||"").trim() : "";
  return (ultima || String(a.resNote||"").trim()).slice(0,300);
}
function citaDeCliente(cuenta, tel, tel2, nombre){
  const PL = window.PortalListas;
  if (!PL || !PL.citaPrevia) return null;
  const citas = Object.entries(S.appts||{}).filter(([,a]) => a && a._priv).map(([id,a]) => ({id, cuenta:a.cuenta||"", tel:a.phone||"", notes:a.notes||"", nombre:a.client||"", when:a.when||0, teleId:a.agendo||a.teleId||"", status:a.status||"", sale:!!a.sale, saleStatus:a.saleStatus||"", nota:notaCitaVisible(a)}));
  return PL.citaPrevia(citas, {cuenta, tel, tel2, nombre});
}
function etiquetaCita(cuenta, tel, tel2, nombre){
  const c = citaDeCliente(cuenta, tel, tel2, nombre);
  if (!c || !c.when) return "";
  return `<span class="tag" style="background:#fef3c7;color:#92400e;border:1px solid #d97706">Cita: ${esc(fmt(c.when,{day:"numeric",month:"short"}))}</span>`;
}
function portalItem(id, x, prefijo){
  const PL = window.PortalListas;
  const f = fichaDeLista(x);
  const est = PL && PL.estadoCliente ? PL.estadoCliente({codigo:f.codigo, direccion:f.direccion, tel:f.tel, tel2:f.tel2}) : {codigo:f.codigo||""};
  const col = colorEstado(est.codigo);
  const av = avisoCabe(f.disponible);
  const ult = (x.intentos||[]).slice(-1)[0];
  const sig = x.sigue ? (x.sigue < today() ? "Seguimiento atrasado " : "Seguimiento ") + x.sigue : "";
  const lugar = [f.ciudad, f.codigo || f.estado].filter(Boolean).join(", ") || "Sin ciudad ni estado";
  const telPrincipal = f.tel || f.tel2;
  return `<div class="item" data-pl="${esc(id)}" style="display:block;cursor:pointer;border-left:6px solid ${col.borde};background:${col.fondo}"><div class="t">${prefijo||""}${esc(x.nombre||"Cliente")} <span class="tag" style="background:#fff;color:${col.borde};border:1px solid ${col.borde}">${esc(col.etiqueta)}</span> <span class="tag ${(x.status&&x.status!=="nuevo")?"tg-good":"tg-warn"}">${esc(PL_ST[x.status]||"Sin llamar")}</span> <span class="tag ${av.listo?"tg-good":"tg-warn"}">${esc(av.texto)}</span> ${etiquetaCita(f.cuenta, f.tel, f.tel2)}</div><div class="m">${telLlama(telPrincipal)}${f.tel2 && f.tel2!==telPrincipal?" · otro "+telLlama(f.tel2):""}</div><div class="m">${mapaLink(f.direccion)}</div><div class="m">${esc(lugar)}</div><div class="m">Cuenta ${esc(f.cuenta||"—")} · Debe ${dineroLista(f.debe)} · Cuota ${dineroLista(f.cuota)} · Crédito disponible ${f.disponible==null?"sin dato":dineroLista(f.disponible)}</div><div class="m">${[x.producto||"", x.cumple&&PL?PL.cumpleTxt(x.cumple):"", x.vence?("toca "+x.vence):"", x.promo||""].filter(Boolean).map(esc).join(" · ")}</div><div class="m">${ult ? `${esc(PL_ST[ult.r]||ult.r)} · ${fmt(ult.at,{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})} · ${esc(memberName(ult.by))}` : "Nadie lo ha llamado"}${sig?" · "+esc(sig):""}</div>${puedeQuitarLista()?`<button class="btn small ghost" type="button" data-pquitar="${esc(id)}" style="margin-top:6px">Quitar</button>`:""}</div>`;
}
function viewCartucho(){
  const PL = window.PortalListas;
  if (!PL) return `<div class="card empty">Cargando…</div>`;
  const hoyMes = today().slice(0,7);
  const conDatos = [...new Set(Object.values(S.portal||{}).map(x => x.mes).filter(Boolean))];
  S.pMes = PL.mesParaVer ? PL.mesParaVer(conDatos, hoyMes, S.pMes) : (S.pMes || hoyMes);
  const meses = [...new Set(conDatos.concat([hoyMes]))].sort();
  const filtro = S.pFilt || "todos";
  const importa = S.isOwner || esBot() || leadsPropios();
  const nEn = (mes, lista) => Object.values(S.portal||{}).filter(x => x.mes===mes && x.lista===lista && portalVisible(x)).length;
  const otros = conDatos.filter(m => m !== S.pMes).map(m => { const f = nEn(m,"filtros"), n = nEn(m,"mant"); const bits = [f?f+" filtros":"", n?n+" mantenimientos":""].filter(Boolean).join(" y "); return bits ? m+" ("+bits+")" : ""; }).filter(Boolean);
  const sec = (lista, titulo, nota) => { const rows = portalFilas(lista); return `<div class="card"><h2>${titulo} <span class="note">${rows.length}</span></h2><p class="note" style="margin-top:-6px">${nota}</p>${rows.length?`<div class="list">${rows.map(([id,x]) => portalItem(id,x)).join("")}</div>`:`<div class="empty">Nadie en ${esc(S.pMes)}.</div>`}</div>`; };
  const cumple = portalFilas("cumple");
  return `<div class="card"><div class="row" style="justify-content:space-between"><button class="btn ghost small" id="la-back">← Áreas</button></div>
    <h2>Cartucho</h2>
    <div class="row"><label class="f">Mes<select class="i" id="p-mes">${meses.map(m => `<option value="${m}" ${m===S.pMes?"selected":""}>${m}</option>`).join("")}</select></label>
    <label class="f">Ver<select class="i" id="p-fil">${[["todos","Todos"],["llamar","Por llamar"],["seguimiento","Con seguimiento"],["llamados","Ya llamados"]].map(([k,l]) => `<option value="${k}" ${filtro===k?"selected":""}>${l}</option>`).join("")}</select></label></div>
    <p class="note">Este mes: ${nEn(S.pMes,"filtros")} filtros y ${nEn(S.pMes,"mant")} mantenimientos. Los filtros quedan en el mes del reporte. El mantenimiento queda en el mes en que el filtro cumple 6 meses, no en el mes de la compra.</p>
    ${otros.length?`<p class="note">También hay gente en otros meses: ${esc(otros.join(" · "))}. Cámbialo en la lista de arriba.</p>`:""}
    <p class="note">La llamada guarda el resultado, quién llamó, las notas y la próxima fecha. Igual que en las listas del portal.</p>
    ${leyendaEstados()}
    ${puedeQuitarLista()?`<p class="note">Quitar saca a quien recompró o está atrasado. Si se vuelve a subir el mismo Excel, no regresa.</p>`:""}
    ${importa?`<div class="row"><label class="btn small">Subir Excel de filtros<input id="p-file" type="file" accept=".xls,.xlsx,.html,text/html,.csv,.json" hidden></label><button class="btn small ghost" id="p-tabla" type="button">Pegar CSV o JSON</button></div><p class="note">La cuenta Bots sube el Excel de CARP (filtros) o pega el mantenimiento: cuenta, nombre, telefono, direccion, producto, fecha. Si el cliente ya estaba, se actualizan sus datos y se conservan las llamadas.</p>`:""}</div>
    ${sec("filtros","Filtros del mes","Cliente, teléfonos, promoción, avisos que ya mandó Hy Cite y fechas.")}
    ${sec("mant","Mantenimiento de filtro 6 meses","Fresca Flow, Fresca Pure u otro filtro. Toca a los 6 meses de la compra.")}
    ${cumple.length?`<div class="card"><h2>Cumpleaños del mes <span class="note">${cumple.length}</span></h2><p class="note" style="margin-top:-6px">No es un cartucho. Quedó de las listas del portal, con el mismo seguimiento.</p><div class="list">${cumple.map(([id,x]) => portalItem(id,x)).join("")}</div></div>`:""}`;
}
function bindPortalItems(){
  document.querySelectorAll("[data-pl]").forEach(b => b.onclick = (e) => {
    if (e.target.closest && (e.target.closest("a") || e.target.closest("[data-pquitar]"))) return;
    openPortalCliente(b.dataset.pl);
  });
  document.querySelectorAll("[data-pquitar]").forEach(b => b.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    pedirQuitarLista(b.dataset.pquitar);
  });
}
function pedirQuitarLista(id){
  const x = (S.portal||{})[id];
  if (!x || !puedeQuitarLista()) return;
  openModal(`<h3>Quitar de la lista</h3>
    <p>${esc(x.nombre||"Cliente")} (cuenta ${esc(x.cuenta||"—")}) deja de verse. Si vuelven a subir el mismo Excel, no regresa.</p>
    <label class="f">Motivo<select class="i" id="pq-m"><option value="recomprado">Recomprado</option><option value="atrasado">Atrasado</option><option value="otro">Otro</option></select></label>
    <div class="row"><button class="btn" id="pq-ok" type="button">Quitar</button><button class="btn ghost" type="button" data-close>Cancelar</button></div>`, () => {
    document.getElementById("pq-ok").onclick = () => confirmarQuitarLista(id);
  });
}
async function confirmarQuitarLista(id){
  const motivo = (document.getElementById("pq-m")||{}).value;
  if (!["recomprado","atrasado","otro"].includes(motivo)) return;
  const o = { quitado:true, quitadoMotivo:motivo, quitadoPor:S.uid, quitadoAt:Date.now(), updatedAt:Date.now() };
  try {
    await portalDoc(id).update(o);
    if (S.portal && S.portal[id]) Object.assign(S.portal[id], o);
    closeModal();
    render();
    toast("Quitado de la lista");
  } catch(e) { console.log(e); toast("No se pudo quitar."); }
}
function bindCartucho(){
  const mes = document.getElementById("p-mes"); if (mes) mes.onchange = () => { S.pMes = mes.value; render(); };
  const fil = document.getElementById("p-fil"); if (fil) fil.onchange = () => { S.pFilt = fil.value; render(); };
  bindPortalItems();
  const file = document.getElementById("p-file"); if (file) file.onchange = async () => { const f = file.files && file.files[0]; file.value = ""; if (f) importarPortal(f); };
  const tab = document.getElementById("p-tabla"); if (tab) tab.onclick = () => openModal(`<h3>Pegar CSV o JSON</h3><p class="note">Mantenimiento: cuenta, nombre, telefono, direccion, producto, fecha (AAAA-MM-DD). Filtros también acepta el Excel del portal (CARP).</p><label class="f">Lista<select class="i" id="p-kind"><option value="mant">Mantenimiento de filtro</option><option value="filtros">Filtros</option></select></label><textarea class="i" id="p-txt" style="min-height:140px" placeholder="cuenta,nombre,telefono,direccion,producto,fecha"></textarea><div class="row"><button class="btn" id="p-ok">Importar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => { document.getElementById("p-ok").onclick = () => importarPortalTexto(document.getElementById("p-kind").value, document.getElementById("p-txt").value); });
}
function openPortalCliente(id){
  const x = (S.portal||{})[id]; if (!x) return;
  const PL = window.PortalListas;
  const ficha = fichaDeLista(x);
  const tel = ficha.tel || "";
  const mostrar = t => t && t.length===10 ? `(${t.slice(0,3)}) ${t.slice(3,6)}-${t.slice(6)}` : (t||"");
  openModal(`<h3>${esc(x.nombre)} ${marcaEstado(ficha.direccion, ficha.tel, ficha.tel2, ficha.codigo)}</h3><p class="note" style="margin:0">${x.lista==="mant"?"Mantenimiento":x.lista==="cumple"?"Cumpleaños":"Filtros"} · ${esc(x.mes)} · cuenta ${esc(ficha.cuenta||x.cuenta)}${x.cumple&&PL?" · "+esc(PL.cumpleTxt(x.cumple)):""}${x.vence?" · toca el "+esc(x.vence):""}</p>
    <p class="note" style="margin:0">${mapaLink(ficha.direccion)}${ficha.ciudad?" · "+esc(ficha.ciudad):""}${ficha.codigo?" "+esc(ficha.codigo):""}</p>
    <p class="note" style="margin:0">Debe ${dineroLista(ficha.debe)} · Cuota ${dineroLista(ficha.cuota)} · Crédito disponible ${ficha.disponible==null?"sin dato":dineroLista(ficha.disponible)} · ${esc(avisoCabe(ficha.disponible).texto)}</p>
    ${x.producto?`<p class="note" style="margin:0">${esc(x.producto)}</p>`:""}
    ${x.promo?`<p class="note" style="margin:0">${esc(x.promo)}${x.detalle?" · "+esc(x.detalle):""}${x.accion?" · "+esc(x.accion):""}${x.estado?" · "+esc(x.estado):""}</p>`:""}
    <div class="row">${tel?`<a class="btn" href="tel:+1${esc(tel)}">📞 Llamar</a><a class="btn dark" target="_blank" rel="noopener" href="https://wa.me/1${esc(tel)}">WhatsApp</a><a class="btn ghost" href="sms:+1${esc(tel)}">Mensaje</a>`:`<span class="note">Sin teléfono de casa${x.tel2?" · trabajo "+esc(mostrar(x.tel2)):""}</span>`}${x.tel2&&tel?`<a class="btn ghost" href="tel:+1${esc(x.tel2)}">Trabajo</a>`:""}</div>
    <div style="border:1px solid var(--line);border-radius:12px;padding:10px"><div class="eyebrow" style="margin-bottom:6px">¿Cómo te fue con la llamada?</div><div class="opts">${Object.entries(PL_ST).map(([k,v]) => `<button class="opt" data-pint="${k}">${v}</button>`).join("")}</div>
      ${(x.intentos||[]).length?`<div class="note" style="margin-top:6px">${(x.intentos||[]).slice().reverse().map(it => `${esc(PL_ST[it.r]||it.r)} · ${fmt(it.at,{weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})} · ${esc(memberName(it.by))}`).join("<br>")}</div>`:`<div class="note" style="margin-top:6px">Todavía nadie lo ha llamado.</div>`}</div>
    <label class="f">Notas<textarea class="i" id="pl-n">${esc(x.notes||"")}</textarea></label>
    <label class="f">Próximo seguimiento<input class="i" type="date" id="pl-s" value="${esc(x.sigue||"")}"></label>
    <label class="f">Resultado<select class="i" id="pl-st">${Object.entries(PL_ST).map(([k,v]) => `<option value="${k}" ${(x.status||"nuevo")===k?"selected":""}>${v}</option>`).join("")}</select></label>
    <label class="f">¿Para quién es la cita?<select class="i" id="pl-para"><option value="">Escoge</option>${(role()==="tele" ? sociosPara({...S.me, id:S.uid}) : socios()).filter(m => m.role!=="baja").map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select></label>
    <div class="row"><button class="btn" id="pl-cita" type="button">📅 Agendar cita</button><button class="btn" id="pl-save">Guardar</button><button class="btn ghost" data-close>Cerrar</button></div>`, () => {
    const guardar = async (resultado) => {
      const sigue = (document.getElementById("pl-s").value||"").slice(0,10);
      const notes = document.getElementById("pl-n").value.trim().slice(0,1000);
      let status = document.getElementById("pl-st").value;
      if (resultado) status = resultado;
      if (sigue && status==="nuevo") status = "seguimiento";
      const o = {status, notes, sigue, statusAt:Date.now(), updatedAt:Date.now()};
      if (resultado) o.intentos = firebase.firestore.FieldValue.arrayUnion({at:Date.now(), by:S.uid, r:resultado});
      try { await portalDoc(id).update(o); Object.assign(S.portal[id], {status, notes, sigue, statusAt:o.statusAt}); if (resultado) (S.portal[id].intentos = S.portal[id].intentos || []).push({at:o.statusAt, by:S.uid, r:resultado}); toast("Guardado"); openPortalCliente(id); }
      catch(e){ console.log(e); toast("No se pudo guardar."); }
    };
    document.querySelectorAll("[data-pint]").forEach(b => b.onclick = () => guardar(b.dataset.pint));
    document.getElementById("pl-save").onclick = () => guardar();
    const cita = document.getElementById("pl-cita"); if (cita) cita.onclick = () => {
      const para = document.getElementById("pl-para").value; if (!para) return toast("Elige para quién es la cita.");
      const own = para===S.uid; if (!own) { if (!S.members[para]) return toast("Esa persona ya no está en el equipo."); S.world = para; }
      const telMostrar = tel.length===10 ? `(${tel.slice(0,3)}) ${tel.slice(3,6)}-${tel.slice(6)}` : tel;
      const pre = {name:x.nombre, phone:telMostrar, tel2:ficha.tel2||"", cuenta:ficha.cuenta||String(x.cuenta||"").replace(/\D/g,""), desdeLista:true, addr:ficha.direccion||"", city:ficha.ciudad||"", notes:(x.lista==="cumple"?"Cumpleaños":x.lista==="mant"?"Mantenimiento de filtro":"Filtros")+". Cuenta "+(ficha.cuenta||x.cuenta||"")+".", onSaved: () => portalDoc(id).update({status:"cita", statusAt:Date.now(), updatedAt:Date.now()}).catch(()=>{})};
      closeModal(); openCitaForm(own ? "" : "Leads", own, pre);
    };
  });
}
async function importarPortal(file){
  const PL = window.PortalListas; if (!PL) return;
  const buf = await file.arrayBuffer();
  const head = new TextDecoder().decode(buf.slice(0, 80)).trim();
  let aoa;
  if (head.startsWith("<")) aoa = [...new DOMParser().parseFromString(new TextDecoder().decode(buf), "text/html").querySelectorAll("tr")].map(tr => [...tr.children].map(td => td.textContent.trim()));
  else {
    await new Promise((ok, no) => { if (window.XLSX) return ok(); const s = document.createElement("script"); s.src = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js"; s.onload = ok; s.onerror = () => no(new Error("xlsx")); document.head.appendChild(s); });
    const wb = XLSX.read(buf, {type:"array"});
    aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header:1, raw:true, defval:""});
  }
  const name = String(file.name||"").toLowerCase();
  if (name.endsWith(".csv") || name.endsWith(".json") || head.startsWith("[") || head.startsWith("{")) { const raw = new TextDecoder().decode(buf); const low = raw.toLowerCase(); const kind = low.includes("birth") || low.includes("cumple") ? "cumple" : (low.includes("description") || low.includes("promo")) ? "filtros" : "mant"; return importarPortalTexto(kind, raw); }
  const kind = PL.detect(aoa) || "filtros";
  const parsed = PL.parse(kind, aoa);
  if (!parsed.rows.length) return toast(parsed.warnings[0] || "No encontré clientes en el archivo.");
  return guardarPortal(kind, parsed.mes || S.pMes || today().slice(0,7), parsed.rows, parsed.warnings);
}
async function importarPortalTexto(kind, text){
  const PL = window.PortalListas; if (!PL) return;
  let rows = [], warnings = [], mes = "";
  try {
    if (kind === "mant") {
      const got = PL.parseMantRows(PL.parseTabla(text));
      rows = got.rows; warnings = got.warnings;
    } else {
      const aoa = PL.parseAoa ? PL.parseAoa(text) : [];
      const parsed = PL.parse(kind, aoa);
      rows = parsed.rows; warnings = parsed.warnings; mes = parsed.mes;
    }
  } catch(e) { return toast("No pude leer esa tabla. Revisa los títulos de las columnas."); }
  if (!rows.length) return toast(warnings[0] || "No encontré clientes.");
  if (kind === "mant") {
    const groups = {};
    rows.forEach(r => { const m = (r.vence||"").slice(0,7); if (!m) return; (groups[m] = groups[m] || []).push(r); });
    let n = 0;
    for (const m of Object.keys(groups)) { await guardarPortal("mant", m, groups[m], []); n += groups[m].length; }
    const primero = Object.keys(groups).sort()[0];
    if (primero) S.pMes = primero;
    toast("Listos " + n + " mantenimientos, cada uno en el mes en que cumplen 6 meses.");
    closeModal(); return;
  }
  await guardarPortal(kind, mes || S.pMes || today().slice(0,7), rows, warnings);
  closeModal();
}
async function guardarPortal(kind, mes, rows, warnings){
  const PL = window.PortalListas;
  let n = 0;
  for (let i = 0; i < rows.length; i += 400){
    const b = S.db.batch();
    rows.slice(i, i+400).forEach(row => {
      const id = PL.docId(kind, mes, row.cuenta);
      const base = {lista:kind, mes, cuenta:row.cuenta, nombre:row.nombre||"Sin nombre", tel:row.tel||"", tel2:row.tel2||"", direccion:(row.direccion||"").slice(0,300), producto:(row.producto||"").slice(0,200), vence:row.vence||"", saldo:+row.saldo||0, cumple:row.cumple||"", promo:(row.promo||"").slice(0,160), detalle:(row.detalle||"").slice(0,200), estado:row.estado||"", accion:row.accion||"", by:S.uid, updatedAt:Date.now()};
      const prev = (S.portal||{})[id];
      const datos = PL.fusionarImport ? PL.fusionarImport(prev, base) : base;
      if (prev) b.set(portalDoc(id), datos, {merge:true});
      else b.set(portalDoc(id), Object.assign({status:"nuevo", notes:"", sigue:"", statusAt:0, intentos:[]}, datos));
      n++;
    });
    await b.commit();
  }
  S.pMes = mes;
  toast("Listos " + n + " clientes de " + mes + ((warnings||[]).length ? ". " + warnings[0] : ""));
}

/* ===== Cumpleaños de clientes: de las listas del portal (Customer Birthdays) y cualquier lista que traiga la fecha ===== */
function cumplesLista(){ const seen = new Map();
  Object.entries(S.portal||{}).forEach(([id,x]) => { if (!portalVisible(x)) return; if (!/^\d{2}-\d{2}$/.test(String(x.cumple||""))) return; const k = String(x.tel||"").slice(-10) || String(x.cuenta||"") || String(x.nombre||"").toLowerCase();
    const prev = seen.get(k); if (!prev || (x.lista==="cumple" && prev[1].lista!=="cumple") || String(x.mes||"") > String(prev[1].mes||"")) seen.set(k, [id,x]); });
  return [...seen.values()]; }
/* ¿El cumpleaños (MM-DD) cae en el periodo? semana = hoy a 6 días; mes / prox = mes actual / siguiente; "MM" = ese mes; año = todos */
function cumpleEn(mmdd, per){ const hoy = today(), y = +hoy.slice(0,4); const md = String(mmdd||""); if (!/^\d{2}-\d{2}$/.test(md)) return false;
  if (per==="ano") return true;
  if (per==="semana"){ for (let i = 0; i < 7; i++) if (addDays(hoy, i).slice(5)===md) return true; return false; }
  if (per==="mes") return md.slice(0,2)===hoy.slice(5,7);
  if (per==="prox"){ const m = (+hoy.slice(5,7)) % 12 + 1; return +md.slice(0,2)===m; }
  if (/^\d{2}$/.test(per)) return md.slice(0,2)===per;
  return false; }
const MES_NOM = ["","Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
function viewCumples(){ const PL = window.PortalListas; const telFmtP = t => t && String(t).length===10 ? `(${String(t).slice(0,3)}) ${String(t).slice(3,6)}-${String(t).slice(6)}` : (t||""); const per = S.f.cuPer || "mes"; const q = String(S.f.cuQ||"").toLowerCase().trim(); const hoy = today();
  const orden = md => { const d = md.replace("-",""), h = hoy.slice(5).replace("-",""); return per==="ano" || per==="semana" ? (d >= h ? d : "1"+d) : d; };
  const todosCumple = cumplesLista();
  const L = todosCumple.filter(([,x]) => cumpleEn(x.cumple, per) && (!q || [x.nombre, x.tel, x.cuenta, x.direccion].join(" ").toLowerCase().includes(q))).sort((a,b) => orden(a[1].cumple).localeCompare(orden(b[1].cumple)) || String(a[1].nombre).localeCompare(String(b[1].nombre),"es"));
  const vacioCumple = !todosCumple.length ? "No hay fechas de cumpleaños cargadas. Los filtros y el mantenimiento no las traen. Hay que subir el Excel de Customer Birthdays del portal." : "En este periodo no hay. Hay " + todosCumple.length + " en el año: toca Todo el año.";
  const fila = ([id,x]) => portalItem(id, x, `🎂 <b>${esc(PL ? PL.cumpleTxt(x.cumple) : x.cumple)}</b>${x.cumple===hoy.slice(5)?` <span class="tag" style="background:#c026d3;color:#fff">¡Hoy!</span>`:""} · `);
  let cuerpo;
  if (per==="ano"){ const g = {}; L.forEach(r => (g[r[1].cumple.slice(0,2)] ||= []).push(r)); const ms = Object.keys(g).sort((a,b) => ((+a - +hoy.slice(5,7) + 12) % 12) - ((+b - +hoy.slice(5,7) + 12) % 12));
    cuerpo = ms.length ? ms.map(m => `<div class="card"><h2>${MES_NOM[+m]} <span class="note">${g[m].length}</span></h2><div class="list">${g[m].map(fila).join("")}</div></div>`).join("") : `<div class="card empty">${esc(vacioCumple)}</div>`; }
  else cuerpo = `<div class="card"><h2>${per==="semana"?"Esta semana":per==="mes"?MES_NOM[+hoy.slice(5,7)]:per==="prox"?MES_NOM[(+hoy.slice(5,7))%12+1]:MES_NOM[+per]} <span class="note">${L.length}</span></h2>${L.length?`<div class="list">${L.map(fila).join("")}</div>`:`<div class="empty">${esc(vacioCumple)}</div>`}</div>`;
  const ch = (k,t) => `<button class="chip ${per===k?"on":""}" data-cuper="${k}">${t}</button>`;
  const importa = S.isOwner || esBot() || leadsPropios();
  return `<div class="card"><div class="row" style="justify-content:space-between"><button class="btn ghost small" id="la-back">← Áreas</button>${importa?`<label class="btn small">Subir Excel de cumpleaños<input id="cu-file" type="file" accept=".xls,.xlsx,.html,text/html,.csv" hidden></label>`:""}</div>
    <h2>🎂 Cumpleaños de clientes</h2>
    <div class="chips" style="flex-wrap:wrap">${ch("semana","Esta semana")}${ch("mes","Este mes")}${ch("prox","Próximo mes")}${ch("ano","Todo el año")}
      <select class="i" id="cu-mes" style="width:auto;padding:4px 8px"><option value="">Otro mes…</option>${MES_NOM.slice(1).map((n,i) => { const v = String(i+1).padStart(2,"0"); return `<option value="${v}" ${per===v?"selected":""}>${n}</option>`; }).join("")}</select></div>
    <input class="i" id="cu-q" type="search" placeholder="🔍 Buscar por nombre, teléfono o cuenta" value="${esc(S.f.cuQ||"")}" style="margin-top:8px">
    <p class="note" style="margin-top:6px">Sale de la lista de cumpleaños del portal de Hy Cite (Customer Birthdays). El teléfono se toca para llamar. La cuenta, lo que debe y el crédito salen de Niveles de crédito cuando el número de cuenta coincide.</p>
    ${leyendaEstados()}
    ${puedeQuitarLista()?`<p class="note">Quitar saca a quien recompró o está atrasado. Si se vuelve a subir el mismo Excel, no regresa.</p>`:""}</div>
    ${cuerpo}`; }
function bindCumples(){
  document.querySelectorAll("[data-cuper]").forEach(b => b.onclick = () => { S.f.cuPer = b.dataset.cuper; render(); });
  const m = document.getElementById("cu-mes"); if (m) m.onchange = () => { if (m.value){ S.f.cuPer = m.value; render(); } };
  const q = document.getElementById("cu-q"); if (q) q.oninput = () => { S.f.cuQ = q.value; clearTimeout(S.cuT); S.cuT = setTimeout(() => { q.blur(); render(); setTimeout(() => { const n = document.getElementById("cu-q"); if (n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 0); }, 500); };
  bindPortalItems();
  const f = document.getElementById("cu-file"); if (f) f.onchange = async () => { const x = f.files && f.files[0]; f.value = ""; if (x) importarPortal(x); };
}
/* ===== Mi perfil: documentos, enlaces y contactos (opcional, solo del dueño del perfil) =====
   Viven en members/{uid}/perfil. Nadie más los ve ni los edita: ni Katerine, ni las telemarketers, ni otro distribuidor. */
function miPerfilRef(id){ const c = S.db.collection("members/"+S.uid+"/perfil"); return id ? c.doc(id) : c.doc(); }
function viewMiPerfil(){
  const all = Object.entries(S.miPerfil||{}).sort((a,b) => (b[1].at||0)-(a[1].at||0));
  const de = t => all.filter(([,x]) => x.tipo===t);
  const docs = de("doc"), links = de("enlace"), cons = de("contacto").sort((a,b) => String(a[1].nombre||"").localeCompare(String(b[1].nombre||""),"es"));
  const q = String(S.f.mpQ||"").toLowerCase().trim();
  const consV = cons.filter(([,x]) => !q || [x.nombre, x.tel, x.correo, x.nota].join(" ").toLowerCase().includes(q));
  const telF = t => t && t.length===10 ? `(${t.slice(0,3)}) ${t.slice(3,6)}-${t.slice(6)}` : (t||"");
  const kb = n => n > 1024*1024 ? (n/1024/1024).toFixed(1)+" MB" : Math.max(1, Math.round(n/1024))+" KB";
  const del = id => `<button class="btn small ghost" data-mpdel="${id}">Quitar</button>`;
  return `<div class="card" id="mi-perfil"><div class="row" style="justify-content:space-between"><button class="btn ghost small" id="la-back">← Áreas</button></div>
      <h2 style="margin-top:8px">📁 Mis documentos, enlaces y contactos</h2>
      <p class="note" style="margin-top:-6px">Todo es opcional. 🔒 Solo tú lo ves y lo cambias.</p></div>
    <div class="card"><h2>🔗 Enlaces <span class="note">${links.length}</span></h2>
      <p class="note" style="margin-top:-6px">Tu carpeta de Google Drive, Dropbox, OneDrive o cualquier enlace que quieras tener a la mano.</p>
      ${links.length ? `<div class="list">${links.map(([id,x]) => `<div class="item" style="cursor:default"><div><div class="t">${esc(x.titulo)}</div><div class="m">${esc(Perfil.fuenteEnlace(x.url))}</div></div><div class="row"><a class="btn small" href="${esc(x.url)}" target="_blank" rel="noopener">Abrir</a>${del(id)}</div></div>`).join("")}</div>` : `<div class="empty">Todavía no tienes enlaces.</div>`}
      <form id="mp-lf" class="row" style="margin-top:8px"><input class="i" id="mp-lt" maxlength="80" placeholder="Nombre (ej: Mi base de clientes)" style="max-width:220px"><input class="i" id="mp-lu" inputmode="url" placeholder="https://…" style="flex:1;min-width:200px"><button class="btn" type="submit">Guardar enlace</button></form></div>
    <div class="card"><h2>📄 Documentos <span class="note">${docs.length}</span></h2>
      <p class="note" style="margin-top:-6px">PDF, foto, Word o Excel de hasta ${Math.round(Perfil.DOC_MAX/1024)} KB. Si pesa más, súbelo a tu Drive o Dropbox y guarda el enlace.</p>
      ${docs.length ? `<div class="list">${docs.map(([id,x]) => `<div class="item" style="cursor:default"><div><div class="t">${esc(x.nombre)}</div><div class="m">${kb(x.size||0)}${x.at?" · "+fmt(x.at,{day:"numeric",month:"short",year:"numeric"}):""}</div></div><div class="row"><button class="btn small" data-mpopen="${id}">Abrir</button>${del(id)}</div></div>`).join("")}</div>` : `<div class="empty">Todavía no tienes documentos.</div>`}
      <div class="row" style="margin-top:8px"><label class="btn" style="cursor:pointer">⬆ Subir documento<input type="file" id="mp-df" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.csv,.txt" hidden></label></div></div>
    <div class="card"><h2>📇 Mis contactos <span class="note">${cons.length}</span></h2>
      <p class="note" style="margin-top:-6px">Tu propia lista para tenerla en orden. No se mezcla con los leads ni la ve el equipo.</p>
      <form id="mp-cf" class="grid2"><label class="f">Nombre<input class="i" id="mp-cn" maxlength="80"></label><label class="f">Teléfono<input class="i" id="mp-ct" inputmode="tel" maxlength="20"></label><label class="f">Correo (opcional)<input class="i" id="mp-ce" type="email" maxlength="120"></label><label class="f">Nota (opcional)<input class="i" id="mp-cx" maxlength="300"></label><div class="row" style="grid-column:1/-1"><button class="btn" type="submit">Guardar contacto</button></div></form>
      ${cons.length > 5 ? `<input class="i" id="mp-q" placeholder="Buscar contacto" value="${esc(S.f.mpQ||"")}" style="margin-top:10px">` : ""}
      ${consV.length ? `<div class="list" style="margin-top:8px">${consV.map(([id,x]) => `<div class="item" style="cursor:default"><div><div class="t">${esc(x.nombre)}</div><div class="m">${[x.tel ? `<a href="tel:${esc(x.tel)}">${esc(telF(x.tel))}</a>` : "", x.correo ? esc(x.correo) : "", x.nota ? esc(x.nota) : ""].filter(Boolean).join(" · ")}</div></div>${del(id)}</div>`).join("")}</div>` : `<div class="empty">${cons.length ? "No hay contactos con esa búsqueda." : "Todavía no tienes contactos."}</div>`}</div>`;
}
function bindMiPerfil(){
  const guarda = async (d, msg) => { try { const r = miPerfilRef(); const doc = {...d, at:Date.now()}; await r.set(doc); (S.miPerfil ||= {})[r.id] = doc; toast(msg); render(); return true; } catch(e){ writeErr(e); return false; } };
  const lf = document.getElementById("mp-lf"); if (lf) lf.onsubmit = async e => { e.preventDefault();
    const d = Perfil.enlace({url:document.getElementById("mp-lu").value, titulo:document.getElementById("mp-lt").value});
    if (!d){ toast("Pega un enlace completo que empiece con https://"); return; } await guarda(d, "Enlace guardado"); };
  const cf = document.getElementById("mp-cf"); if (cf) cf.onsubmit = async e => { e.preventDefault();
    const d = Perfil.contacto({nombre:document.getElementById("mp-cn").value, tel:document.getElementById("mp-ct").value, correo:document.getElementById("mp-ce").value, nota:document.getElementById("mp-cx").value});
    if (!d){ toast("Escribe el nombre o el teléfono (y un correo válido si lo pones)"); return; } await guarda(d, "Contacto guardado"); };
  const df = document.getElementById("mp-df"); if (df) df.onchange = e => { const f = e.target.files[0]; if (!f) return;
    const err = Perfil.docOk(f); if (err==="grande"){ toast("Pesa mucho. Súbelo a tu Drive o Dropbox y guarda el enlace."); return; } if (err){ toast("Ese tipo de archivo no se puede guardar aquí. Usa PDF, foto, Word o Excel."); return; }
    const rd = new FileReader(); rd.onload = () => guarda({tipo:"doc", nombre:String(f.name||"Documento").slice(0,120), mime:f.type, size:f.size, data:String(rd.result)}, "Documento guardado"); rd.onerror = () => toast("No se pudo leer el archivo"); rd.readAsDataURL(f); };
  const q = document.getElementById("mp-q"); if (q) q.oninput = () => { S.f.mpQ = q.value; const p = q.selectionStart; render(); const n = document.getElementById("mp-q"); if (n){ n.focus(); try { n.setSelectionRange(p,p); } catch {} } };
  document.querySelectorAll("[data-mpopen]").forEach(b => b.onclick = () => { const x = (S.miPerfil||{})[b.dataset.mpopen]; if (!x?.data) return;
    try { const bin = atob(x.data.split(",")[1]||""); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([u8], {type:x.mime||"application/octet-stream"})); const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; if (!/^(application\/pdf|image\/)/.test(x.mime||"")) a.download = x.nombre||"documento"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); } catch { toast("No se pudo abrir el documento"); } });
  document.querySelectorAll("[data-mpdel]").forEach(b => b.onclick = async () => { if (!confirm("¿Quitar esto de tu perfil?")) return;
    try { await miPerfilRef(b.dataset.mpdel).delete(); delete S.miPerfil[b.dataset.mpdel]; toast("Quitado"); render(); } catch(e){ writeErr(e); } });
}
