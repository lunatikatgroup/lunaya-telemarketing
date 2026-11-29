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

test("la salida se busca por nombre y no baja de cero", () => {
  const lista = [
    { codigo: "CAF12", nombre: "Cafetera 12 tazas", cantidad: 4 },
    { codigo: "CAF1", nombre: "Cafetera personal", cantidad: 1 },
    { codigo: "FP3K", nombre: "Filtro Plus", cantidad: 2 }
  ];
  const hits = I.buscar(lista, "cafetera");
  assert.deepEqual(hits.map(p => p.codigo), ["CAF12", "CAF1"]);
  assert.deepEqual(I.buscar(lista, "CAF12").map(p => p.codigo), ["CAF12"]);
  assert.deepEqual(I.buscar([{ codigo: "X", nombre: "Cafetería", cantidad: 1 }], "cafe").map(p => p.codigo), ["X"]);
  assert.equal(I.buscar(lista, "").length, 0);
  const poca = I.aplicar(4, "salida", 6);
  assert.equal(poca.ok, false);
  assert.equal(poca.queda, 4);
  assert.match(poca.motivo, /hay 4/);
  assert.equal(I.aplicar(4, "salida", 4).queda, 0);
});

test("un préstamo pide producto, cantidad, persona y fecha", () => {
  const ok = I.fichaPrestamo({ codigo: "caf12", nombre: "Cafetera", cantidad: 2, quien: "Ana", fecha: "2026-11-01", nota: "demo" });
  assert.equal(ok.ok, true);
  assert.equal(ok.row.codigo, "CAF12");
  assert.equal(ok.row.estado, "pendiente");
  assert.equal(ok.row.cantidad, 2);
  assert.equal(I.fichaPrestamo({ codigo: "CAF12", nombre: "Cafetera", cantidad: 0, quien: "Ana", fecha: "2026-11-01" }).ok, false);
  assert.equal(I.fichaPrestamo({ codigo: "CAF12", nombre: "Cafetera", cantidad: 1, quien: "", fecha: "2026-11-01" }).ok, false);
  assert.equal(I.fichaPrestamo({ codigo: "CAF12", nombre: "Cafetera", cantidad: 1, quien: "Ana", fecha: "no" }).ok, false);
  assert.equal(I.aplicar(3, "salida", 2).queda, 1);
  assert.equal(I.aplicar(1, "salida", 2).ok, false);
});

test("pegar ítems de un pedido no los toma como existencia", () => {
  const out = I.filasPedido("codigo,nombre,cantidad\n7PC,Olla,3\n");
  assert.equal(out.kind, "pedido");
  assert.equal(out.rows[0].codigo, "7PC");
  assert.equal(out.rows[0].cantidad, 3);
});
