const test = require("node:test");
const assert = require("node:assert/strict");
const { contar } = require("../referidos.js");

const desde = 1000, hasta = 2000;

test("la base vieja no cuenta, aunque sea del periodo", () => {
  const r = contar([
    { clase: "detalle", tipo: "base", n: 40, at: 1100, socioId: "s", dia: "d1" },
    { clase: "detalle", tipo: "", source: "Clientes antiguos (fuera del sistema)", n: 12, at: 1200, socioId: "s", dia: "d1" },
    { clase: "detalle", tipo: "", source: "Clientes del sistema", n: 7, at: 1300, socioId: "s", dia: "d1" },
  ], desde, hasta);
  assert.equal(r.nuevos, 0);
  assert.equal(r.baseVieja, 59);
});

test("una referencia nueva cuenta aunque el teléfono ya estuviera en la base", () => {
  const r = contar([
    { clase: "detalle", tipo: "nueva", source: "Clientes antiguos (fuera del sistema)", n: 3, at: 1100, socioId: "s", dia: "d1" },
    { clase: "prospecto", n: 1, at: 1100, socioId: "s", dia: "d1" },
    { clase: "prospecto", n: 1, at: 1500, socioId: "s", dia: "d2" },
    { clase: "abordaje", tipo: "abordaje", n: 2, at: 1600, socioId: "s", dia: "d2" },
  ], desde, hasta);
  assert.equal(r.nuevos, 7);
  assert.equal(r.baseVieja, 0);
});

test("la cita y el reporte de la telemarketer del mismo día cuentan una vez", () => {
  const r = contar([
    { clase: "cita", n: 5, at: 1100, socioId: "s", dia: "d1" },
    { clase: "detalle", tipo: "nueva", n: 5, at: 1200, socioId: "s", dia: "d1" },
  ], desde, hasta);
  assert.equal(r.nuevos, 5);
  assert.equal(r.porSocio.s.nuevos, 5);
});

test("dos reportes del mismo día se suman, y la referencia vieja también cuenta", () => {
  const r = contar([
    { clase: "detalle", tipo: "nueva", n: 3, at: 1100, socioId: "s", dia: "d1" },
    { clase: "detalle", tipo: "nueva", n: 2, at: 1200, socioId: "s", dia: "d1" },
    { clase: "extra", tipo: "vieja", source: "Clientes antiguos (fuera del sistema)", n: 4, at: 1300, socioId: "s", dia: "d1" },
  ], desde, hasta);
  assert.equal(r.nuevos, 9);
  assert.equal(r.baseVieja, 0);
});

test("dos citas o dos días distintos sí se suman", () => {
  const r = contar([
    { clase: "cita", n: 4, at: 1100, socioId: "s", dia: "d1" },
    { clase: "detalle", tipo: "nueva", n: 2, at: 1200, socioId: "s", dia: "d1" },
    { clase: "cita", n: 3, at: 1600, socioId: "s", dia: "d2" },
  ], desde, hasta);
  assert.equal(r.nuevos, 7);
});
