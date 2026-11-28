const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../tabla.js");

test("las comillas guardan las comas del producto", () => {
  const rows = T.parseTabla('producto,cuenta\n"FP3K,PLUS,3500",30000001\n');
  assert.equal(rows[0].producto, "FP3K,PLUS,3500");
  assert.equal(rows[0].cuenta, "30000001");
});

test("un CSV con punto y coma también se lee", () => {
  const aoa = T.parseAoa("nombre;producto\nAna;\"FP3K,PLUS\"\n");
  assert.equal(aoa[1][0], "Ana");
  assert.equal(aoa[1][1], "FP3K,PLUS");
});
