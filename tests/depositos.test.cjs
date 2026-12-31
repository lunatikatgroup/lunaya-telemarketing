const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const D = require("../depositos.js");

test("el CSV y el JSON arman el depósito y no duplican la cuenta", () => {
  const csv = "cliente,cuenta,telefono,monto,fecha,emprendedor,notas\nAna Ejemplo,10000001,619-555-0101,250.5,2026-11-01,Rebeca,inicial\nAna Otra,10000001,(619) 555-0199,$80,11/2/2026,Rebeca,ajuste\n";
  const out = D.filas(csv);
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].cliente, "Ana Otra");
  assert.equal(out.rows[0].telefono, "6195550199");
  assert.equal(out.rows[0].monto, 80);
  assert.equal(out.rows[0].fecha, "2026-11-02");
  assert.equal(out.rows[0].emprendedor, "Rebeca");
  const json = D.filas(JSON.stringify([{ cliente: "Luis Ejemplo", cuenta: "10000002", telefono: "6195550102", monto: 40, fecha_venta: "2026-10-01", emprendedor: "María", notas: "" }]));
  assert.equal(json.rows[0].fecha, "2026-10-01");
  assert.equal(json.rows[0].cuenta, "10000002");
});

test("las notas entre comillas no corren el monto", () => {
  const csv = 'cliente,cuenta,telefono,monto,fecha,emprendedor,notas\nAna Ejemplo,10000001,619-555-0101,250.50,2026-11-01,Rebeca,"inicial, en efectivo"\n';
  const out = D.filas(csv);
  assert.equal(out.rows[0].monto, 250.5);
  assert.equal(out.rows[0].fecha, "2026-11-01");
  assert.equal(out.rows[0].emprendedor, "Rebeca");
  assert.equal(out.rows[0].notas, "inicial, en efectivo");
});

test("una fila sin cuenta no entra", () => {
  const out = D.filas("cliente,cuenta,telefono,monto,fecha,emprendedor,notas\nSin cuenta,,6195550101,10,2026-11-01,Rebeca,\n");
  assert.equal(out.rows.length, 0);
  assert.equal(out.warnings.length, 1);
});

test("un depósito viejo sin abonos deja el monto como saldo y cero abonado", () => {
  const viejo = { cliente: "Ana Ejemplo", cuenta: "10000001", monto: 2900, estado: "pendiente" };
  const r = D.resumen(viejo);
  assert.equal(r.original, 2900);
  assert.equal(r.abonado, 0);
  assert.equal(r.saldo, 2900);
  assert.equal(r.pagado, false);
  assert.deepEqual(D.abonosDe(viejo), []);
});

test("dos abonos bajan el saldo y el mensual sugiere el mismo día del mes siguiente", () => {
  let doc = { cliente: "Cliente Ejemplo", cuenta: "10000009", monto: 2900, estado: "pendiente", frecuencia: "mensual", proximaFecha: "2026-12-19", abonoAcordado: 200 };
  doc = D.agregarAbono(doc, { fecha: "2026-12-01", monto: 150, nota: "primer abono" });
  assert.equal(D.totalAbonado(doc), 150);
  assert.equal(D.saldoPendiente(doc), 2750);
  assert.equal(doc.estado, "pendiente");
  doc = D.agregarAbono(doc, { fecha: "2026-12-19", monto: 200, nota: "segundo abono" });
  assert.equal(D.totalAbonado(doc), 350);
  assert.equal(D.saldoPendiente(doc), 2550);
  assert.equal(D.sugerirProxima("2026-12-19", "mensual"), "2027-01-19");
  const r = D.resumen(doc);
  assert.equal(r.original, 2900);
  assert.equal(r.abonado, 350);
  assert.equal(r.saldo, 2550);
});

test("editar o quitar un abono recalcula el saldo y puede reabrir un depósito liquidado", () => {
  let doc = { monto: 400, estado: "pendiente" };
  doc = D.agregarAbono(doc, { fecha: "2026-12-10", monto: 150 });
  doc = D.agregarAbono(doc, { fecha: "2026-12-19", monto: 250 });
  assert.equal(D.saldoPendiente(doc), 0);
  assert.equal(doc.estado, "pagado");
  doc = D.editarAbono(doc, 1, { fecha: "2026-12-19", monto: 200, nota: "ajuste" });
  assert.equal(D.saldoPendiente(doc), 50);
  assert.equal(doc.estado, "pendiente");
  doc = D.quitarAbono(doc, 0);
  assert.equal(D.totalAbonado(doc), 200);
  assert.equal(D.saldoPendiente(doc), 200);
  assert.equal(D.abonosDe(doc)[0].nota, "ajuste");
});

