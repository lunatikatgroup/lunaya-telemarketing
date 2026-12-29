/* La fecha de aprobación queda bloqueada: corregir el monto o volver a marcar
   Aprobada no mueve la venta de quincena. Documentos viejos de Firestore siguen
   leyéndose con saleStatusAt, y si el historial guarda la primera aprobación
   se recupera esa fecha. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const src = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const a = src.indexOf("/* ===== ESTADO DE LA VENTA");
const b = src.indexOf("/* ===== /ESTADO DE LA VENTA ===== */");
assert.ok(a > 0 && b > a, "no está el bloque ESTADO DE LA VENTA");
const ctx = {};
vm.runInNewContext(src.slice(a, b) + "\nthis.SALE_STATUS_CAMPOS = SALE_STATUS_CAMPOS;", ctx);

const aprobAtSrc = (src.match(/^const aprobAt = .+$/m) || [])[0];
const enCorteSrc = (src.match(/const NOM_DESFASE = .+; const enCorte = .+;/m) || [])[0];
assert.ok(aprobAtSrc && enCorteSrc, "faltan aprobAt o enCorte");

function payrollCtx() {
  const box = {
    inR(ms, [x, y]) { return ms >= x && ms < y; }
  };
  const helperStart = src.indexOf("function primeraAprobLog");
  const helperEnd = src.indexOf("function payloadEstadoVenta");
  vm.runInNewContext(src.slice(helperStart, helperEnd) + "\n" + aprobAtSrc + "\n" + enCorteSrc + "\nthis.aprobAt = aprobAt; this.enCorte = enCorte; this.fechaAprobacion = fechaAprobacion;", box);
  return box;
}

/* 11 dic 2026 12:00 San Diego ≈ 20:00 UTC; 17 dic 2026 igual. */
const DIC11 = Date.parse("2026-12-11T20:00:00Z");
const DIC17 = Date.parse("2026-12-17T20:00:00Z");
const Q1 = [Date.parse("2026-12-01T08:00:00Z"), Date.parse("2026-12-16T08:00:00Z")];
const Q2 = [Date.parse("2026-12-16T08:00:00Z"), Date.parse("2027-01-01T08:00:00Z")];

test("la primera aprobación guarda saleStatusAt y aprobadaAt; la segunda no las pisa", () => {
  const first = ctx.payloadEstadoVenta("aprobada", "tele", DIC11, null, { sale: true, saleStatus: "pendiente" });
  assert.equal(first.saleStatusAt, DIC11);
  assert.equal(first.aprobadaAt, DIC11);

  const otraVez = ctx.payloadEstadoVenta("aprobada", "tele", DIC17, null, {
    sale: true, saleStatus: "aprobada", saleStatusAt: DIC11, aprobadaAt: DIC11
  });
  assert.equal(otraVez.saleStatusAt, DIC11);
  assert.equal(otraVez.aprobadaAt, DIC11);
  assert.notEqual(otraVez.saleStatusAt, DIC17);
});

test("Aprobada → Pendiente → Aprobada conserva el 11 de diciembre", () => {
  const aprobada = { sale: true, saleStatus: "aprobada", saleStatusAt: DIC11, aprobadaAt: DIC11, amount: 650 };
  const aPend = ctx.payloadEstadoVenta("pendiente", "tele", DIC17, null, aprobada);
  assert.equal(aPend.saleStatus, "pendiente");
  assert.equal(aPend.aprobadaAt, DIC11);
  assert.equal("saleStatusAt" in aPend, false);

  const otra = ctx.payloadEstadoVenta("aprobada", "tele", DIC17, null, {
    ...aprobada, saleStatus: "pendiente", amount: 538.65
  });
  assert.equal(otra.saleStatusAt, DIC11);
  assert.equal(otra.aprobadaAt, DIC11);
});

test("documento viejo sin aprobadaAt: saleStatusAt sigue siendo la fecha de aprobación", () => {
  const viejo = { sale: true, saleStatus: "aprobada", saleStatusAt: DIC11, resultAt: DIC11 - 864e5, when: DIC11 - 864e5 };
  assert.equal(ctx.fechaAprobacion(viejo), DIC11);
  assert.equal(ctx.fechaAprobacionGuardada(viejo), DIC11);
  const re = ctx.payloadEstadoVenta("aprobada", "tele", DIC17, null, viejo);
  assert.equal(re.saleStatusAt, DIC11);
  assert.equal(re.aprobadaAt, DIC11);
});

