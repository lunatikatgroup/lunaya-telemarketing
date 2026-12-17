const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const L = require("../lecturas.js");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

/* ---------- Qué se escucha en cada pantalla ---------- */
const VISTAS = ["hoy", "registrar", "citas", "grupo", "pagos", "cobros", "equipo", "lider", "ranking", "kag", "juego", "inv", "cobra", "reclut", "trans", "ventas"];
const ROLES = {
  tele: { role: "tele" }, admin: { role: "admin" }, socio: { role: "socio" },
  owner: { role: "admin", isOwner: true }, bot: { role: "bot", bot: true }, pendiente: { role: "pendiente" }
};

test("presencia solo en Registrar y Citas, y solo para telemarketer, directora, dueña y bot", () => {
  for (const [nom, r] of Object.entries(ROLES)) for (const view of VISTAS) {
    const q = L.quiere({ ...r, view, veInventario: false });
    const esperada = ["registrar", "citas"].includes(view) && ["tele", "admin", "owner", "bot"].includes(nom);
    assert.equal(q.includes("presencia"), esperada, `${nom} en ${view}`);
    assert.equal(q.includes("inventario"), false, `${nom} en ${view} sin permiso de inventario`);
  }
});

test("inventario solo en la pestaña Inventario y solo con permiso", () => {
  for (const view of VISTAS) {
    assert.equal(L.quiere({ role: "admin", isOwner: true, view, veInventario: true }).includes("inventario"), view === "inv", view);
    assert.equal(L.quiere({ role: "admin", isOwner: true, view, veInventario: false }).includes("inventario"), false, view);
  }
});

function fakeDb() {
  const abiertas = {}; const log = [];
  const abrir = k => () => { abiertas[k] = (abiertas[k] || 0) + 1; log.push("abre " + k); return () => { abiertas[k]--; log.push("cierra " + k); }; };
  return { abiertas, log, abridores: k => abrir(k) };
}

test("recorrer las pestañas: presencia se abre al entrar y se cierra al salir; repetir render no duplica", () => {
  const f = fakeDb(); const lz = L.crear(); const cerradas = [];
  const ir = (view, ctx) => { for (let i = 0; i < 25; i++) lz.sync(L.quiere({ ...ctx, view }), f.abridores, k => cerradas.push(k), L.disponibles(ctx)); };
  const tele = { role: "tele" };
  ir("hoy", tele);       assert.deepEqual(f.abiertas, {});
  ir("registrar", tele); assert.equal(f.abiertas.presencia, 1);
  ir("citas", tele);     assert.equal(f.abiertas.presencia, 1, "de Registrar a Citas sigue la misma escucha");
  ir("ranking", tele);   assert.equal(f.abiertas.presencia, 0); assert.deepEqual(cerradas, ["presencia"]);
  ir("registrar", tele); assert.equal(f.abiertas.presencia, 1);
  lz.cerrarTodo(k => cerradas.push(k)); assert.equal(f.abiertas.presencia, 0);
  assert.deepEqual(Object.keys(lz.abiertos), []);
  assert.deepEqual(f.log, ["abre presencia", "cierra presencia", "abre presencia", "cierra presencia"]);
});

test("las listas grandes se abren la primera vez que se entra a su pantalla y se quedan abiertas", () => {
  const f = fakeDb(); const lz = L.crear();
  const ctx = { role: "admin", isOwner: true, veInventario: true, listas: "compartido", canceladas: "todas", invites: "todas" };
  const ir = view => { for (let i = 0; i < 10; i++) lz.sync(L.quiere({ ...ctx, view }), f.abridores, null, L.disponibles(ctx)); };
  const sinPres = () => f.log.filter(x => !/presencia/.test(x));
  ir("hoy"); ir("citas"); ir("pagos"); ir("ranking");
  assert.deepEqual(sinPres(), [], "en las pantallas que no las usan no se abre ninguna lista");
  ir("juego");  assert.deepEqual(sinPres(), ["abre listas:compartido", "abre canceladas:todas"]);
  ir("pagos");  ir("juego"); ir("hoy");
  assert.deepEqual(sinPres(), ["abre listas:compartido", "abre canceladas:todas"], "al volver no se vuelve a abrir ni se cierra");
  ir("equipo"); assert.equal(sinPres().at(-1), "abre invites:todas");
  ir("inv");    assert.equal(sinPres().at(-1), "abre inventario");
  assert.equal(sinPres().length, 4);
  lz.cerrarTodo(); assert.deepEqual(Object.keys(lz.abiertos), []);
  assert.equal(sinPres().filter(x => x.startsWith("cierra")).length, 4);
});

