const test = require("node:test");
const assert = require("node:assert/strict");
const { transPendiente } = require("../transfer.js");

test("falta visita, servicio o autopago", () => {
  const base = { emprendedorId: "rebeca", visita: "2026-11-01", servicio: "2026-11-02", autopago: true };
  assert.equal(transPendiente(base), false);
  assert.equal(transPendiente(Object.assign({}, base, { visita: "" })), true);
  assert.equal(transPendiente(Object.assign({}, base, { servicio: "" })), true);
  assert.equal(transPendiente(Object.assign({}, base, { autopago: false })), true);
  assert.equal(transPendiente(null), false);
});
