const test = require("node:test");
const assert = require("node:assert/strict");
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
