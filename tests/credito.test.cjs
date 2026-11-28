const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../credito.js");

test("nivel 9 califica con 7 pagos y al día", () => {
  assert.equal(C.califica({ nivel: 9, pagos: 7, saldo: 0 }).ok, true);
  assert.equal(C.califica({ nivel: 9, pagos: 6, saldo: 0 }).ok, false);
  assert.equal(C.califica({ nivel: 8, pagos: 6, saldo: 0 }).ok, true);
  assert.equal(C.califica({ nivel: 4, pagos: 6, saldo: 0 }).ok, true);
  assert.equal(C.califica({ nivel: 3, pagos: 6, saldo: 0 }).ok, false);
  assert.equal(C.califica({ nivel: 8, pagos: 6, saldo: 40, aldia: false }).ok, false);
});

test("crédito disponible menor a 1000 espera y 1000 o más está listo", () => {
  assert.equal(C.llamar(999).listo, false);
  assert.equal(C.llamar(999).texto, "Esperar – crédito menor a $1,000");
  assert.equal(C.llamar(999).tag, "no llamar todavía");
  assert.equal(C.llamar(1000).listo, true);
  assert.equal(C.llamar(1000).texto, "Listo para llamar");
  assert.equal(C.llamar(null).listo, false);
  assert.match(C.llamar("").texto, /falta el crédito disponible/);
});

test("la importación lee cuenta, debe, crédito disponible y cuota", () => {
  const parsed = C.filas("nombre,numero_cuenta,telefono,debe,credito_disponible,cuota,nivel,pagos,saldo\nAna,10000001,6195550101,250.5,1500,40,9,7,0\nBeto,10000002,6195550102,80,400,20,9,7,0");
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].cuenta, "10000001");
  assert.equal(parsed.rows[0].debe, 250.5);
  assert.equal(parsed.rows[0].creditoDisponible, 1500);
  assert.equal(parsed.rows[0].cuota, 40);
  assert.equal(C.llamar(parsed.rows[0].creditoDisponible).listo, true);
  assert.equal(parsed.rows[1].creditoDisponible, 400);
  assert.equal(C.llamar(parsed.rows[1].creditoDisponible).texto, "Esperar – crédito menor a $1,000");
});

test("un CSV viejo sin las columnas nuevas sigue importando", () => {
  const parsed = C.filas("nombre,cuenta,nivel,pagos,saldo,aldia\nAna,10000001,9,7,0,si");
  assert.equal(parsed.rows[0].creditoDisponible, null);
  assert.equal(parsed.rows[0].cuota, null);
  assert.equal(parsed.rows[0].debe, 0);
  assert.equal(parsed.rows[0].califica, true);
});

test("la dirección entre comillas no corre el nivel", () => {
  const csv = 'nombre,cuenta,telefono,correo,direccion,nivel,pagos,ultimo_pago,saldo,emprendedor\nAna Ejemplo,10000001,619-555-0101,ana@example.com,"123 Main, San Diego",9,7,2026-11-01,0,Rebeca\n';
  const out = C.filas(csv);
  assert.equal(out.rows[0].nivel, 9);
  assert.equal(out.rows[0].pagos, 7);
  assert.equal(out.rows[0].califica, true);
  assert.equal(out.rows[0].direccion, "123 Main, San Diego");
});

test("el CSV marca quién no califica y no duplica la cuenta", () => {
  const csv = "nombre,cuenta,telefono,correo,direccion,nivel,pagos,ultimo_pago,saldo,emprendedor\nAna Ejemplo,1001,619-555-0101,ana@example.com,123 Main,9,7,2026-11-01,0,Rebeca\nAna Otra,1001,619-555-0101,,,8,6,2026-10-01,0,Rebeca\nLuis Ejemplo,1002,619-555-0199,luis@example.com,456 Oak,9,5,2026-11-02,10,Rebeca\n";
  const out = C.filas(csv);
  assert.equal(out.rows.length, 2);
  assert.equal(out.rows.find(r => r.cuenta === "1001").nombre, "Ana Otra");
  assert.equal(out.rows.find(r => r.cuenta === "1001").califica, true);
  const no = out.rows.find(r => r.cuenta === "1002");
  assert.equal(no.califica, false);
  assert.equal(no.motivo.includes("7 pagos"), true);
});
