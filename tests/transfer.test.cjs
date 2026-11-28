const test = require("node:test");
const assert = require("node:assert/strict");
const { transPendiente, postventaHecha } = require("../transfer.js");

test("falta visita, servicio o autopago", () => {
  const base = { emprendedorId: "rebeca", visita: "2026-11-01", servicio: "2026-11-02", autopago: true };
  assert.equal(transPendiente(base), false);
  assert.equal(transPendiente(Object.assign({}, base, { visita: "" })), true);
  assert.equal(transPendiente(Object.assign({}, base, { servicio: "" })), true);
  assert.equal(transPendiente(Object.assign({}, base, { autopago: false })), true);
  assert.equal(transPendiente(null), false);
});

test("la postventa hecha es la fecha del servicio", () => {
  assert.equal(postventaHecha({ servicio: "2026-11-02" }), true);
  assert.equal(postventaHecha({ servicio: "" }), false);
  assert.equal(postventaHecha({ visita: "2026-11-01" }), false);
  assert.equal(postventaHecha(null), false);
});
