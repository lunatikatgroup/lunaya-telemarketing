const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const P = require("../propio.js");

const J = {
  NAN: { kind: "cliente", ref: "Nancy Maldonado", pid: "p1", socioId: "andres" },
  AMI: { kind: "amiga", ref: "Lupe Díaz", padre: "NAN", refLead: "NAN_6195550101" },
  AD1: { kind: "cliente", anuncio: true, ref: "Ruleta 4/14 Anuncio Meta nov 14" },
  CAM: { kind: "campana", ref: "Katerine Luna" }
};
const L = { NAN_ref: { kind: "ref", name: "Nancy Maldonado", tel: "(619) 555-0199" } };

test("nombres: sin acentos ni mayúsculas, y el apellido extra no importa", () => {
  assert.equal(P.mismoNombre("Nancy Maldonado", "nancy  MALDONADO"), true);
  assert.equal(P.mismoNombre("María Pérez", "Maria Perez Lopez"), true);
  assert.equal(P.mismoNombre("Nancy", "Nancy Maldonado"), false);
  assert.equal(P.mismoNombre("Nancy Maldonado", "Nancy Ramírez"), false);
  assert.equal(P.mismoNombre("", "Nancy"), false);
});

test("en el juego: la dueña se reconoce por su nombre (el teléfono del cliente no es público)", () => {
  assert.equal(P.esDuena(J.NAN, "Nancy Maldonado", "6195550000"), true);
  assert.equal(P.esDuena(J.NAN, "Rosa López", "6195550000"), false);
});

test("link de amiga: su teléfono va en refLead, así se reconoce aunque escriba otro nombre", () => {
  assert.equal(P.esDuena(J.AMI, "Guadalupe", "1 (619) 555-0101"), true);
  assert.equal(P.esDuena(J.AMI, "Guadalupe", "6195550102"), false);
});

test("anuncios y campañas no aplican", () => {
  assert.equal(P.esDuena(J.AD1, "Ruleta 4/14 Anuncio Meta nov 14", "6195550000"), false);
  assert.equal(P.esDuena(J.CAM, "Katerine Luna", "6195550000"), false);
});

test("en Lunaya: mismo teléfono que el cliente del link = propio, aunque el nombre cambie", () => {
  assert.equal(P.esPropio({ kind: "jugador", code: "NAN", name: "Nan M", tel: "6195550199" }, J, L), true);
  assert.equal(P.esPropio({ kind: "jugador", code: "NAN", name: "Nancy Maldonado", tel: "6195550000" }, J, L), true);
  assert.equal(P.esPropio({ kind: "jugador", code: "NAN", name: "Rosa López", tel: "6195550000" }, J, L), false);
  assert.equal(P.esPropio({ kind: "ref", code: "NAN", name: "Nancy Maldonado", tel: "6195550199" }, J, L), false);
});

/* juego.js en un sandbox: el avance no cuenta a la dueña del link */
function cargarJuego(S) {
  const ctx = { window: {}, S, console, document: { addEventListener() {}, querySelector() { return null; }, getElementById() { return null; } },
    localStorage: { getItem() { return null; }, setItem() {} }, navigator: {}, location: { origin: "", pathname: "/", search: "" }, setTimeout, Intl, Date, Math, JSON };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.addEventListener = () => {}; ctx.Propio = P;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "juego.js"), "utf8"), ctx);
  return ctx;
}

test("avanceDe y refsDe: la clienta que jugó su propio link no suma (ni en el contador n)", () => {
  const S = { juegos: { NAN: { ...J.NAN, n: 3 } }, programs: { p1: { meta: { refs: 14, cada: 4, cuenta: "amigas" } } }, appts: {},
    leads: { ...L,
      NAN_6195550199: { kind: "jugador", code: "NAN", name: "Nancy Maldonado", tel: "6195550199", status: "nuevo" },
      NAN_6195550001: { kind: "jugador", code: "NAN", name: "Armando Ruiz", tel: "6195550001", status: "nuevo" },
      NAN_6195550002: { kind: "jugador", code: "NAN", name: "Charito Vega", tel: "6195550002", status: "nuevo" } } };
  const g = cargarJuego(S);
  assert.equal(g.refsDe("NAN").length, 2);
  const a = g.avanceDe("NAN");
  assert.equal(a.amigas, 2);
  assert.equal(vm.runInContext("propiosDe(\"NAN\").length", g), 1);
  assert.match(vm.runInContext("viene(S.leads.NAN_6195550199)", g), /no suma/);
});
