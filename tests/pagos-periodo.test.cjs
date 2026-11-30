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

const { addDays, addMonths, mondayOf, periodBounds: _bounds, sumaMonto, sumaGar, totalGeneralApartar, deudasKatResumen, cuadreNominaRes } = ctx;
const periodBounds = (p, t) => Array.from(_bounds(p, t), String);

test("la semana es lunes a domingo (lunes de 30 nov 2026 es el mismo día)", () => {
  assert.equal(mondayOf("2026-11-30"), "2026-11-30"); // lunes
  assert.equal(mondayOf("2026-12-02"), "2026-11-30"); // miércoles
  assert.equal(mondayOf("2026-11-29"), "2026-11-23"); // domingo
});

test("esta semana y semana anterior (lunes a domingo)", () => {
  assert.deepStrictEqual(periodBounds("semana", "2026-11-30"), ["2026-11-30", "2026-12-07"]);
  assert.deepStrictEqual(periodBounds("semant", "2026-11-30"), ["2026-11-23", "2026-11-30"]);
  assert.deepStrictEqual(periodBounds("semana", "2026-12-02"), ["2026-11-30", "2026-12-07"]);
});

test("quincena: días 1–15 y 16–fin de mes (fin exclusivo)", () => {
  assert.deepStrictEqual(periodBounds("quin", "2026-11-15"), ["2026-11-01", "2026-11-16"]);
  assert.deepStrictEqual(periodBounds("quin", "2026-11-16"), ["2026-11-16", "2026-12-01"]);
  assert.deepStrictEqual(periodBounds("quin", "2026-11-30"), ["2026-11-16", "2026-12-01"]);
  assert.deepStrictEqual(periodBounds("quin", "2026-11-01"), ["2026-11-01", "2026-11-16"]);
});

test("quincena anterior", () => {
  assert.deepStrictEqual(periodBounds("quinant", "2026-11-30"), ["2026-11-01", "2026-11-16"]);
  assert.deepStrictEqual(periodBounds("quinant", "2026-11-10"), ["2026-10-16", "2026-11-01"]);
  assert.deepStrictEqual(periodBounds("quinant", "2026-11-16"), ["2026-11-01", "2026-11-16"]);
});

test("mes, mes anterior y todo", () => {
  assert.deepStrictEqual(periodBounds("mes", "2026-11-30"), ["2026-11-01", "2026-12-01"]);
  assert.deepStrictEqual(periodBounds("mesant", "2026-11-30"), ["2026-10-01", "2026-11-01"]);
  assert.deepStrictEqual(periodBounds("todo", "2026-11-30"), ["2026-01-01", "2026-12-01"]);
});

test("febrero (28 días) y una semana concreta w:a:b", () => {
  assert.deepStrictEqual(periodBounds("quin", "2026-02-20"), ["2026-02-16", "2026-03-01"]);
  assert.deepStrictEqual(periodBounds("quinant", "2026-03-05"), ["2026-02-16", "2026-03-01"]);
  assert.deepStrictEqual(periodBounds("w:2026-11-16:2026-11-22", "2026-11-30"), ["2026-11-16", "2026-11-23"]);
});

test("addDays y addMonths no rompen el mes", () => {
  assert.equal(addDays("2026-11-30", 1), "2026-12-01");
  assert.equal(addMonths("2026-11-01", 1), "2026-12-01");
  assert.equal(addMonths("2026-01-01", -1), "2025-12-01");
});

test("suma de montos de una lista (Total a pagar)", () => {
  const rows = [{ m: 146.26 }, { m: 0 }, { m: 10.5 }];
  assert.equal(sumaMonto(rows), 156.76);
  assert.equal(sumaMonto([]), 0);
  assert.equal(sumaMonto(null), 0);
});

test("suma del garantizado (porcentaje de cada sueldo cobrado)", () => {
  const gar = [{ cobra: 200 }, { cobra: 100 }, { cobra: 0 }];
  assert.equal(sumaGar(gar, 48), 144);
  assert.equal(sumaGar([{ cobra: 200 }], 48), 96);
});

test("Total general a apartar = telemarketing + garantizado + citas que te pasaron", () => {
  assert.equal(totalGeneralApartar(146.26, 96, 85.89), 328.15);
  assert.equal(totalGeneralApartar(146.26, 96, 85.89), totalGeneralApartar(146.26, 96, 85.89));
  assert.equal(totalGeneralApartar(0, 0, 0), 0);
  // redondeo a centavos
  assert.equal(totalGeneralApartar(10.005, 10.005, 0), 20.01);
});

