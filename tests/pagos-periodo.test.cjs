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

const { addDays, addMonths, mondayOf, periodBounds: _bounds, sumaMonto, sumaGar, totalGeneralApartar, deudasKatResumen, cuadreNominaRes, cuadreDirRes, repartoPctDir, r2n, baseGarantizado, sueldoCuadreDirDe, deudasVistaSocio } = ctx;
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

test("un % especial (pctDir, ej. 15%) se parte: el % de telemarketing a la nómina y el resto aparte", () => {
  // Rebeca Gutiérrez, venta $686, Byron, telemarketer Mary: Dirección puso 15%.
  // Byron, como distribuidor, aporta 5% al programa. 15% de 686 = 102.90; 5% = 34.30; 10% = 68.60.
  const r = repartoPctDir(15, 5, true);
  assert.equal(r.tmPct, 5);
  assert.equal(r.restPct, 10);
  assert.equal(r2n(686 * r.tmPct/100), 34.3);
  assert.equal(r2n(686 * r.restPct/100), 68.6);
  assert.equal(r2n(686 * 15/100), 102.9);
  // si no es cita de telemarketing, todo el % va aparte
  const r0 = repartoPctDir(15, 5, false);
  assert.equal(r0.tmPct, 0); assert.equal(r0.restPct, 15);
  // si el % especial es menor que el de telemarketing, todo va a la nómina
  const r3 = repartoPctDir(3, 5, true);
  assert.equal(r3.tmPct, 3); assert.equal(r3.restPct, 0);
  const rZ = repartoPctDir(0, 5, true);
  assert.equal(rZ.tmPct, 0); assert.equal(rZ.restPct, 0);
});

test("en la ficha de Byron, el 15% de Rebeca ya no entra entero a la nómina", () => {
  // Antes (PR #35): Comisión de citas 15% = 102.90 se sumaba a telemarketing 302.90 → nómina 405.80; aparte solo 128.45.
  const antes = deudasKatResumen([{nomina:405.80, pase:128.45, pagado:0}]);
  assert.equal(antes.det[0].nomina, 405.8);
  assert.equal(antes.det[0].pase, 128.45);
  assert.equal(antes.det[0].total, 534.25);
  // Después: de los 102.90, 34.30 van a nómina (5%) y 68.60 a aparte (10%). El total de Byron no cambia.
  const tm = 302.90, restEsp = 68.60, pase = 128.45;
  const despues = deudasKatResumen([{nomina:r2n(tm + 34.30), pase:r2n(pase + restEsp), pagado:0}]);
  assert.equal(despues.det[0].nomina, 337.2);
  assert.equal(despues.det[0].pase, 197.05);
  assert.equal(despues.det[0].total, 534.25);
  assert.equal(despues.falta, 337.2);       // Falta de la nómina, sin los 197.05
  assert.equal(despues.det[0].faltaPase, 197.05);
  assert.equal(despues.totN, 337.2);
  assert.equal(despues.totPase, 197.05);
});

test("cuadre de Dirección: comisiones primero (socios + Katerine + Andrés), garantizado aparte, falta a la mitad", () => {
  // Socios aportan 1000; Katerine 30; Andrés 20. A pagar: 200 de comisiones a las telemarketers + 900 de garantizado.
  const R = cuadreDirRes(1000, 30, 20, 200, 900);
  assert.equal(R.rec, 1050);       // 1000+30+20
  assert.equal(R.comPagar, 200);    // lo que se le paga a ellas (2% o 3%), no el 5% de los socios
  assert.equal(R.gar, 900);
  assert.equal(R.totPagar, 1100);   // comisiones + garantizado
  assert.equal(R.tipo, "falta");
  assert.equal(R.monto, 50);
  assert.equal(R.ponK, 25);
  assert.equal(R.ponA, 25);
  // el 5% recibido de socios no es, por sí solo, el total a pagar
  assert.notEqual(R.rec, R.comPagar);
});

test("cuadre de Dirección: si sobra, queda a favor y nadie pone de más", () => {
  const R = cuadreDirRes(2000, 40, 20, 300, 800);
  assert.equal(R.rec, 2060);
  assert.equal(R.totPagar, 1100);
  assert.equal(R.tipo, "sobra");
  assert.equal(R.lab, "Sobra · a favor");
  assert.equal(R.monto, 960);
  assert.equal(R.ponK, 0);
  assert.equal(R.ponA, 0);
});