test("cancelar abre solo canceladas; si cambia el modo se reemplaza la lista y si se pierde el permiso se cierra", () => {
  const f = fakeDb(); const lz = L.crear();
  let ctx = { role: "admin", listas: "propio", canceladas: "dist|U9" };
  lz.sync(L.quiere({ ...ctx, view: "cancel" }), f.abridores, null, L.disponibles(ctx));
  assert.deepEqual(f.log, ["abre canceladas:dist|U9"]);
  ctx = { role: "admin", listas: "compartido", canceladas: "todas" };
  lz.sync(L.quiere({ ...ctx, view: "juego" }), f.abridores, null, L.disponibles(ctx));
  assert.deepEqual(f.log, ["abre canceladas:dist|U9", "cierra canceladas:dist|U9", "abre listas:compartido", "abre canceladas:todas"]);
  ctx = { role: "socio", listas: "", canceladas: "" };
  lz.sync(L.quiere({ ...ctx, view: "hoy" }), f.abridores, null, L.disponibles(ctx));
  assert.deepEqual(Object.keys(lz.abiertos), [], "sin permiso ya no queda nada abierto");
});

test("quién escucha qué y dónde (invitaciones, listas, canceladas)", () => {
  const sin = { role: "socio", listas: "", canceladas: "", invites: "" };
  for (const v of VISTAS) assert.deepEqual(L.quiere({ ...sin, view: v }), [], "un socio sin permisos no abre nada en " + v);
  const dir = { role: "admin", isOwner: true, listas: "compartido", canceladas: "todas", invites: "todas" };
  const por = v => L.quiere({ ...dir, view: v, veInventario: false }).filter(k => k !== "presencia").sort();
  assert.deepEqual(por("juego"), ["canceladas:todas", "listas:compartido"]);
  assert.deepEqual(por("cancel"), ["canceladas:todas"]);
  assert.deepEqual(por("equipo"), ["invites:todas"]);
  assert.deepEqual(por("grupo"), ["invites:todas"]);
  assert.deepEqual(por("lider"), ["invites:todas"]);
  for (const v of ["hoy", "registrar", "citas", "pagos", "cobros", "ranking", "kag", "inv", "cobra", "reclut", "trans", "ventas"]) assert.deepEqual(por(v), [], v);
});

test("el latido de presencia sigue muy por debajo de los 60 min que usa 'En vivo'", () => {
  const pres = /const PRES_MS = (\d+)\*60e3/.exec(html);
  assert.ok(pres, "no se encontró PRES_MS");
  assert.ok(L.LATIDO_MS <= 5 * 60e3 && L.LATIDO_MS * 6 <= +pres[1] * 60e3, "el latido debe caber varias veces dentro de PRES_MS");
});

/* ---------- Lo que se abre al entrar (subscribeAll) por rol: no cambian cifras ni permisos ---------- */
function abrirAlEntrar(me, extra = {}) {
  const i = html.indexOf("function subscribeAll(){");
  const j = html.indexOf("const esTeleProg", i);
  assert.ok(i > 0 && j > i, "no se encontró subscribeAll");
  const opened = [];
  const q = (name, filtros = []) => ({
    where(f, op, v) { return q(name, filtros.concat(`${f}${op}${typeof v === "string" && v.length > 12 ? "·" : v}`)); },
    onSnapshot() { opened.push(name + (filtros.length ? "[" + filtros.join(",") + "]" : "")); return () => {}; }
  });
  const S = { unsub: [], subscribed: false, me, uid: "U1", email: "u1@x.com", owners: ["owner@x.com"], isOwner: !!extra.isOwner, loaded: {}, members: {}, privs: {}, f: {},
    db: { collection: n => q(n), doc: n => ({ onSnapshot() { opened.push("doc:" + n); return () => {}; } }), collectionGroup: n => q(n) } };
  const ctx = {
    S, window: {}, console, setTimeout: fn => { try { fn(); } catch (e) {} return 0; }, clearTimeout: () => {}, render: () => {}, mergeAppts: () => {}, onErr: () => {},
    addMonths: () => "2026-11-01", today: () => "2026-12-01", esBot: () => !!extra.bot, jefeBot: () => "", veInventario: () => !!extra.inv,
    subPagosDist: () => opened.push("pagosdist(subPagosDist)"), 
    esEmp: () => false, migrarGrupos: () => {}, heredarAgendas: () => {}, marcarPresencia: () => opened.push("marcarPresencia")
  };
  vm.runInNewContext(html.slice(i, j) + "\nsubscribeAll();", ctx);
  return opened;
}

