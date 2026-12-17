const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const D = require("../detalle-tele.js");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const mod = fs.readFileSync(path.join(__dirname, "../detalle-tele.js"), "utf8");

const CARLY = { role: "tele", lider: true, upline: "" };
const KATERINE = { role: "admin", isOwner: true };
const ANDRES = { role: "admin" };
const TELE = { role: "tele", lider: false, upline: "" };
const DIST = { role: "socio", tipo: "Socio distribuidor" };
const EMP = { role: "socio", tipo: "Emprendedor" };

const AHORA = Date.UTC(2026, 11, 17, 20);
const RG = [Date.UTC(2026, 11, 1), Date.UTC(2026, 11, 16)];
const EN = Date.UTC(2026, 11, 4, 18);
const FUERA = Date.UTC(2026, 10, 2, 18);

function cita(extra) {
  return Object.assign({
    teleId: "gloris",
    socioId: "socio",
    status: "agendada",
    tipoVisita: "venta",
    sale: false,
    amount: 0,
    when: EN,
    createdAt: EN,
    _priv: true,
    client: "Cliente"
  }, extra);
}

test("Carly, Katerine y Andrés ven el detalle; una telemarketer normal no", () => {
  assert.equal(D.veDetalleCitas(CARLY), true);
  assert.equal(D.veNominaPrograma(CARLY), true);
  assert.equal(D.veDetalleCitas(KATERINE), true);
  assert.equal(D.veNominaPrograma(KATERINE), true);
  assert.equal(D.veDetalleCitas(ANDRES), true);
  assert.equal(D.veNominaPrograma(ANDRES), true);
  assert.equal(D.veDetalleCitas(TELE), false);
  assert.equal(D.veNominaPrograma(TELE), false);
  assert.equal(D.veDetalleCitas(EMP), false);
  assert.equal(D.veNominaPrograma(EMP), false);
});

test("un distribuidor no ve porcentajes ni desglose de nómina, aunque sea asistente o líder", () => {
  const casos = [
    DIST,
    Object.assign({}, DIST, { asistente: true }),
    Object.assign({}, DIST, { lider: true }),
    Object.assign({}, DIST, { isOwner: true, asistente: true, lider: true })
  ];
  casos.forEach(p => {
    assert.equal(D.esDistribuidor(p), true);
    assert.equal(D.veNominaPrograma(p), false);
    assert.equal(D.veDetalleCitas(p), false);
  });
});

test("la asistente que no es distribuidora sigue viendo la nómina, no el movimiento de citas", () => {
  const arisbel = { role: "tele", asistente: true, upline: "" };
  assert.equal(D.veNominaPrograma(arisbel), true);
  assert.equal(D.veDetalleCitas(arisbel), false);
});

test("el detalle de Gloris trae el nombre y el movimiento, y respeta el periodo", () => {
  const appts = {
    prog: cita({ client: "Ana Programada", when: Date.UTC(2026, 11, 20), createdAt: EN, status: "agendada" }),
    demo: cita({ client: "Bea Demo", status: "hecha", when: EN }),
    apr: cita({ client: "Celia Aprobada", status: "hecha", sale: true, saleStatus: "aprobada", amount: 1500, when: EN }),
    pend: cita({ client: "Dora Pendiente", status: "hecha", sale: true, saleStatus: "pendiente", amount: 800, when: EN }),
    canc: cita({ client: "Eva Cancelada", status: "cancelada", createdAt: EN, when: FUERA }),
    serv: cita({ client: "Fabi Servicio", tipoVisita: "servicio", status: "hecha", when: EN }),
    fuera: cita({ client: "Gia Fuera", createdAt: FUERA, when: FUERA, sale: true, saleStatus: "aprobada", amount: 99 }),
    otra: cita({ teleId: "otra", client: "No es de Gloris", when: EN, createdAt: EN })
  };
  const rows = D.citasDeTele(appts, "gloris", RG, "periodo", AHORA, {
    distId: a => a.socioId === "socio" ? "dist-kat" : a.socioId
  });
  const por = Object.fromEntries(rows.map(r => [r.nombre, r]));
  assert.equal(por["Ana Programada"].clave, "programada");
  assert.equal(por["Ana Programada"].movimiento, "Programada");
  assert.equal(por["Bea Demo"].clave, "demo");
  assert.equal(por["Celia Aprobada"].clave, "venta_aprobada");
  assert.equal(por["Celia Aprobada"].amount, 1500);
  assert.equal(por["Dora Pendiente"].clave, "venta_pendiente");
  assert.equal(por["Eva Cancelada"].clave, "cancelada");
  assert.equal(por["Fabi Servicio"].clave, "servicio_hecho");
  assert.equal(por["Gia Fuera"], undefined);
  assert.equal(rows.some(r => r.nombre === "No es de Gloris"), false);
  rows.forEach(r => assert.equal(r.distId, "dist-kat"));
});