test("cuadre de Dirección: si empata, cuadra; un centavo impar se parte sin perderse", () => {
  const ok = cuadreDirRes(100, 20, 10, 80, 50);
  assert.equal(ok.rec, 130);
  assert.equal(ok.totPagar, 130);
  assert.equal(ok.tipo, "cuadra");
  assert.equal(ok.monto, 0);
  const impar = cuadreDirRes(0, 0, 0, 0, 0.03);
  assert.equal(impar.tipo, "falta");
  assert.equal(impar.monto, 0.03);
  assert.equal(impar.ponK + impar.ponA, 0.03);
});

test("en el cuadre de Dirección el garantizado se paga completo aunque no cumplan la meta, solo si está asignado", () => {
  // Plan general 200 si el sueldo está vacío; 0 o no asignado no suma.
  assert.equal(baseGarantizado({sueldo:""}, 200), 200);
  assert.equal(baseGarantizado({}, 200), 200);
  assert.equal(baseGarantizado({sueldo:0}, 200), 0);
  assert.equal(baseGarantizado({sueldo:"0"}, 200), 0);
  assert.equal(baseGarantizado({sueldo:250}, 200), 250);
  // Sin asignar: 0, aunque el cálculo de días dé 100 y no hayan cumplido la meta.
  assert.equal(sueldoCuadreDirDe(0, 100, undefined), 0);
  // Con asignado: se paga el sueldo calculado, sin recortarlo por la meta.
  assert.equal(sueldoCuadreDirDe(200, 100, undefined), 100);
  assert.equal(sueldoCuadreDirDe(200, 0, undefined), 0);
  // El ajuste manual de la quincena manda.
  assert.equal(sueldoCuadreDirDe(200, 100, 180), 180);
  assert.equal(sueldoCuadreDirDe(0, 100, 180), 0);
});

test("el 15% de Rebeca alimenta el cuadre nuevo sin doble conteo, y el socio sigue viendo el 15% entero", () => {
  // Venta de Rebeca Gutiérrez $686, pctDir 15, Byron aporta 5% de telemarketing.
  const rp = repartoPctDir(15, 5, true);
  const tmParte = r2n(686 * rp.tmPct/100);    // 34.30 entra a la nómina / recolectado
  const restParte = r2n(686 * rp.restPct/100); // 68.60 va aparte, no entra al cuadre
  assert.equal(tmParte, 34.3);
  assert.equal(restParte, 68.6);
  assert.equal(r2n(tmParte + restParte), 102.9);

  // Caja de Byron (lo que ven Katerine y Andrés en «Lo que te deben»):
  const tmOtras = 302.90, pase = 128.45;
  const caja = deudasKatResumen([{nomina:r2n(tmOtras + tmParte), pase:r2n(pase + restParte), pagado:0}]);
  assert.equal(caja.det[0].nomina, 337.2);
  assert.equal(caja.det[0].pase, 197.05);
  assert.equal(caja.det[0].total, 534.25);

  // El cuadre de Dirección recolecta solo el 5% de esta venta, no el 15% ni dos veces.
  const ingD = r2n(tmOtras + tmParte); // 337.20
  assert.equal(ingD, 337.2);
  const malDoble = r2n(ingD + tmParte); // si se sumara otra vez el 5%
  const malEntero = r2n(tmOtras + 102.90); // si entrara el 15% completo (como antes)
  assert.equal(malDoble, 371.5);
  assert.equal(malEntero, 405.8);
  const R = cuadreDirRes(ingD, 0, 0, 100, 200);
  assert.equal(R.rec, 337.2);          // no 371.50 ni 405.80
  assert.notEqual(R.rec, malDoble);
  assert.notEqual(R.rec, malEntero);
  assert.equal(r2n(R.rec + restParte), 405.8); // el 10% queda fuera del recolectado

  // El panel del socio reagrupa las dos partes en una sola «Comisión de citas» al 15%.
  const items = [
    {to:"K", tipo:"tm", m:337.2, rows:[
      {id:"otras", a:{}, pct:5, m:302.9},
      {id:"rebeca", a:{pctDir:15, amount:686}, pct:5, m:34.3}
    ]},
    {to:"K", tipo:"esp", m:68.6, rows:[
      {id:"rebeca", a:{pctDir:15, amount:686}, pct:10, m:68.6}
    ]},
    {to:"K", tipo:"pase", m:128.45, rows:[{id:"pase1", a:{}, pct:5, m:128.45}]}
  ];
  const v = deudasVistaSocio(items);
  const tm = v.find(x => x.tipo==="tm");
  const esp = v.find(x => x.tipo==="esp");
  const pas = v.find(x => x.tipo==="pase");
  assert.equal(tm.m, 302.9);
  assert.equal(esp.m, 102.9);
  assert.equal(esp.rows.length, 1);
  assert.equal(esp.rows[0].id, "rebeca");
  assert.equal(esp.rows[0].pct, 15);
  assert.equal(esp.rows[0].m, 102.9);
  assert.equal(pas.m, 128.45);
  assert.equal(r2n(tm.m + esp.m + pas.m), 534.25);
  // no muta los datos del cuadre
  assert.equal(items[0].m, 337.2);
  assert.equal(items[0].rows.length, 2);
});

