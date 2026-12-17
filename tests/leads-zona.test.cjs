const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const LZ = require("../leads-zona.js");

const root = path.join(__dirname, "..");
const juego = fs.readFileSync(path.join(root, "juego.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const zonaSrc = fs.readFileSync(path.join(root, "leads-zona.js"), "utf8");

const DIA = 864e5;
const juegos = {
  BR: { anuncio: true, socioId: "kat", ref: "Raspa Bronx" },
  BR2: { anuncio: true, socioId: "kat", ref: "Ruleta Bronx" },
  SD: { anuncio: true, socioId: "kat", ref: "Meta San Diego" },
  OT: { anuncio: true, socioId: "sebas", ref: "San Diego de Sebastián" },
  C4: { kind: "cliente", socioId: "kat", ref: "Rosa 4 en 14" }
};
const leads = {
  n1: { kind: "jugador", code: "BR", name: "Ana Pérez", tel: "7185550101", at: 100 * DIA, status: "nuevo", socioId: "kat" },
  c1: { kind: "jugador", code: "BR", name: "Luis Gómez", tel: "7185550102", at: 90 * DIA, status: "llamado", intentos: [{ r: "nc", at: 91 * DIA }], notes: "volvió <b>a sonar", socioId: "kat" },
  a1: { kind: "jugador", code: "SD", name: "Marta Díaz", tel: "6195550103", at: 80 * DIA, status: "llamado", socioId: "kat" },
  v1: { kind: "jugador", code: "BR2", name: "Rosa Venta", tel: "7185550104", at: 70 * DIA, status: "cita", apptId: "ap2", socioId: "kat" },
  y1: { kind: "jugador", code: "SD", name: "Cliente Viejo", tel: "6195550105", at: 50 * DIA, status: "nuevo", socioId: "kat" },
  p1: { kind: "jugador", code: "SD", name: "Pedro Seguimiento", tel: "6195550106", at: 40 * DIA, status: "llamado", intentos: [{ r: "ok", at: 41 * DIA }], socioId: "kat" },
  x1: { kind: "jugador", code: "OT", name: "Lead Ajeno", tel: "6195550199", at: 120 * DIA, status: "nuevo", socioId: "sebas" },
  r1: { kind: "jugador", code: "C4", name: "Referida Rosa", tel: "6195550188", at: 110 * DIA, status: "nuevo", socioId: "kat" },
  h1: { kind: "hoja", code: "BR", name: "Hoja No", tel: "7185550177", at: 105 * DIA, status: "nuevo", socioId: "kat" }
};
const appts = {
  ap1: { phone: "(619) 555-0103", status: "agendada", createdAt: 81 * DIA, when: 82 * DIA },
  ap2: { phone: "7185550104", status: "hecha", sale: true, saleStatus: "aprobada", amount: 4200, createdAt: 71 * DIA, when: 72 * DIA },
  apOld: { phone: "6195550105", status: "hecha", sale: true, saleStatus: "aprobada", amount: 9000, createdAt: 10 * DIA, when: 10 * DIA },
  serv: { phone: "6195550103", tipoVisita: "servicio", status: "agendada", createdAt: 200 * DIA, when: 200 * DIA }
};

function vista(extra) {
  return LZ.armar({ leads, appts, juegos, uid: "kat", ...extra });
}
const ids = r => r.lista.map(x => x.id);

test("la zona sale del nombre del anuncio y no confunde Chula Vista con Vista", () => {
  assert.equal(LZ.normalizar("Raspa Bronx"), "Nueva York");
  assert.equal(LZ.normalizar("Meta · Nueva York"), "Nueva York");
  assert.equal(LZ.normalizar("New York Queens"), "Nueva York");
  assert.equal(LZ.normalizar("Anuncio San Diego"), "San Diego");
  assert.equal(LZ.normalizar("Chula Vista centro"), "Chula Vista");
  assert.equal(LZ.normalizar("Solo Vista"), "Vista");
  assert.equal(LZ.normalizar("vista previa del juego"), "");
  assert.equal(LZ.normalizar("Ruleta navidad"), "");
});

test("agrupa por campaña y por zona, y una zona junta sus campañas", () => {
  const v = vista();
  const bronx = v.grupos.find(g => g.etiqueta === "Nueva York");
  const sd = v.grupos.find(g => g.etiqueta === "San Diego");
  assert.ok(bronx);
  assert.deepEqual(bronx.campañas.map(c => c.code).sort(), ["BR", "BR2"]);
  assert.equal(bronx.n, 3);
  assert.equal(bronx.chip, "z:Nueva York");
  assert.equal(sd.campañas.length, 1);
  assert.equal(sd.chip, "z:San Diego");
  assert.equal(sd.n, 3);
  assert.equal(v.grupos.some(g => /Sebastián|Ajeno/.test(g.etiqueta)), false);
  const deZona = vista({ camp: "z:Nueva York" });
  assert.deepEqual(ids(deZona), ["n1", "c1", "v1"]);
  assert.equal(deZona.titulo, "Nueva York");
  const deCamp = vista({ camp: "BR" });
  assert.deepEqual(ids(deCamp), ["n1", "c1"]);
  assert.equal(deCamp.titulo, "Raspa Bronx");
});

test("la zona guardada en el anuncio manda sobre el nombre del link", () => {
  const r = LZ.armar({
    uid: "kat",
    juegos: { N: { anuncio: true, socioId: "kat", ref: "Navidad" } },
    anuncios: { a: { code: "N", zona: "Queens" } },
    leads: { l: { kind: "jugador", code: "N", name: "Iris Queens", tel: "3475550100", at: 10, status: "nuevo" } },
    appts: {}
  });
  assert.equal(r.campanas[0].zona, "Nueva York");
  assert.equal(r.lista[0].zona, "Nueva York");
  assert.equal(r.lista[0].campana, "Navidad");
  assert.equal(r.lista[0].llego, 10);
});

test("entran los que ya se llamaron, con su fecha de llegada y su estado de ahora", () => {
  const v = vista();
  const luis = v.filas.find(x => x.id === "c1");
  assert.ok(luis, "el lead llamado tiene que seguir en la lista");
  assert.equal(luis.llego, 90 * DIA);
  assert.equal(luis.zona, "Nueva York");
  assert.equal(luis.campana, "Raspa Bronx");
  assert.equal(luis.respondio, false);
  assert.equal(luis.respondioTxt, "No respondió");
  assert.equal(luis.cita, false);
  assert.equal(luis.demo, false);
  assert.equal(luis.venta, false);
  assert.equal(luis.nota, "volvió <b>a sonar");
  const pedro = v.filas.find(x => x.id === "p1");
  assert.equal(pedro.respondio, true);
  assert.equal(pedro.respondioTxt, "Sí respondió");
  assert.equal(pedro.cita, false);
  assert.equal(pedro.llego, 40 * DIA);
  const marta = v.filas.find(x => x.id === "a1");
  assert.equal(marta.respondio, true);
  assert.equal(marta.cita, true);
  assert.equal(marta.citaTxt, "Sí se sacó cita");
  assert.equal(marta.demo, false);
  assert.equal(marta.venta, false);
  const rosa = v.filas.find(x => x.id === "v1");
  assert.equal(rosa.demo, true);
  assert.equal(rosa.demoTxt, "Sí hubo demostración");
  assert.equal(rosa.venta, true);
  assert.equal(rosa.ventaTxt, "Sí se vendió");
  assert.equal(rosa.monto, 4200);
  const viejo = v.filas.find(x => x.id === "y1");
  assert.equal(viejo.yaCliente, true);
  assert.equal(viejo.venta, false);
  const cancelada = LZ.movimiento({ status: "llamado" }, { status: "cancelada", sale: false });
  assert.equal(cancelada.citaTxt, "La cita se canceló");
  assert.equal(cancelada.venta, false);
  const ventaCanc = LZ.movimiento({ status: "cita" }, { status: "hecha", sale: true, saleStatus: "cancelada", amount: 100 });
  assert.equal(ventaCanc.ventaTxt, "La venta se canceló");
  assert.equal(ventaCanc.monto, 0);
  assert.equal(ventaCanc.demo, true);
  assert.equal(LZ.estadoDe({ status: "llamado" }, { sale: true, saleStatus: "cancelada" }, false).texto, "Venta cancelada");
  assert.equal(LZ.estadoDe({ status: "nuevo" }, { status: "hecha", sale: false }, false).texto, "Demostración hecha");
  assert.equal(LZ.estadoDe({ status: "nuevo" }, { status: "cancelada" }, false).texto, "Cita cancelada");
  assert.equal(LZ.citaDe({ tel: "6195550103", at: 80 * DIA }, { s: { phone: "6195550103", tipoVisita: "servicio", status: "agendada", createdAt: 200 * DIA } }), null);
});

test("los conteos de todos, pendientes, con cita y ventas salen de la misma lista", () => {
  const todo = vista();
  assert.equal(todo.total, 6);
  assert.equal(todo.cuentas.todos, 6);
  assert.equal(todo.cuentas.pendiente, 4);
  assert.equal(todo.cuentas.otro, 0);
  assert.ok(ids(vista({ cubo: "pendiente" })).includes("y1"), "ya es cliente y sin cita sigue en Pendientes");
  assert.ok(ids(vista({ cubo: "pendiente" })).includes("c1"));
  assert.ok(ids(vista({ cubo: "pendiente" })).includes("p1"));
  assert.equal(ids(vista({ cubo: "pendiente" })).includes("v1"), false);
  assert.equal(todo.cuentas.cita, 1);
  assert.equal(todo.cuentas.venta, 1);
  const bronx = vista({ camp: "z:Nueva York" });
  assert.deepEqual(bronx.cuentas, { todos: 3, pendiente: 2, cita: 0, venta: 1, otro: 0 });
  assert.deepEqual(bronx.resumen, { leads: 3, citas: 1, citasCanceladas: 0, demos: 1, ventas: 1, canceladas: 0, monto: 4200 });
  assert.deepEqual(ids(vista({ camp: "z:Nueva York", cubo: "pendiente" })), ["n1", "c1"]);
  assert.deepEqual(ids(vista({ camp: "SD", cubo: "cita" })), ["a1"]);
  assert.deepEqual(ids(vista({ cubo: "venta" })), ["v1"]);
  assert.deepEqual(ids(vista({ cubo: "todos" })).length, 6);
});

test("el alcance no mezcla campañas ni leads de otro distribuidor", () => {
  const v = vista();
  assert.equal(v.filas.some(x => x.nombre === "Lead Ajeno" || x.code === "OT"), false);
  assert.equal(v.filas.some(x => x.nombre === "Referida Rosa" || x.code === "C4"), false);
  assert.equal(v.filas.some(x => x.nombre === "Hoja No"), false);
  const mezclado = LZ.armar({
    uid: "kat",
    ads: Object.entries(juegos),
    leads, appts, juegos
  });
  assert.deepEqual(mezclado.campanas.map(c => c.code).sort(), ["BR", "BR2", "SD"]);
  assert.equal(mezclado.filas.some(x => x.code === "OT"), false);
  const sebas = LZ.armar({ leads, appts, juegos, uid: "sebas" });
  assert.deepEqual(sebas.lista.map(x => x.nombre), ["Lead Ajeno"]);
  assert.equal(sebas.filas.some(x => x.code !== "OT"), false);
});

test("armar no lee Firestore aunque le pasen una base", () => {
  assert.equal(LZ.lecturasExtra(), 0);
  assert.doesNotMatch(zonaSrc, /onSnapshot|\.collection\(|firebase|firestore|S\.db|\.get\(/);
  let lecturas = 0;
  const db = new Proxy({}, { get() { lecturas++; return () => { lecturas++; }; } });
  const o = new Proxy({ leads, appts, juegos, uid: "kat", db, firestore: db }, {
    get(t, k) {
      if (k === "db" || k === "firestore") lecturas++;
      return t[k];
    }
  });
  const r = LZ.armar(o);
  assert.equal(r.total, 6);
  assert.equal(lecturas, 0);
});

test("la tarjeta vive dentro de Leads de Meta, sin pestaña nueva y sin lecturas", () => {
  const fn = juego.slice(juego.indexOf("function leadsZonaCard"), juego.indexOf("/* ===== /LEADS ZONA ===== */"));
  assert.match(fn, /S\.leads/);
  assert.match(fn, /S\.appts/);
  assert.doesNotMatch(fn, /S\.db|\.collection\(|onSnapshot|\.get\(/);
  assert.match(juego, /if \(zonaOn\) return cabeza \+ subTabs \+ leadsZonaCard\(adsMeta, fs\)/);
  assert.match(juego, /data-metasub="zona"/);
  assert.match(juego, /Por zona/);
  assert.match(html, /<script src="leads-zona\.js\?v=\d+"><\/script>\s*<script src="juego\.js/);
  assert.match(html, /\["juego","Leads"\]/);
  assert.doesNotMatch(html, /\["zona"|data-view="zona"/);
  const bind = juego.slice(juego.indexOf('document.querySelectorAll("[data-metasub]")'), juego.indexOf('document.querySelectorAll("[data-adt]")'));
  assert.match(bind, /S\.f\.metaSub/);
  assert.match(bind, /S\.f\.adCamp/);
  assert.doesNotMatch(bind, /S\.db|\.collection\(|onSnapshot|\.get\(/);
  assert.equal(LZ.nombreHtml(true, "BR", "Raspa <Bronx>", s => String(s).replace(/</g, "&lt;")).includes("data-adcamp"), false);
  assert.match(LZ.nombreHtml(false, "BR", "Raspa Bronx", s => s), /data-adcamp="BR"/);
});

test("la tarjeta lista fecha, estado, conteo y filtros, y no muestra comisiones", () => {
  const fn = juego.slice(juego.indexOf("function leadsZonaCard"), juego.indexOf("/* ===== /LEADS ZONA ===== */"));
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const box = {
    window: { LeadsZona: LZ },
    S: { f: { adCamp: "z:Nueva York", metaSub: "zona" }, leads, appts, juegos, anuncios: {} },
    money: n => "$" + n,
    role: () => "admin",
    esc, fmt: t => "F:" + t, telFmt: t => "T:" + t
  };
  vm.runInNewContext(fn + "\nthis.html = leadsZonaCard(null, 'kat');", box);
  const h = box.html;
  assert.match(h, /id="ad-leads"/);
  assert.match(h, /Por zona/);
  assert.match(h, /data-adcamp="z:Nueva York"/);
  assert.match(h, /Ana Pérez/);
  assert.match(h, /Luis Gómez/);
  assert.match(h, /Rosa Venta/);
  assert.match(h, /Nueva York · Raspa Bronx/);
  assert.match(h, /No respondió/);
  assert.match(h, /Sí respondió/);
  assert.match(h, /Sí se sacó cita/);
  assert.match(h, /No se sacó cita/);
  assert.match(h, /Sí hubo demostración/);
  assert.match(h, /No hubo demostración/);
  assert.match(h, /Sí se vendió/);
  assert.match(h, /No se vendió/);
  assert.match(h, new RegExp("F:" + (100 * DIA)));
  assert.match(h, new RegExp("F:" + (90 * DIA)));
  assert.match(h, /T:7185550102/);
  assert.match(h, /volvió &lt;b&gt;a sonar/);
  assert.doesNotMatch(h, /volvió <b>a sonar/);
  assert.match(h, /Leads que llegaron/);
  assert.match(h, /id="ad-resumen"/);
  assert.match(h, /Resumen · Nueva York/);
  assert.match(h, /<b>1<\/b><span>Citas<\/span>/);
  assert.match(h, /<b>1<\/b><span>Demostraciones<\/span>/);
  assert.match(h, /<b>1<\/b><span>Ventas<\/span><small>\$4200/);
  assert.ok(h.indexOf("Leads que llegaron") < h.indexOf('data-lead="'), "el conteo va arriba de la lista");
  assert.ok(h.indexOf('id="ad-resumen"') > h.lastIndexOf('data-lead="'), "el resumen va al final");
  assert.match(h, /data-lead="c1"/);
  assert.doesNotMatch(h, /Lead Ajeno|Referida Rosa|Hoja No/);
  assert.doesNotMatch(h, /2%|1%|comisión/i);

  box.S.f = { adCamp: "z:San Diego", metaSub: "zona" };
  vm.runInNewContext(fn + "\nthis.html = leadsZonaCard(null, 'kat');", box);
  assert.match(box.html, /Marta Díaz/);
  assert.match(box.html, /Sí se sacó cita/);
  assert.match(box.html, /Pedro Seguimiento/);
  assert.match(box.html, /Cliente Viejo/);
  assert.match(box.html, /Resumen · San Diego/);
  assert.match(box.html, /<b>3<\/b><span>Leads que llegaron<\/span>/);
  assert.match(box.html, /<b>1<\/b><span>Citas<\/span>/);
  assert.match(box.html, /<b>0<\/b><span>Demostraciones<\/span>/);
  assert.match(box.html, /<b>0<\/b><span>Ventas<\/span>/);
  assert.doesNotMatch(box.html, /Ana Pérez|Rosa Venta/);
  assert.doesNotMatch(box.html, /2%|1%|comisión/i);
  assert.match(box.html, /data-lead="y1"/);
  assert.match(box.html, /⚠️ Ya es cliente/);
  assert.match(box.html, /data-adcubo="pendiente"/);
  assert.match(box.html, /se puede agendar/);

  box.S.f = { adCamp: "z:Nueva York", metaSub: "zona", adCubo: "pendiente" };
  vm.runInNewContext(fn + "\nthis.html = leadsZonaCard(null, 'kat');", box);
  assert.match(box.html, /Ana Pérez/);
  assert.match(box.html, /Luis Gómez/);
  assert.match(box.html, /data-lead="c1"/);
  assert.match(box.html, /No contesta/);
  assert.doesNotMatch(box.html, /Rosa Venta/);
});

test("un Ya se llamó sin cita sigue en Por llamar, con o sin marca de Ya es cliente", () => {
  const josefina = {
    kind: "jugador", code: "BR", name: "Josefina Estrella", tel: "3475550161", at: 200,
    status: "llamado", socioId: "kat", volver: "2026-12-19",
    intentos: [{ r: "ok", at: 180 }],
    notes: "viernes xq mañana tiene el día ocupado (Gloris)\n⚠️ Ya es cliente · cuenta 2417275425594056 · NEW YORK · según base v15"
  };
  const sinNota = {
    kind: "jugador", code: "BR", name: "Ana Sin Marca", tel: "7185550188", at: 80 * DIA,
    status: "llamado", socioId: "kat", intentos: [{ r: "ok", at: 81 * DIA }], notes: "volver el viernes"
  };
  const cita = { kind: "jugador", code: "BR", name: "Ya Cita", tel: "7185550100", status: "cita", apptId: "apx", socioId: "kat" };
  const no = { kind: "jugador", code: "BR", name: "No quiere", tel: "7185550109", status: "no_interesa", socioId: "kat" };
  const ap = {
    vieja: { phone: "7185550188", sale: true, saleStatus: "aprobada", status: "hecha", cuenta: "2417275425594056", city: "NEW YORK", tipoVisita: "", createdAt: 10 * DIA, when: 10 * DIA }
  };
  for (const lead of [josefina, sinNota]) {
    assert.equal(LZ.pasaFiltro(lead, "nuevo"), false, lead.name + " no cabe en Nuevos");
    assert.equal(LZ.pasaFiltro(lead, "seguimiento"), true, lead.name + " pasa a Seguimiento");
    assert.equal(LZ.pasaFiltro(lead, "llamar"), true);
    assert.equal(LZ.pasaFiltro(lead, "llamado"), true);
    assert.equal(LZ.pasaFiltro(lead, "pendiente"), true);
    const seg = LZ.seguimientoTele(lead, ap);
    assert.equal(seg.pendiente, true);
    assert.equal(seg.enNuevos, false);
    assert.equal(seg.enSeguimiento, true);
    assert.equal(seg.yaSeLlamo, true);
    assert.equal(seg.yaCliente, true);
    assert.equal(seg.editable, true);
    assert.equal(seg.asignable, true);
    assert.equal(LZ.estadoDe(lead, null, true).cubo, "pendiente");
    assert.equal(LZ.estadoDe(lead, null, true).clave, "llamado");
  }
  assert.equal(LZ.marcaYaCliente(josefina, {}).enNota, true);
  assert.equal(LZ.avisoCliente(sinNota.tel, ap, "").cuenta, "2417275425594056");
  assert.equal(LZ.avisoCliente(sinNota.tel, ap, "").lugar, "NEW YORK");
  assert.equal(LZ.pasaFiltro(cita, "llamar"), false);
  assert.equal(LZ.pasaFiltro(cita, "seguimiento"), false);
  assert.equal(LZ.pasaFiltro(no, "llamar"), false);
  assert.equal(LZ.pasaFiltro(no, "seguimiento"), false);
  assert.equal(LZ.pasaFiltro({ status: "llamado", apptId: "apx" }, "seguimiento"), false);
  assert.equal(LZ.seguimientoTele(no, {}).asignable, false);
  assert.equal(LZ.seguimientoTele(no, {}).enSeguimiento, false);
  assert.equal(LZ.seguimientoTele(cita, {}).asignable, false);
  assert.equal(LZ.seguimientoTele(cita, {}).enSeguimiento, false);

  const r = LZ.armar({
    uid: "kat",
    juegos,
    leads: { jo: josefina, sn: sinNota, ci: cita, no, n1: leads.n1 },
    appts: ap,
    cubo: "pendiente"
  });
  assert.deepEqual(r.lista.map(x => x.id).sort(), ["jo", "n1", "sn"]);
  assert.equal(r.lista.find(x => x.id === "jo").yaCliente, true);
  assert.equal(r.lista.find(x => x.id === "sn").yaCliente, true);
  assert.equal(r.lista.every(x => x.cubo === "pendiente"), true);

  const hoy = "2026-12-17";
  const filas = [
    { name: "futuro", status: "llamado", volver: "2026-12-19", at: 8 },
    { name: "nuevo", status: "nuevo", at: 9 },
    { name: "atrasado", status: "llamado", volver: "2026-12-16", at: 1 },
    { name: "sin fecha", status: "llamado", at: 7 }
  ].sort((a, b) => LZ.ordenPorLlamar(a, b, hoy));
  assert.deepEqual(filas.map(x => x.name), ["atrasado", "nuevo", "sin fecha", "futuro"]);
});

test("Nuevos y Seguimiento parten la lista sin mezclarlos, y lo vencido sube en Seguimiento", () => {
  const nuevo = { status: "nuevo", at: 9 };
  const sinEstado = { at: 3 };
  const llamado = { status: "llamado", at: 4 };
  const noContesta = { status: "no_contesta", intentos: [{ r: "nc", at: 2 }] };
  const cita = { status: "cita", apptId: "apx" };
  const no = { status: "no_interesa" };
  assert.equal(LZ.pasaFiltro(nuevo, "nuevo"), true);
  assert.equal(LZ.pasaFiltro(nuevo, "seguimiento"), false);
  assert.equal(LZ.pasaFiltro(sinEstado, "nuevo"), true);
  assert.equal(LZ.pasaFiltro(sinEstado, "seguimiento"), false);
  assert.equal(LZ.pasaFiltro(llamado, "nuevo"), false);
  assert.equal(LZ.pasaFiltro(llamado, "seguimiento"), true);
  assert.equal(LZ.pasaFiltro(noContesta, "nuevo"), false);
  assert.equal(LZ.pasaFiltro(noContesta, "seguimiento"), true);
  assert.equal(LZ.seguimientoTele(nuevo, {}).enNuevos, true);
  assert.equal(LZ.seguimientoTele(nuevo, {}).enSeguimiento, false);
  assert.equal(LZ.seguimientoTele(llamado, {}).enNuevos, false);
  assert.equal(LZ.seguimientoTele(llamado, {}).enSeguimiento, true);
  for (const lead of [nuevo, sinEstado, llamado, noContesta, cita, no]) {
    const enNuevos = LZ.pasaFiltro(lead, "nuevo");
    const enSeg = LZ.pasaFiltro(lead, "seguimiento");
    assert.equal(enNuevos && enSeg, false, "un lead no puede estar en las dos");
    assert.equal(LZ.pasaFiltro(lead, "llamar"), enNuevos || enSeg);
    assert.equal(LZ.pasaFiltro(lead, "todos"), true);
  }
  const hoy = "2026-12-17";
  const soloSeg = [
    { name: "futuro", status: "llamado", volver: "2026-12-19", at: 8 },
    { name: "hoy", status: "llamado", volver: hoy, at: 2 },
    { name: "atrasado", status: "llamado", volver: "2026-12-16", at: 1 },
    { name: "sin fecha", status: "llamado", at: 7 },
    { name: "nuevo", status: "nuevo", at: 99 }
  ].filter(l => LZ.pasaFiltro(l, "seguimiento")).sort((a, b) => LZ.ordenPorLlamar(a, b, hoy));
  assert.deepEqual(soloSeg.map(x => x.name), ["atrasado", "hoy", "sin fecha", "futuro"]);
  const pendientes = LZ.armar({
    uid: "kat", juegos, appts, cubo: "pendiente",
    leads: {
      n: { kind: "jugador", code: "BR", name: "Nueva", tel: "7185550101", at: 9, status: "nuevo", socioId: "kat" },
      s: { kind: "jugador", code: "BR", name: "Llamada", tel: "7185550102", at: 8, status: "llamado", socioId: "kat" }
    }
  });
  assert.deepEqual(pendientes.lista.map(x => x.id).sort(), ["n", "s"]);
});

test("Leads abre en Nuevos, Seguimiento es un chip ahí mismo y el formulario sigue pudiendo agendar", () => {
  const areas = juego.slice(juego.indexOf("function viewLeadsAreas"), juego.indexOf("function viewLeadsMeta"));
  const vista = juego.slice(juego.indexOf("function viewLeadsMeta"), juego.indexOf("function bindJuego()"));
  const abierto = juego.slice(juego.indexOf("function openLead"), juego.indexOf("function openCampana"));
  const chips = vista.slice(vista.indexOf('[["nuevo","Nuevos"]'), vista.indexOf('].map(([k,l])=>`<button class="chip ${f===k?"on":""}" data-lf='));
  assert.match(vista, /S\.f\.lead === "llamar" \|\| !S\.f\.lead\) \? "nuevo"/);
  assert.match(chips, /\["nuevo","Nuevos"\],\["seguimiento","Seguimiento"\],\["cita","Con cita"\],\["no_interesa","No le interesa"\],\["todos","Todos"\]/);
  assert.match(vista, /data-lf="/);
  assert.match(vista, /pasaK\(x, k\)/);
  assert.match(vista, /Ya se llamó/);
  assert.match(vista, /pasaFiltro/);
  assert.match(vista, /data-metasub="zona"/);
  assert.match(vista, /Por zona/);
  assert.match(vista, /g\.items\.length\?"open"/);
  assert.match(vista, /en seguimiento/);
  assert.doesNotMatch(vista, /g\.nuevos\?"open"/);
  assert.doesNotMatch(chips, /Por llamar|Ya se llamó/);
  assert.match(vista, /id="lq"/);
  assert.match(areas, /card\("cancel"/);
  assert.match(areas, /Nuevos/);
  assert.match(areas, /Seguimiento/);
  assert.match(areas, /en seguimiento/);
  assert.match(abierto, /id="ld-st"/);
  assert.match(abierto, /id="ld-volver"/);
  assert.match(abierto, /id="ld-cita"/);
  assert.match(abierto, /Agendar cita/);
  assert.match(abierto, /volver/);
  assert.match(abierto, /Pasó a Seguimiento/);
  assert.doesNotMatch(abierto, /S\.f\.lead = "llamar"/);
  assert.match(juego, /data-lead=/);
  assert.match(html, /\["juego","Leads"\]/);
  assert.doesNotMatch(html, /\["zona"|data-view="zona"|\["pendientes"|\["seguimiento"|data-view="seguimiento"/);
  assert.match(zonaSrc, /function pasaFiltro/);
  assert.match(zonaSrc, /f === "seguimiento"/);
  assert.doesNotMatch(zonaSrc, /onSnapshot|\.collection\(|firebase|firestore|S\.db|\.get\(/);
});