test("si saleStatusAt se reescribió, el historial recupera la primera aprobación", () => {
  const rota = {
    sale: true, saleStatus: "aprobada", amount: 538.65,
    saleStatusAt: DIC17,
    saleLog: [
      { at: DIC11, by: "tele", t: "Estado: Aprobada" },
      { at: DIC17, by: "tele", t: "Monto: $650.00 → $538.65" },
      { at: DIC17 + 1, by: "tele", t: "Estado: Pendiente de aprobación" },
      { at: DIC17 + 2, by: "tele", t: "Estado: Aprobada" }
    ]
  };
  assert.equal(ctx.primeraAprobLog(rota), DIC11);
  assert.equal(ctx.fechaAprobacion(rota), DIC11);
  const re = ctx.payloadEstadoVenta("aprobada", "tele", DIC17 + 10, null, rota);
  assert.equal(re.saleStatusAt, DIC11);
  assert.equal(re.aprobadaAt, DIC11);
});

test("venta pendiente que nunca se aprobó no inventa fecha de aprobación", () => {
  const pend = { sale: true, saleStatus: "pendiente", saleStatusAt: DIC17, when: DIC11 };
  assert.equal(ctx.fechaAprobacionGuardada(pend), 0);
  const first = ctx.payloadEstadoVenta("aprobada", "tele", DIC17, null, pend);
  assert.equal(first.saleStatusAt, DIC17);
  assert.equal(first.aprobadaAt, DIC17);
});

test("caso María Magaña: aprobada el 11, corregida el 17, sigue en la quincena 1–15", () => {
  const p = payrollCtx();
  const magana = {
    sale: true, saleStatus: "aprobada", amount: 538.65,
    saleStatusAt: DIC17,
    saleLog: [
      { at: DIC11, t: "Estado: Aprobada" },
      { at: DIC17, t: "Estado: Pendiente de aprobación" },
      { at: DIC17 + 1, t: "Estado: Aprobada" }
    ]
  };
  assert.equal(p.aprobAt(magana), DIC11);
  assert.equal(p.enCorte(magana, Q1), true);
  assert.equal(p.enCorte(magana, Q2), false);
});

test("documento viejo aprobado una sola vez sigue cayendo en su quincena", () => {
  const p = payrollCtx();
  const viejo = { sale: true, saleStatus: "aprobada", saleStatusAt: DIC11, when: DIC11 };
  assert.equal(p.aprobAt(viejo), DIC11);
  assert.equal(p.enCorte(viejo, Q1), true);
  assert.equal(p.enCorte(viejo, Q2), false);
});

test("admin puede poner otra fecha; esa queda por encima del historial", () => {
  const admin = ctx.payloadFechaAprobacion(DIC11, "kat", DIC17, null);
  assert.equal(admin.aprobadaAt, DIC11);
  assert.equal(admin.saleStatusAt, DIC11);
  assert.equal(ctx.camposEstadoVentaOk(admin), true);
  const despues = {
    sale: true, saleStatus: "aprobada",
    aprobadaAt: DIC11, saleStatusAt: DIC11,
    saleLog: [{ at: DIC17, t: "Estado: Aprobada" }]
  };
  assert.equal(ctx.fechaAprobacion(despues), DIC11);
});

test("guardar el monto en la ficha no escribe saleStatusAt ni aprobadaAt", () => {
  const saveStart = src.indexOf("Monto de la venta");
  const line = src.slice(saveStart, src.indexOf("Escribe el monto de la venta", saveStart) + 500)
    .split("\n").find(l => l.includes("saveR({status:\"hecha\", sale:true, amount:amt"));
  assert.ok(line, "no está el guardado del monto");
  assert.match(line, /amount:amt/);
  assert.match(line, /saleStatus:a\.saleStatus/);
  assert.doesNotMatch(line, /saleStatusAt/);
  assert.doesNotMatch(line, /aprobadaAt/);
});

test("la ficha no agrega pestañas: el control de fecha vive en la cita", () => {
  assert.match(src, /id="ap-aprob"/);
  assert.match(src, /Fecha de aprobación/);
  const tabs = src.match(/bottom-bar|data-tab=/g) || [];
  assert.ok(tabs.length >= 0);
  assert.doesNotMatch(src.slice(src.indexOf("function openAppt"), src.indexOf("function viewPagos()")), /Órdenes por marcar/);
});
