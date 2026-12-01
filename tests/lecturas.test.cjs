const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const L = require("../lecturas.js");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

/* ---------- Qué se escucha en cada pantalla ---------- */
const VISTAS = ["hoy", "registrar", "citas", "grupo", "pagos", "cobros", "equipo", "lider", "ranking", "kag", "juego", "inv", "cobra", "reclut", "trans"];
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
  return { abiertas, log, abridores: { presencia: abrir("presencia"), inventario: abrir("inventario") } };
}

test("recorrer las pestañas abre cada escucha al entrar y la cierra al salir; repetir render no duplica", () => {
  const f = fakeDb(); const lz = L.crear(); const cerradas = [];
  const ir = (view, ctx) => { for (let i = 0; i < 25; i++) lz.sync(L.quiere({ ...ctx, view }), f.abridores, k => cerradas.push(k)); };
  const tele = { role: "tele" };
  ir("hoy", tele);       assert.deepEqual(f.abiertas, {});
  ir("registrar", tele); assert.equal(f.abiertas.presencia, 1);
  ir("citas", tele);     assert.equal(f.abiertas.presencia, 1, "de Registrar a Citas sigue la misma escucha");
  ir("ranking", tele);   assert.equal(f.abiertas.presencia, 0); assert.deepEqual(cerradas, ["presencia"]);
  ir("registrar", tele); assert.equal(f.abiertas.presencia, 1);
  lz.cerrarTodo(k => cerradas.push(k)); assert.equal(f.abiertas.presencia, 0);
  assert.deepEqual(Object.keys(lz.abiertos), []);
  assert.deepEqual(f.log, ["abre presencia", "cierra presencia", "abre presencia", "cierra presencia"]);

  const f2 = fakeDb(); const lz2 = L.crear(); const dueña = { role: "admin", isOwner: true, veInventario: true };
  for (const v of ["hoy", "inv", "inv", "pagos", "inv"]) lz2.sync(L.quiere({ ...dueña, view: v }), f2.abridores);
  assert.deepEqual(f2.log, ["abre inventario", "cierra inventario", "abre inventario"]);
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
    subPagosDist: () => opened.push("pagosdist(subPagosDist)"), subInvites: () => {}, asegurarCanceladas: () => opened.push("canceladas(asegurar)"),
    asegurarListasLeads: () => opened.push("listas-leads(asegurar)"), esEmp: () => false, migrarGrupos: () => {}, heredarAgendas: () => {}, marcarPresencia: () => opened.push("marcarPresencia")
  };
  vm.runInNewContext(html.slice(i, j) + "\nsubscribeAll();", ctx);
  return opened;
}

test("al entrar ya no se abren presencia ni inventario; lo demás queda igual", () => {
  const casos = {
    tele: abrirAlEntrar({ role: "tele" }),
    socio: abrirAlEntrar({ role: "socio", tipo: "Socio distribuidor" }),
    admin: abrirAlEntrar({ role: "admin" }),
    dueña: abrirAlEntrar({ role: "admin" }, { isOwner: true, inv: true })
  };
  for (const [k, lista] of Object.entries(casos)) {
    assert.ok(!lista.some(x => x.startsWith("presencia")), k + " no debe abrir presencia al entrar");
    assert.ok(!lista.some(x => x.startsWith("inventario")), k + " no debe abrir inventario al entrar");
    for (const base of ["members", "appts", "calllog[date>=2026-11-01]", "doc:config/main", "pagosdist(subPagosDist)", "canceladas(asegurar)", "listas-leads(asegurar)"])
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
  /* Huella del bloque PERIODO (cuadre, nómina, deudas) tomada de main 3bc97e4. Si cambia, este PR tocó los números. */
  const a = html.indexOf("function addDays"), b = html.indexOf("/* ===== /PERIODO ===== */");
  assert.ok(a > 0 && b > a);
  const h = require("crypto").createHash("sha256").update(html.slice(a, b)).digest("hex");
  assert.equal(h, HUELLA_PERIODO);
});
const HUELLA_PERIODO = "df28f63f009bc738e90fc84ec807e0849c37df870dd20ea3e2aa2f59c37f3b8d";
