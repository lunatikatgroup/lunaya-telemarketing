const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../referidos.js");

const desde = 1000, hasta = 2000;

test("el mismo teléfono en el periodo cuenta una sola vez, para el socio de la primera vez", () => {
  const c = R.contar([
    { tel: "(619) 555-0101", name: "Ana Lopez", at: 1100, socioId: "socio" },
    { tel: "16195550101", name: "Ana L.", at: 1500, socioId: "tele" }
  ], desde, hasta);
  assert.equal(c.nuevos, 1);
  assert.equal(c.repetidos, 1);
  assert.equal(c.porSocio.socio.nuevos, 1);
  assert.equal(c.porSocio.socio.repetidos, 1);
  assert.equal(c.porSocio.tele, undefined);
});

test("quien ya estaba antes del periodo no cuenta como nuevo", () => {
  const c = R.contar([
    { tel: "6195550101", name: "Ana Lopez", at: 100, socioId: "socio" },
    { tel: "6195550101", name: "Ana Lopez", at: 1500, socioId: "socio" }
  ], desde, hasta);
  assert.equal(c.nuevos, 0);
  assert.equal(c.repetidos, 1);
  assert.equal(c.porSocio.socio.repetidos, 1);
});

test("sin teléfono, el mismo nombre completo es la misma persona", () => {
  const c = R.contar([
    { tel: "", name: "María López", at: 1200, socioId: "socio" },
    { tel: "", name: "Maria Lopez", at: 1600, socioId: "tele" }
  ], desde, hasta);
  assert.equal(c.nuevos, 1);
  assert.equal(c.repetidos, 1);
});

test("dos teléfonos distintos son dos nuevos", () => {
  const c = R.contar([
    { tel: "6195550101", name: "Ana Lopez", at: 1100, socioId: "a" },
    { tel: "6195550199", name: "Ana Lopez", at: 1200, socioId: "a" }
  ], desde, hasta);
  assert.equal(c.nuevos, 2);
  assert.equal(c.repetidos, 0);
});