test("el total general coincide con la tarjeta Total a apartar (misma suma)", () => {
  const totTm = 146.26, gar = 96, totPas = 85.89;
  const tot = totTm + gar + totPas;
  assert.equal(totalGeneralApartar(totTm, gar, totPas), Math.round(tot * 100) / 100);
});


test("Falta por pagar es la suma de lo que falta cada uno, no el neto (un pago de más no tapa la deuda de otro)", () => {
  // Caso de la quincena 16–30 nov: el card de arriba hacía total − pagado = 825.81,
  // pero Kevin 322.76 + Byron 534.25 (cuando el pase iba en el cuadre) = 857.01; la diferencia 31.20 era un saldo a favor de otro.
  const oldNet = (filas) => {
    const tot = filas.reduce((t,x)=>t+x.deuda,0), pag = filas.reduce((t,x)=>t+x.pagado,0);
    return Math.round(Math.max(0, tot-pag)*100)/100;
  };
  const filas = [
    {deuda:613.24, pagado:290.48}, // Kevin, falta 322.76
    {deuda:534.25, pagado:0},      // Byron (antes, con la cita adentro)
    {deuda:240.14, pagado:271.34}  // otro: $31.20 de más
  ];
  assert.equal(oldNet(filas.map(x => ({...x}))), 825.81);
  const R = deudasKatResumen(filas.map(x => ({nomina:x.deuda, pase:0, pagado:x.pagado})));
  assert.equal(R.falta, 857.01);
  assert.equal(R.favor, 31.20);
  assert.equal(R.det[0].falta, 322.76);
  assert.equal(R.det[1].falta, 534.25);
  assert.equal(R.det[2].falta, 0);
  assert.equal(R.det[2].favor, 31.20);
});

test("el cuadre de la nómina no incluye la comisión personal por cita; el total de la ficha sí las suma", () => {
  // Byron, quincena 16–30 nov: $405.80 para la nómina + $128.45 para Katerine = $534.25
  const R = deudasKatResumen([
    {nomina:405.80, pase:128.45, pagado:0}, // Byron
    {nomina:613.24, pase:0, pagado:290.48}  // Kevin
  ]);
  assert.equal(R.det[0].nomina, 405.8);
  assert.equal(R.det[0].pase, 128.45);
  assert.equal(R.det[0].total, 534.25);
  assert.equal(R.totN, 1019.04);      // 405.80+613.24, sin el 128.45
  assert.equal(R.totPase, 128.45);
  assert.equal(R.falta, 728.56);      // 405.80+322.76; el 128.45 no entra a Falta por pagar
  assert.equal(R.det[0].faltaPase, 128.45);
  assert.equal(R.pagNom, 290.48);
});

test("un pago único se aplica primero a la nómina y lo que sobra a la comisión por cita", () => {
  // Si Byron paga los 534.25 de un solo pago (como se marcaba antes, las dos partes juntas)
  const R = deudasKatResumen([{nomina:405.80, pase:128.45, pagado:534.25}]);
  assert.equal(R.pagNom, 405.8);
  assert.equal(R.pagPase, 128.45);
  assert.equal(R.falta, 0);
  assert.equal(R.det[0].faltaPase, 0);
  assert.equal(R.favor, 0);
  // si paga de más, el resto es saldo a favor y no reduce la falta de otros
  const R2 = deudasKatResumen([
    {nomina:405.80, pase:128.45, pagado:565.45}, // +31.20
    {nomina:322.76, pase:0, pagado:0}
  ]);
  assert.equal(R2.favor, 31.20);
  assert.equal(R2.falta, 322.76);
});

test("si los aportes no cubren la nómina, falta por poner Katerine y Andrés; si sobran, queda a favor", () => {
  const falta = cuadreNominaRes(1000, 1234.56);
  assert.equal(falta.tipo, "falta");
  assert.equal(falta.lab, "Falta por poner Katerine y Andrés");
  assert.equal(falta.monto, 234.56);
  const sobra = cuadreNominaRes(1500, 1234.56);
  assert.equal(sobra.tipo, "sobra");
  assert.equal(sobra.lab, "Sobra · a favor");
  assert.equal(sobra.monto, 265.44);
  const cuadra = cuadreNominaRes(1234.56, 1234.56);
  assert.equal(cuadra.tipo, "cuadra");
  assert.equal(cuadra.monto, 0);
  // el resultado usa solo nómina (aportes vs sueldo+comisiones), nunca un ingreso personal
  const aportesNomina = 405.80, nomina = 500, citaPersonal = 128.45;
  const R = cuadreNominaRes(aportesNomina, nomina);
  assert.equal(R.monto, 94.2);
  assert.equal(R.tipo, "falta");
  assert.notEqual(cuadreNominaRes(aportesNomina + citaPersonal, nomina).monto, R.monto);
});
