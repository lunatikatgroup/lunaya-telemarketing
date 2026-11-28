const test = require("node:test");
const assert = require("node:assert/strict");
const I = require("../inventario.js");

test("entrada suma, salida resta y ajuste deja el conteo", () => {
  assert.deepEqual(I.aplicar(2, "entrada", 4), { ok: true, anterior: 2, cantidad: 4, queda: 6, motivo: "" });
  assert.deepEqual(I.aplicar(6, "salida", 1).queda, 5);
  assert.equal(I.aplicar(1, "salida", 3).ok, false);
  assert.equal(I.aplicar(1, "salida", 3).queda, 1);
  assert.equal(I.aplicar(9, "ajuste", 4).queda, 4);
  assert.equal(I.aplicar(0, "ajuste", 0).queda, 0);
});

test("la existencia pegada respeta comillas y toma el modelo como código", () => {
  const csv = 'modelo,nombre,cantidad,ubicacion\nFP3K,"Filtro, Plus",12,Bodega\n';
  const out = I.filas(csv);
  assert.equal(out.kind, "existencias");
  assert.equal(out.rows[0].codigo, "FP3K");
  assert.equal(out.rows[0].nombre, "Filtro, Plus");
  assert.equal(out.rows[0].cantidad, 12);
  assert.equal(out.rows[0].ubicacion, "Bodega");
});

test("un movimiento lee tipo, razón y cliente", () => {
  const csv = "fecha,codigo,nombre,cantidad,tipo,razon,cliente\n2026-11-28,FP3K,Filtro Plus,2,salida,Se entregó,Ana Ejemplo\n";
  const out = I.filas(csv);
  assert.equal(out.kind, "movimientos");
  assert.equal(out.rows[0].tipo, "salida");
  assert.equal(out.rows[0].cantidad, 2);
  assert.equal(out.rows[0].razon, "Se entregó");
  assert.equal(out.rows[0].cliente, "Ana Ejemplo");
  assert.equal(out.rows[0].fecha, "2026-11-28");
});

test("pegar ítems de un pedido no los toma como existencia", () => {
  const out = I.filasPedido("codigo,nombre,cantidad\n7PC,Olla,3\n");
  assert.equal(out.kind, "pedido");
  assert.equal(out.rows[0].codigo, "7PC");
  assert.equal(out.rows[0].cantidad, 3);
});
