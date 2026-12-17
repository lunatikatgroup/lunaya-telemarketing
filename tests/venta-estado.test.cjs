/* La telemarketer del programa (role tele, sin upline, incluida la líder)
   puede marcar una orden como aprobada, cancelada o pendiente.
   El payload cabe en la regla de Firestore:
   ['saleStatus', 'saleStatusAt', 'saleStatusBy', 'saleLog', 'sinCom']. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "index.html"), "utf8");
const a = src.indexOf("/* ===== ESTADO DE LA VENTA");
const b = src.indexOf("/* ===== /ESTADO DE LA VENTA ===== */");
assert.ok(a > 0 && b > a, "no está el bloque ESTADO DE LA VENTA");
const ctx = {};
vm.runInNewContext(src.slice(a, b) + "\nthis.SALE_STATUS_CAMPOS = SALE_STATUS_CAMPOS;\nthis.SALE_STATUS_VALORES = SALE_STATUS_VALORES;", ctx);

const REGLA = ["saleStatus", "saleStatusAt", "saleStatusBy", "saleLog", "sinCom"];
const esProg = id => id === "lucia" || id === "carly" || id === "baja-tele";

test("la lista de campos es exactamente la de la regla de Firestore", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.SALE_STATUS_CAMPOS)), REGLA);
  const rules = fs.readFileSync(path.join(root, "firestore.rules"), "utf8");
  assert.match(rules, /isProgramTele\(\) && request\.resource\.data\.diff\(resource\.data\)\.affectedKeys\(\)\.hasOnly\(\['saleStatus', 'saleStatusAt', 'saleStatusBy', 'saleLog', 'sinCom'\]\)/);
});

test("una tele del programa y la líder pueden marcar; una tele externa, un socio y dirección no", () => {
  assert.equal(ctx.puedeMarcarVenta({ role: "tele" }), true);
  assert.equal(ctx.puedeMarcarVenta({ role: "tele", upline: "" }), true);
  assert.equal(ctx.puedeMarcarVenta({ role: "tele", lider: true }), true);
  assert.equal(ctx.puedeMarcarVenta({ role: "tele", lider: true, upline: "" }), true);
  assert.equal(ctx.puedeMarcarVenta({ role: "tele", upline: "jho" }), false);
  assert.equal(ctx.puedeMarcarVenta({ role: "socio" }), false);
  assert.equal(ctx.puedeMarcarVenta({ role: "socio", tipo: "Socio distribuidor" }), false);
  assert.equal(ctx.puedeMarcarVenta({ role: "admin" }), false);
  assert.equal(ctx.puedeMarcarVenta(null), false);
});

test("el payload de aprobar, cancelar y volver a pendiente solo trae campos de la regla", () => {
  const log = { at: 1, by: "lucia", t: "Estado: Aprobada" };
  for (const st of ["aprobada", "cancelada", "pendiente"]) {
    const upd = ctx.payloadEstadoVenta(st, "lucia", 99, log);
    assert.equal(upd.saleStatus, st);
    assert.equal(upd.saleStatusAt, 99);
    assert.equal(upd.saleStatusBy, "lucia");
    assert.equal(upd.saleLog, log);
    assert.deepEqual(Object.keys(upd).sort(), ["saleLog", "saleStatus", "saleStatusAt", "saleStatusBy"]);
    assert.equal(ctx.camposEstadoVentaOk(upd), true);
    for (const k of Object.keys(upd)) assert.ok(REGLA.includes(k), k);
    assert.equal("nomVenta" in upd, false);
    assert.equal("client" in upd, false);
    assert.equal("amount" in upd, false);
    assert.equal("status" in upd, false);
    assert.equal("teleId" in upd, false);
  }
  const sin = ctx.payloadSinCom("nivel9", log);
  assert.deepEqual(Object.keys(sin).sort(), ["saleLog", "sinCom"]);
  assert.equal(ctx.camposEstadoVentaOk(sin), true);
  assert.equal(ctx.camposEstadoVentaOk({ ...ctx.payloadEstadoVenta("aprobada", "lucia", 1, log), nomVenta: "Ana" }), false);
  assert.equal(ctx.camposEstadoVentaOk({ saleStatus: "aprobada", city: "SD" }), false);
});

test("la orden del programa entra a la lista aunque el crédito ya no esté en la tele; la externa no", () => {
  const propia = { sale: true, agendo: "lucia", teleId: "lucia", saleStatus: "pendiente" };
  const creditoMovido = { sale: true, agendo: "lucia", teleId: "jho", saleStatus: "pendiente" };
  const deLaLider = { sale: true, agendo: "carly", teleId: "carly", saleStatus: "aprobada" };
  const externa = { sale: true, agendo: "ext", teleId: "ext", saleStatus: "pendiente" };
  const servicio = { sale: true, tipoVisita: "servicio", agendo: "lucia", teleId: "lucia" };
  const noVenta = { sale: false, agendo: "lucia", teleId: "lucia" };
  assert.equal(ctx.ventaDePrograma(propia, esProg), true);
  assert.equal(ctx.ventaDePrograma(creditoMovido, esProg), true);
  assert.equal(ctx.ventaDePrograma(deLaLider, esProg), true);
  assert.equal(ctx.ventaDePrograma(externa, esProg), false);
  assert.equal(ctx.ventaDePrograma(servicio, esProg), false);
  assert.equal(ctx.ventaDePrograma(noVenta, esProg), false);
  assert.equal(ctx.entraEnMarcar(propia, esProg, false), true);
  assert.equal(ctx.entraEnMarcar({ ...deLaLider, saleStatus: "aprobada" }, esProg, false), false);
  assert.equal(ctx.entraEnMarcar({ ...deLaLider, saleStatus: "cancelada" }, esProg, true), true);
  assert.equal(ctx.entraEnMarcar(externa, esProg, true), false);
});

test("la pantalla de Hoy se la da a la tele y el botón escribe con escribirEstadoVenta", () => {
  assert.match(src, /r==="tele" \? ventasMarcarCard\(S\.f\.vst\)/);
  assert.match(src, /data-ss2="\$\{id\}\|\$\{k\}"/);
  assert.match(src, /const marcaVenta = puedeAprobar\(\) && !!a\.sale/);
  const fn = src.slice(src.indexOf("function escribirEstadoVenta"), src.indexOf("function escribirSinCom"));
  assert.match(fn, /payloadEstadoVenta\(status/);
  assert.match(fn, /\.update\(upd\)/);
  assert.doesNotMatch(fn, /nomVenta|client|amount|teleId|socioId/);
  const sin = src.slice(src.indexOf("function escribirSinCom"), src.indexOf("/* Días laborales"));
  assert.match(sin, /payloadSinCom\(/);
  assert.match(sin, /\.update\(upd\)/);
  assert.doesNotMatch(sin, /nomVenta/);
  assert.match(src, /escribirEstadoVenta\(id, b\.dataset\.ss\)/);
  assert.match(src, /await escribirEstadoVenta\(id, k\)/);
});