test("varios abonos de la misma semana se suman; un pago viejo de la semana sigue contando", () => {
  const pagos = {
    "u1_2026-12-14_2026-12-20": {payer:"u1", ok:true, monto:50, desde:"2026-12-14", hasta:"2026-12-20"},
    "u1_2026-12-14_2026-12-20_a1": {payer:"u1", ok:true, monto:200, desde:"2026-12-14", hasta:"2026-12-20", abono:true, nota:"Zelle"},
    "u1_2026-12-14_2026-12-20_a2": {payer:"u1", ok:true, monto:150, desde:"2026-12-14", hasta:"2026-12-20", abono:true},
    "u1_2026-12-14_2026-12-20_bad": {payer:"u1", ok:false, monto:999, desde:"2026-12-14", hasta:"2026-12-20", abono:true}
  };
  assert.equal(ctx.pagosOkDe(pagos, "u1", "2026-12-14", "2026-12-20"), 400);
  const R = deudasKatResumen([{nomina:400, pase:0, pagado:ctx.pagosOkDe(pagos, "u1", "2026-12-14", "2026-12-20")}]);
  assert.equal(R.det[0].pagNom, 400);
  assert.equal(R.det[0].falta, 0);
});

test("etiquetas de la tarjeta: $0 pagado no sale en verde; parcial muestra pagada y pendiente", () => {
  const moneySrc = src.match(/const money = n => .*;/);
  assert.ok(moneySrc, "no se encontró money()");
  const pStart = src.indexOf("function nominaPagoPills");
  const pEnd = src.indexOf("/* Dirección: lo que le debe cada distribuidor");
  assert.ok(pStart > 0 && pEnd > pStart, "no se encontró nominaPagoPills");
  const pillCtx = { r2n: ctx.r2n };
  vm.runInNewContext(moneySrc[0] + "\n" + src.slice(pStart, pEnd), pillCtx);
  const unpaid = pillCtx.nominaPagoPills({pagNom:0, falta:133.2, favor:0}, "fay|2026-12-16|2026-12-31");
  assert.match(unpaid, /nómina pendiente \$133\.2/);
  assert.match(unpaid, /tg-bad/);
  assert.match(unpaid, /🔍/);
  assert.match(unpaid, /data-verpagos="fay\|2026-12-16\|2026-12-31"/);
  assert.doesNotMatch(unpaid, /nómina pagada/);
  assert.doesNotMatch(unpaid, /tg-good/);
  const parcial = pillCtx.nominaPagoPills({pagNom:200, falta:200, favor:0}, "kev|2026-12-16|2026-12-31");
  assert.match(parcial, /nómina pagada \$200/);
  assert.match(parcial, /nómina pendiente \$200/);
  assert.match(parcial, /tg-good/);
  assert.match(parcial, /tg-bad/);
  const full = pillCtx.nominaPagoPills({pagNom:400, falta:0, favor:0}, "kev|2026-12-16|2026-12-31");
  assert.match(full, /nómina pagada \$400/);
  assert.doesNotMatch(full, /nómina pendiente/);
  const over = pillCtx.nominaPagoPills({pagNom:400, falta:0, favor:25}, "kev|2026-12-16|2026-12-31");
  assert.match(over, /saldo a favor \$25/);
  assert.match(src, /function abrirAbono/);
  assert.match(src, /Registrar abono/);
});