test("al entrar ya no se abren presencia, inventario, listas de Leads, canceladas ni invitaciones; lo demás queda igual", () => {
  const casos = {
    tele: abrirAlEntrar({ role: "tele" }),
    socio: abrirAlEntrar({ role: "socio", tipo: "Socio distribuidor" }),
    admin: abrirAlEntrar({ role: "admin" }),
    dueña: abrirAlEntrar({ role: "admin" }, { isOwner: true, inv: true })
  };
  for (const [k, lista] of Object.entries(casos)) {
    assert.ok(!lista.some(x => x.startsWith("presencia")), k + " no debe abrir presencia al entrar");
    for (const pref of ["inventario", "invites", "portallists", "hcredito", "ventascanceladas", "members/", "canceladas(", "listas-"])
      assert.ok(!lista.some(x => x.startsWith(pref) && !x.startsWith("members[")), `${k} no debe abrir ${pref} al entrar: ${lista.join(" | ")}`);
    for (const base of ["members", "appts", "calllog[date>=2026-11-01]", "doc:config/main", "pagosdist(subPagosDist)"])
      assert.ok(lista.includes(base), `${k} sigue abriendo ${base}: ${lista.join(" | ")}`);
  }
  assert.ok(casos.tele.includes("marcarPresencia"), "la telemarketer sigue avisando en qué base está");
  assert.ok(casos.dueña.includes("depositospendientes"), "Dirección sigue escuchando los depósitos (insignia de Pagos)");
});

