const test = require("node:test");
const assert = require("node:assert/strict");
const { contar, origenDeBase, origenCita, partirCitas } = require("../referidos.js");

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

test("una cantidad sin clasificar (lista cargada) se trata como base vieja", () => {
  const r = contar([
    { clase: "detalle", tipo: "", source: "Referencias", n: 700, at: 1100, socioId: "s", dia: "d1" },
  ], desde, hasta);
  assert.equal(r.nuevos, 0);
  assert.equal(r.baseVieja, 700);
  assert.equal(origenDeBase({ clase: "detalle", source: "Referencias" }), "vieja");
});

test("origenBase explícito manda, aunque la fuente o el tipo digan otra cosa", () => {
  assert.equal(origenDeBase({ origenBase: "vieja", tipo: "nueva", clase: "prospecto" }), "vieja");
  assert.equal(origenDeBase({ origenBase: "nuevo", tipo: "base", source: "Clientes del sistema" }), "nuevo");
  const r = contar([
    { clase: "prospecto", origenBase: "vieja", n: 10, at: 1100, socioId: "s", dia: "d1" },
    { clase: "detalle", tipo: "base", origenBase: "nuevo", n: 2, at: 1200, socioId: "s", dia: "d1" },
  ], desde, hasta);
  assert.equal(r.nuevos, 2);
  assert.equal(r.baseVieja, 10);
});

test("contactos de la hoja de un cliente y quienes juegan la ruleta cuentan como nuevos", () => {
  const r = contar([
    { clase: "detalle", kind: "hoja", n: 3, at: 1100, socioId: "s", dia: "d1" },
    { clase: "prospecto", kind: "jugador", n: 2, at: 1200, socioId: "s", dia: "d2" },
  ], desde, hasta);
  assert.equal(r.nuevos, 5);
  assert.equal(r.baseVieja, 0);
});

test("un jugador de una campaña marcada como base vieja no cuenta como nuevo", () => {
  const r = contar([
    { clase: "prospecto", kind: "jugador", origenBase: "vieja", n: 8, at: 1100, socioId: "s", dia: "d1" },
  ], desde, hasta);
  assert.equal(r.nuevos, 0);
  assert.equal(r.baseVieja, 8);
});

test("la cita hereda origenBase del prospecto, y el legacy se clasifica por fuente o lead", () => {
  assert.equal(origenCita({ origenBase: "vieja", source: "4/14" }), "vieja");
  assert.equal(origenCita({ source: "Referencias" }, { origenBase: "nuevo", kind: "jugador" }), "nuevo");
  assert.equal(origenCita({ source: "Referencias" }, { kind: "hoja" }), "nuevo");
  assert.equal(origenCita({ lead: "meta", source: "Anuncio Meta" }), "nuevo");
  assert.equal(origenCita({ source: "4/14" }), "nuevo");
  assert.equal(origenCita({ source: "Abordajes" }), "nuevo");
  assert.equal(origenCita({ source: "Clientes del sistema" }), "vieja");
  assert.equal(origenCita({ source: "Clientes antiguos (fuera del sistema)" }), "vieja");
  assert.equal(origenCita({ source: "Referencias" }), "sin");
  assert.equal(origenCita({ source: "Otro" }), "sin");
  assert.equal(origenCita({ tipoVisita: "servicio", origenBase: "nuevo" }), "sin");
});

test("partirCitas separa citas, demos y ventas de base nueva y de base vieja", () => {
  const r = partirCitas([
    { a: { origenBase: "nuevo", status: "hecha", sale: true, saleStatus: "aprobada" } },
    { a: { origenBase: "nuevo", status: "agendada" } },
    { a: { origenBase: "vieja", status: "hecha", sale: true, saleStatus: "pendiente" } },
    { a: { source: "Referencias", status: "hecha" } },
    { a: { source: "Clientes del sistema", status: "agendada" } },
  ]);
  assert.equal(r.nueva, 2);
  assert.equal(r.vieja, 2);
  assert.equal(r.sin, 1);
  assert.equal(r.demosNueva, 1);
  assert.equal(r.demosVieja, 1);
  assert.equal(r.demosSin, 1);
  assert.equal(r.ventasNueva, 1);
  assert.equal(r.ventasVieja, 1);
  assert.equal(r.ventasSin, 0);
});