test("si el saldo llega a cero o menos queda liquidado", () => {
  let doc = { monto: 100, estado: "pendiente" };
  doc = D.agregarAbono(doc, { fecha: "2026-12-19", monto: 100 });
  assert.equal(D.saldoPendiente(doc), 0);
  assert.equal(D.liquidado(doc), true);
  doc = D.agregarAbono({ monto: 80, estado: "pendiente" }, { fecha: "2026-12-19", monto: 90 });
  assert.ok(D.saldoPendiente(doc) < 0);
  assert.equal(doc.estado, "pagado");
});

test("la agenda agrupa vencidos, hoy, próximos y sin fecha", () => {
  const hoy = "2026-12-19";
  assert.equal(D.grupoAgenda("2026-12-10", hoy), "vencido");
  assert.equal(D.grupoAgenda("2026-12-19", hoy), "hoy");
  assert.equal(D.grupoAgenda("2026-12-26", hoy), "proximo");
  assert.equal(D.grupoAgenda("", hoy), "sinfecha");
  assert.equal(D.sugerirProxima("2026-12-19", "semanal"), "2026-12-26");
  assert.equal(D.sugerirProxima("2026-12-19", "quincenal"), "2027-01-02");
  assert.equal(D.addMonths("2026-01-31", 1), "2026-02-28");
});

test("el código fuente no deja clientes de ejemplo hardcodeados", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "depositos.js"), "utf8");
  assert.equal(/Silvia Castro/i.test(src), false);
  assert.equal(src.includes("2900"), false);
});

function cargarVista(depositos, filtros) {
  const src = fs.readFileSync(path.join(__dirname, "..", "depositos.js"), "utf8");
  const ctx = {
    S: { isOwner: true, me: { role: "admin" }, depositos, f: filtros || {}, uid: "kat" },
    window: {},
    console,
    esc: v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
    money: n => "$" + (Math.round((n || 0) * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
    today: () => "2026-12-19",
    esBot: () => false
  };
  ctx.window = ctx;
  vm.runInNewContext(src, ctx);
  return ctx;
}

test("la lista y la agenda muestran original, abonado, pendiente y el próximo pago", () => {
  const depositos = {
    "10000009": {
      cliente: "Cliente Ejemplo", cuenta: "10000009", telefono: "6195550109", monto: 2900,
      fecha: "2026-11-01", emprendedor: "Rebeca", estado: "pendiente", notas: "",
      frecuencia: "mensual", proximaFecha: "2026-12-19", abonoAcordado: 200,
      abonos: [{ fecha: "2026-12-01", monto: 150, nota: "primer abono" }, { fecha: "2026-12-19", monto: 200, nota: "segundo abono" }]
    },
    "10000008": { cliente: "Sin abonos", cuenta: "10000008", telefono: "", monto: 500, fecha: "", emprendedor: "", estado: "pendiente", notas: "" }
  };
  const lista = cargarVista(depositos, { depVista: "lista" });
  const htmlLista = lista.viewDepositos();
  assert.match(htmlLista, /Original/);
  assert.match(htmlLista, /Abonado/);
  assert.match(htmlLista, /Pendiente/);
  assert.match(htmlLista, /\$2,900/);
  assert.match(htmlLista, /\$350/);
  assert.match(htmlLista, /\$2,550/);
  assert.match(htmlLista, /Registrar abono/);
  assert.match(htmlLista, /Agenda/);
  assert.match(htmlLista, /\$500/);
  const liquidado = cargarVista({
    "10000009": Object.assign({}, depositos["10000009"], { estado: "pagado", abonos: [{ fecha: "2026-12-01", monto: 150 }, { fecha: "2026-12-19", monto: 2750 }] })
  }, { depVista: "lista", depEst: "pagado" });
  const htmlPagado = liquidado.viewDepositos();
  assert.match(htmlPagado, /Liquidado/);
  assert.match(htmlPagado, /Ya no queda saldo por cobrar/);
  assert.equal(htmlPagado.includes("Próximo pago:"), false);
  const agenda = cargarVista(depositos, { depVista: "agenda" });
  const htmlAgenda = agenda.viewDepositos();
  assert.match(htmlAgenda, /Hoy/);
  assert.match(htmlAgenda, /Sin fecha/);
  assert.match(htmlAgenda, /Paga hoy/);
  assert.match(htmlAgenda, /Próximo pago: 19\/12\/2026/);
});

test("Depósitos pendientes sigue dentro de Pagos, sin pestaña nueva ni otra escucha", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const escuchas = html.match(/collection\("depositospendientes"\)\.onSnapshot/g) || [];
  assert.equal(escuchas.length, 1);
  assert.equal(html.includes('["depositos","Depósitos pendientes"]'), false);
  assert.match(html, /data-pagsec="depositos"/);
  const rules = fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8");
  assert.match(rules, /match \/depositospendientes\/\{id\}/);
  assert.match(rules, /function depStaff\(\) \{ return isAdmin\(\) \|\| isBot\(\); \}/);
  assert.match(rules, /'abonos' in request.resource.data/);
});