/* ---------- Guardas de código ---------- */
test("presencia e inventario ya no se abren fuera de la escucha perezosa", () => {
  const sinLZ = html.replace(/const LZ_ABRIR = \{[\s\S]*?\n\};/, "");
  assert.ok(!/collection\("presencia"\)\.onSnapshot/.test(sinLZ), "presencia debe abrirse solo desde LZ_ABRIR");
  assert.ok(!/collection\("inventario(Mov|Ped|Prestamo)?"\)\.onSnapshot/.test(sinLZ), "inventario debe abrirse solo desde LZ_ABRIR");
  assert.ok(/LZ\.cerrarTodo\(/.test(html.slice(html.indexOf("function teardown()"), html.indexOf("function teardown()") + 400)), "teardown debe cerrar las escuchas perezosas");
  assert.ok(/sincronizarHistoria\(\);\s*sincLecturas\(\);/.test(html), "render debe sincronizar las escuchas");
  assert.ok(html.includes("setInterval(put, Lecturas.LATIDO_MS)"));
});

test("Cobranza y Reclutamiento guardan copia local (sin ella cada entrada relee todo)", () => {
  for (const f of ["cobranza/index.html", "reclutamiento/index.html"]) {
    const t = fs.readFileSync(path.join(root, f), "utf8");
    assert.ok(/enablePersistence\(\{synchronizeTabs:true\}\)/.test(t), f);
    assert.ok(t.indexOf("enablePersistence") > t.indexOf("firebase.firestore()"), f + ": después de crear la base");
  }
});

test("la versión es la misma en version.txt, APP_VER y todos los ?v= de index.html y jugar.html", () => {
  const ver = fs.readFileSync(path.join(root, "version.txt"), "utf8").trim();
  assert.match(ver, /^\d{12}$/);
  assert.equal(/const APP_VER = "(\d+)"/.exec(html)[1], ver);
  const propios = [...html.matchAll(/<script src="(?!https|qr\.js|config\.js)[^"]*\?v=(\d+)"/g)].map(m => m[1]);
  assert.ok(propios.length >= 16);
  assert.ok(propios.every(v => v === ver), "algún ?v= quedó con otra versión: " + [...new Set(propios)]);
  assert.ok(html.includes('src="lecturas.js?v=' + ver + '"'));
  const jug = fs.readFileSync(path.join(root, "jugar.html"), "utf8");
  assert.ok([...jug.matchAll(/\?v=(\d{12})/g)].every(m => m[1] === ver));
});

test("Pagos y cuadre: el código del cálculo no se tocó (mismos números)", () => {
  /* Huella del bloque PERIODO (cuadre, nómina, deudas) de origin/main 23d2939.
     Main la cambió después de 3bc97e4 (nómina y el reporte de Andrés). Este PR no toca ese bloque: la huella es la de main. */
  const a = html.indexOf("function addDays"), b = html.indexOf("/* ===== /PERIODO ===== */");
  assert.ok(a > 0 && b > a);
  const h = require("crypto").createHash("sha256").update(html.slice(a, b)).digest("hex");
  assert.equal(h, HUELLA_PERIODO);
});
const HUELLA_PERIODO = "6335c8d3da0de244f9fa1e3d0801cc528ef2d81b16e1f9ea9e6cee0291e6d958";

/* ---------- Las consultas de las listas perezosas son las mismas de antes ---------- */
function abridoresReales(me, extra = {}) {
  const i = html.indexOf("function llaveCanceladas(){"), j = html.indexOf("function subscribeAll(){");
  assert.ok(i > 0 && j > i, "no se encontró el bloque de listas");
  const opened = [];
  const q = (name, filtros = []) => ({
    where(f, op, v) { return q(name, filtros.concat(`${f} ${op} ${v}`)); },
    onSnapshot() { opened.push(name + (filtros.length ? " [" + filtros.join(", ") + "]" : "")); return () => opened.push("cierra " + name); }
  });
  const S = { me, uid: "U1", isOwner: !!extra.isOwner, members: extra.members || {}, db: { collection: n => q(n) } };
  const ctx = { S, console, render: () => {}, esBot: () => !!extra.bot,
    leadsPropios: () => !S.isOwner && !extra.bot && ["socio", "admin"].includes(S.me && S.me.role),
    distCancelDe: () => extra.dist || "" };
  vm.runInNewContext(html.slice(i, j), ctx);
  return { ctx, opened };
}

test("canceladas, listas e invitaciones: mismas consultas y mismos permisos que antes", () => {
  let r = abridoresReales({ role: "admin" }, { isOwner: true });
  assert.equal(r.ctx.llaveCanceladas(), "todas"); assert.equal(r.ctx.modoListasLeads(), "compartido"); assert.equal(r.ctx.modoInvitaciones(), "todas");
  r.ctx.abrirCanceladas("todas"); r.ctx.abrirListasLeads("compartido"); r.ctx.abrirInvitaciones("todas");
  assert.deepEqual(r.opened, ["ventascanceladas [mal_credito != true]", "portallists", "hcredito", "invites"]);

  r = abridoresReales({ role: "admin" }, { dist: "UD" });   // director con listas propias
  assert.equal(r.ctx.llaveCanceladas(), "dist|UD"); assert.equal(r.ctx.modoListasLeads(), "propio"); assert.equal(r.ctx.modoInvitaciones(), "todas");
  r.ctx.abrirCanceladas("dist|UD"); r.ctx.abrirListasLeads("propio");
  assert.deepEqual(r.opened, ["members/UD/ventascanceladas [mal_credito != true]", "members/U1/hcredito", "members/U1/portallists", "members/U1/perfil"]);

  r = abridoresReales({ role: "socio", tipo: "Socio distribuidor" }, { dist: "U1" });
  assert.equal(r.ctx.modoInvitaciones(), "propias"); r.ctx.abrirInvitaciones("propias");
  assert.deepEqual(r.opened, ["invites [invitedBy == U1]"]);

  r = abridoresReales({ role: "tele" });                     // telemarketer del programa
  assert.equal(r.ctx.llaveCanceladas(), "todas"); assert.equal(r.ctx.modoListasLeads(), "compartido"); assert.equal(r.ctx.modoInvitaciones(), "");
  r = abridoresReales({ role: "tele", lider: true }); assert.equal(r.ctx.modoInvitaciones(), "todas");
  r = abridoresReales({ role: "tele", upline: "UD" });        // telemarketer de un distribuidor
  assert.equal(r.ctx.modoListasLeads(), "");
  assert.equal(r.ctx.llaveCanceladas(), "");
  r = abridoresReales({ role: "socio", tipo: "Emprendedor" }, { dist: "" });
  assert.equal(r.ctx.modoInvitaciones(), "");
  r = abridoresReales({ role: "bot" }, { bot: true });
  assert.equal(r.ctx.llaveCanceladas(), "todas"); assert.equal(r.ctx.modoListasLeads(), "compartido"); assert.equal(r.ctx.modoInvitaciones(), "todas");
});

test("render sincroniza las escuchas después de validar la pantalla y todas se cierran al cerrar sesión", () => {
  assert.ok(/lzCerrada/.test(html.slice(html.indexOf("function teardown()"), html.indexOf("function teardown()") + 300)));
  assert.ok(/Lecturas\.quiere\(c\), lzAbrir, lzCerrada, Lecturas\.disponibles\(c\)/.test(html));
  for (const viejo of ["asegurarCanceladas", "asegurarListasLeads", "subInvites"]) assert.ok(!html.includes(viejo), viejo + " ya no debe existir");
});

test("jugar.html: no se reintenta con cuota excedida ni se relee el juego si solo falló el programa", () => {
  const js = fs.readFileSync(path.join(root, "juego.js"), "utf8");
  const k = js.indexOf("const leer = async c =>");
  const f = js.slice(k, js.indexOf("const demo = code ===", k));
  assert.ok(/resource-exhausted\|permission-denied/.test(f), "debe cortar los reintentos con cuota excedida");
  assert.ok(/if \(!jd\)\{/.test(f), "no debe releer juegos/{código} en cada reintento");
});
