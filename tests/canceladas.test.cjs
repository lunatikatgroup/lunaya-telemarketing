const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../canceladas.js");

test("una fecha de Excel se lee como día de cancelación", () => {
  const out = C.filas(JSON.stringify([{ orden: "X1", cliente: "Ana Ejemplo", telefono: "6195550101", direccion: "", productos: "Olla", total: 10, fecha_cancelacion: 46327, razon: "", emprendedor: "Jorge" }]));
  assert.equal(out.rows[0].fecha_cancelacion, "2026-11-01");
});

test("solo se muestra a los 2 meses de la cancelación", () => {
  assert.equal(C.visibleEn("2026-09-28", "2026-11-28"), true);
  assert.equal(C.visibleEn("2026-09-29", "2026-11-28"), false);
  assert.equal(C.visibleEn("2026-12-31", "2027-02-27"), false);
  assert.equal(C.visibleEn("2026-12-31", "2027-02-28"), true);
});

test("el CSV actualiza por orden y deja fuera el mal crédito", () => {
  const csv = "orden,cliente,telefono,direccion,productos,total,fecha_cancelacion,razon,emprendedor,mal_credito\nA-100,Ana Ejemplo,619-555-0101,123 Main,Olla,250.5,2026-09-01,cambió de opinión,Rebeca,no\nA-100,Ana Otra,6195550199,456 Oak,Sartén,$80,9/2/2026,precio,Rebeca,\nB-200,Luis Mal,6195550102,1 Oak,Olla,40,2026-01-01,crédito,Rebeca,si\n";
  const out = C.filas(csv);
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].orden, "A-100");
  assert.equal(out.rows[0].cliente, "Ana Otra");
  assert.equal(out.rows[0].total, 80);
  assert.equal(out.rows[0].fecha_cancelacion, "2026-09-02");
  assert.equal(out.rows[0].mal_credito, false);
  assert.equal(out.warnings.some(w => w.includes("mal crédito")), true);
});