test("el garantizado se sigue calculando por días aunque no cumplan la meta; el ajuste manual reusa sueldoAj", () => {
  assert.match(src, /Por ahora el garantizado se paga completo aunque no lleguen a la meta de citas/);
  assert.match(src, /let sueldoEf = sd\.sueldo; const sueldoAuto = sueldoEf;/);
  assert.match(src, /const aj = \(x\.t\.sueldoAj\|\|\{\}\)\[kq\]/);
  assert.match(src, /if \(ajustado\) sueldoEf = \+aj;/);
  assert.match(src, /total:sueldoEf\+own\+lead/);
  assert.doesNotMatch(src, /sueldoEf = cumple \? sd\.sueldo : 0/);
  assert.match(src, /Sueldo garantizado \(aparte\)/);
  assert.match(src, /htmlGarCelda\(x, p, up\)/);
  assert.match(src, /members\/"\+id\)\.set\(\{sueldoAj:/);
  assert.doesNotMatch(src, /garManual|sueldoManual|ajusteGar/);
});

test("la celda del garantizado deja editar solo a Dirección, muestra el calculado y permite quitar el monto manual", () => {
  const gStart = src.indexOf("const puedeAjustarGar");
  const gEnd = src.indexOf("function comCard");
  assert.ok(gStart > 0 && gEnd > gStart, "no se encontró htmlGarCelda");
  const moneySrc = src.match(/const money = n => .*;/);
  assert.ok(moneySrc);
  const garCtx = {
    role: () => "admin",
    esBot: () => false,
    money: null,
    esc: s => String(s ?? ""),
    range: () => [10, 20],
    laDate: ms => ms === 10 ? "2026-12-16" : "2026-12-31",
    addDays: ctx.addDays,
    addMonths: ctx.addMonths
  };
  vm.runInNewContext(moneySrc[0] + "\n" + src.slice(gStart, gEnd), garCtx);
  const fila = { t:{id:"t1", name:"Ana"}, base:200, sueldo:85.71, sueldoAuto:85.71, ajustado:false, kq:"2026-12-16_2026-12-31", dias:12, diasMes:14, citasReq:5, req:34, cumple:false, cerrado:false };
  const admin = garCtx.htmlGarCelda(fila, "quin", "");
  assert.match(admin, /\$85\.71/);
  assert.match(admin, /12\/14 días/);
  assert.match(admin, /5\/34 citas · aún no cumple/);
  assert.doesNotMatch(admin, /sin sueldo/);
  assert.match(admin, /calculado \$85\.71/);
  assert.match(admin, /data-garin="t1\|2026-12-16_2026-12-31"/);
  assert.match(admin, /data-garok=/);
  assert.doesNotMatch(admin, /Quitar monto manual/);
  const manual = garCtx.htmlGarCelda({...fila, sueldo:100, ajustado:true}, "quin", "");
  assert.match(manual, /\$100/);
  assert.match(manual, /puesto a mano/);
  assert.match(manual, /calculado \$85\.71/);
  assert.match(manual, /Quitar monto manual/);
  garCtx.role = () => "tele";
  const tele = garCtx.htmlGarCelda(fila, "quin", "");
  assert.match(tele, /\$85\.71/);
  assert.doesNotMatch(tele, /data-garin/);
  assert.doesNotMatch(tele, /Guardar/);
  garCtx.role = () => "admin";
  const distVista = garCtx.htmlGarCelda(fila, "quin", "dist1");
  assert.doesNotMatch(distVista, /data-garin/);
  garCtx.laDate = ms => ms === 10 ? "2026-12-01" : "2026-12-31";
  const mes = garCtx.htmlGarCelda(fila, "mes", "");
  assert.doesNotMatch(mes, /data-garin/);
  assert.equal(garCtx.esQuincenaPago("mes"), false);
  garCtx.laDate = ms => ms === 10 ? "2026-12-16" : "2026-12-31";
  assert.equal(garCtx.esQuincenaPago("quin"), true);
  garCtx.laDate = ms => ms === 10 ? "2026-12-01" : "2026-12-15";
  assert.equal(garCtx.esQuincenaPago("quin"), true);
});
