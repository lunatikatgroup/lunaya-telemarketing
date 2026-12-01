const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const src = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const start = src.indexOf("function addDays");
const end = src.indexOf("/* ===== /PERIODO ===== */");
assert.ok(start > 0 && end > start, "no se encontró el bloque PERIODO en index.html");
const ctx = {};
vm.runInNewContext(src.slice(start, end), ctx);

/* OJDO-59: el socio ve el pendiente de la quincena restando los pagos semanales que Dirección ya marcó. */

test("pagosOkDe suma solo los pagos ok del socio cuyo desde cae en el periodo (datos de prueba)", () => {
  // Datos de prueba, no son cifras reales de un distribuidor.
  // Semana 16–22: Dirección marcó $200 como pagado. Semana 23–30: aún no hay pago.
  // Un pago de otro socio y un aviso sin confirmar (ok:false) no entran.
  const pagos = {
    "u1_2026-11-16_2026-11-22": {payer:"u1", ok:true,  monto:200, desde:"2026-11-16", hasta:"2026-11-22"},
    "u1_2026-11-23_2026-11-29": {payer:"u1", ok:false, monto:150, desde:"2026-11-23", hasta:"2026-11-29"},
    "u2_2026-11-16_2026-11-22": {payer:"u2", ok:true,  monto:80,  desde:"2026-11-16", hasta:"2026-11-22"},
    "u1_2026-11-01_2026-11-07": {payer:"u1", ok:true,  monto:50,  desde:"2026-11-01", hasta:"2026-11-07"}
  };
  assert.equal(typeof ctx.pagosOkDe, "function");
  assert.equal(ctx.pagosOkDe(pagos, "u1", "2026-11-16", "2026-11-30"), 200); // quincena 16–30: solo la semana ya marcada
  assert.equal(ctx.pagosOkDe(pagos, "u1", "2026-11-16", "2026-11-22"), 200); // esa semana
  assert.equal(ctx.pagosOkDe(pagos, "u1", "2026-11-23", "2026-11-30"), 0);   // la otra semana: el aviso no está ok
  assert.equal(ctx.pagosOkDe(pagos, "u1", "2026-11-01", "2026-11-15"), 50);
  assert.equal(ctx.pagosOkDe(pagos, "u2", "2026-11-16", "2026-11-30"), 80);
  assert.equal(ctx.pagosOkDe({}, "u1", "2026-11-16", "2026-11-30"), 0);
});

test("pendienteSocioRes resta lo ya registrado y deja el pendiente de la quincena (datos de prueba)", () => {
  // Datos de prueba: en la quincena el socio debe $350 (semana 1 = $200, semana 2 = $150).
  // Dirección ya marcó los $200 de la primera semana. Arriba debe decir Pendiente por pagar $150.
  const nada = ctx.pendienteSocioRes(0, 0);
  assert.equal(nada.tipo, "nada");
  assert.equal(nada.pend, 0);

  const sinPagar = ctx.pendienteSocioRes(350, 0);
  assert.equal(sinPagar.tipo, "pendiente");
  assert.equal(sinPagar.tot, 350);
  assert.equal(sinPagar.pag, 0);
  assert.equal(sinPagar.pend, 350);
  assert.equal(sinPagar.lab, "Pendiente por pagar");

  const parcial = ctx.pendienteSocioRes(350, 200);
  assert.equal(parcial.tipo, "parcial");
  assert.equal(parcial.tot, 350);
  assert.equal(parcial.pag, 200);
  assert.equal(parcial.pend, 150);
  assert.equal(parcial.favor, 0);
  assert.equal(parcial.lab, "Pendiente por pagar");

  const cubierto = ctx.pendienteSocioRes(350, 350);
  assert.equal(cubierto.tipo, "pagado");
  assert.equal(cubierto.pend, 0);
  assert.equal(cubierto.pag, 350);
  assert.equal(cubierto.lab, "Pago registrado");

  const deMas = ctx.pendienteSocioRes(350, 360);
  assert.equal(deMas.tipo, "pagado");
  assert.equal(deMas.pend, 0);
  assert.equal(deMas.favor, 10);
});