test("el filtro de un día separa citas sacadas y citas de ese día", () => {
  const dia = [EN, EN + 864e5];
  const appts = {
    sacada: cita({ client: "Sacada hoy", createdAt: EN + 3600e3, when: EN + 5 * 864e5, status: "agendada" }),
    deldia: cita({ client: "Es hoy", createdAt: FUERA, when: EN + 7200e3, status: "hecha" })
  };
  const sacadas = D.citasDeTele(appts, "gloris", dia, "sacada", AHORA).map(r => r.nombre);
  const delDia = D.citasDeTele(appts, "gloris", dia, "cita", AHORA).map(r => r.nombre);
  assert.deepEqual(sacadas, ["Sacada hoy"]);
  assert.deepEqual(delDia, ["Es hoy"]);
});

test("una venta aprobada de otro día entra al periodo si el corte dice que cuenta", () => {
  const appts = {
    vieja: cita({
      client: "Aprobada en la quincena",
      createdAt: FUERA,
      when: FUERA,
      status: "hecha",
      sale: true,
      saleStatus: "aprobada",
      amount: 400
    })
  };
  const no = D.citasDeTele(appts, "gloris", RG, "periodo", AHORA, { enCorte: () => false });
  const si = D.citasDeTele(appts, "gloris", RG, "periodo", AHORA, { enCorte: () => true });
  assert.equal(no.length, 0);
  assert.equal(si[0].nombre, "Aprobada en la quincena");
  assert.equal(si[0].clave, "venta_aprobada");
});

test("el desglose de quincena agrupa por distribución y no recalcula la comisión", () => {
  const grupos = D.agruparNomina([
    { distId: "kat", distNombre: "Lunatikat Group", cliente: "Celia", estado: "aprobada", amount: 1500, comision: 7.5 },
    { distId: "andres", distNombre: "Distribución de Andrés", cliente: "Dora", estado: "aprobada", amount: 800, comision: 99 },
    { distId: "kat", distNombre: "Lunatikat Group", cliente: "Eva", socio: "Rebeca", emprendedor: true, estado: "en verificación", amount: 200, comision: 0 }
  ]);
  assert.equal(grupos.length, 2);
  assert.equal(grupos[0].dist, "Lunatikat Group");
  assert.deepEqual(grupos[0].filas.map(f => f.cliente), ["Celia", "Eva"]);
  assert.equal(grupos[0].aprobadas, 1);
  assert.equal(grupos[0].vol, 1500);
  assert.equal(grupos[0].comision, 7.5);
  assert.equal(grupos[1].dist, "Distribución de Andrés");
  assert.equal(grupos[1].comision, 99);
  assert.equal(grupos[0].filas[1].emprendedor, true);
});

test("el módulo no lee Firestore", () => {
  assert.doesNotMatch(mod, /firestore|S\.db|\.collection\(|onSnapshot/);
});

function cuerpo(nombre) {
  const start = html.indexOf("function " + nombre);
  assert.ok(start >= 0, "no está " + nombre);
  const rest = html.slice(start + 1);
  const salto = rest.search(/\nfunction |\nconst /);
  assert.ok(salto > 0, "sin cierre " + nombre);
  return html.slice(start, start + 1 + salto);
}

test("las vistas nuevas no piden lecturas extra y la fórmula de la comisión sigue siendo comBase × %", () => {
  ["clientesTeleHtml", "openClientesTele", "htmlDesgloseNomina", "nombreTeleBtn"].forEach(n => {
    const b = cuerpo(n);
    assert.doesNotMatch(b, /S\.db|\.collection\(|onSnapshot/);
  });
  assert.match(cuerpo("htmlDesgloseNomina"), /comBase\(a\) \* pct \/ 100/);
  assert.match(html, /const comBase = a => sinCom\(a\) \? 0 : \(\+a\.amount\|\|0\);/);
  assert.match(html, /comision:own\+lead, total:sueldoEf\+own\+lead/);
  assert.match(html, /return \{sueldo: base \* frac, dias, total, frac, sinRep\}/);
});

test("Carly entra al detalle desde Mi equipo y la barra no gana pestañas", () => {
  assert.match(html, /<script src="detalle-tele\.js/);
  assert.match(html, /evalTable\(teles, true, true\)/);
  assert.match(html, /data-telecli/);
  assert.match(html, /Clientes y distribución/);
  assert.match(html, /paga esta distribución/);
  assert.match(html, /\[\["hoy","Hoy"\],\["registrar","Registrar"\],\["citas","Citas"\],\["juego","Leads"\],\["ranking","Ranking"\],\["pagos","Pagos"\],\["lider","Mi equipo"\]\]/);
  const tabs = cuerpo("tabsFor");
  assert.doesNotMatch(tabs, /Detalle|Quincena/);
});

test("el distribuidor no recibe el desglose del programa", () => {
  const pagos = cuerpo("viewPagosDist");
  assert.match(pagos, /comCard\(null, S\.uid\)/);
  assert.doesNotMatch(pagos, /nominaTeleCard|htmlDesgloseNomina|nominaCard\(/);
  const com = cuerpo("comCard");
  assert.match(com, /if \(!up && isDist\(\)\) return "";/);
  const card = cuerpo("nominaTeleCard");
  assert.match(card, /if \(isDist\(\)\) return "";/);
  assert.match(card, /veNominaPrograma\(personaVista\(\)\)/);
  const doc = cuerpo("nominaDoc");
  assert.match(doc, /if \(isDist\(\)\) return;/);
});
