const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../historia.js");

test("el hash guarda la pestaña y el área, y el de invitación no es una pantalla", () => {
  assert.deepEqual(H.desdeHash("#juego/credito"), { view: "juego", area: "credito" });
  assert.deepEqual(H.desdeHash("#equipo"), { view: "equipo", area: "" });
  assert.equal(H.desdeHash("#unirme-AB12CD"), null);
  assert.equal(H.desdeHash(""), null);
  assert.equal(H.lugar("juego", "meta"), "juego/meta");
  assert.equal(H.lugar("juego", ""), "juego");
  assert.equal(H.lugar("juego", "otra"), "juego");
});

test("atrás sube de área a Leads y de una pestaña a Hoy, sin salir", () => {
  assert.equal(H.padre("juego/credito"), "juego");
  assert.equal(H.padre("juego"), "hoy");
  assert.equal(H.padre("hoy"), "");
  assert.equal(H.puedeAtras("hoy", 0), false);
  assert.equal(H.puedeAtras("hoy", 1), true);
  assert.equal(H.puedeAtras("equipo", 0), true);
  const pila = H.semilla("juego/credito");
  assert.deepEqual(pila, [{ ly: "juego", n: 0 }, { ly: "juego/credito", n: 1 }]);
  const enLeads = H.retroceder(pila);
  assert.equal(enLeads[enLeads.length - 1].ly, "juego");
  const enHoy = H.retroceder(enLeads);
  assert.equal(enHoy[enHoy.length - 1].ly, "hoy");
  const quieto = H.retroceder(enHoy);
  assert.equal(quieto[quieto.length - 1].ly, "hoy");
  assert.equal(quieto.length, enHoy.length);
});

test("cambiar de pestaña o de área empuja un paso y repetir la misma no duplica", () => {
  let pila = H.semilla("hoy");
  pila = H.tocar(pila, "juego", "push");
  pila = H.tocar(pila, "juego/credito", "push");
  assert.deepEqual(pila.map(x => x.ly), ["hoy", "juego", "juego/credito"]);
  const igual = H.tocar(pila, "juego/credito", "push");
  assert.equal(igual.length, pila.length);
  const atras = H.retroceder(pila);
  assert.equal(atras[atras.length - 1].ly, "juego");
});
