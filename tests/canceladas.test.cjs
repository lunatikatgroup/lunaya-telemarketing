const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../canceladas.js");

test("una fecha de Excel se lee como día de cancelación", () => {
  const out = C.filas(JSON.stringify([{ orden: "X1", cliente: "Ana Ejemplo", telefono: "6195550101", direccion: "", productos: "Olla", total: 10, fecha_cancelacion: 46327, razon: "", emprendedor: "Jorge" }]));
  assert.equal(out.rows[0].fecha_cancelacion, "2026-11-01");
});

test("mal crédito en 0 no es mal crédito, y las fechas con mes escrito se leen", () => {
  assert.equal(C.esMalCredito(0), false);
  assert.equal(C.esMalCredito(false), false);
  assert.equal(C.esMalCredito("0"), false);
  assert.equal(C.esMalCredito(true), true);
  assert.equal(C.esMalCredito("si"), true);
  assert.equal(C.fechaDe("Oct 15, 2022"), "2022-10-15");
  assert.equal(C.fechaDe("15 de octubre de 2022"), "2022-10-15");
  assert.equal(C.fechaDe("15/10/2022"), "2022-10-15");
  assert.equal(C.fechaDe("2022/10/15"), "2022-10-15");
  assert.equal(C.visibleEn("Oct 15, 2022", "2026-11-29"), true);
});

test("solo se muestra a los 2 meses de la cancelación", () => {
  assert.equal(C.visibleEn("2026-09-28", "2026-11-28"), true);
  assert.equal(C.visibleEn("2026-09-29", "2026-11-28"), false);
  assert.equal(C.visibleEn("2026-12-31", "2027-02-27"), false);
  assert.equal(C.visibleEn("2026-12-31", "2027-02-28"), true);
});

test("las comas dentro de comillas no se comen la fecha de cancelación", () => {
  const csv = "orden,cliente,telefono,direccion,productos,total,fecha_cancelacion,razon,emprendedor,fecha_orden,revisar\n"
    + "1001,Ana Ejemplo,6195550101,\"123 Main, San Diego, CA\",\"Olla, sartén\",250.50,2022-03-15,canceló,Rebeca,2022-02-01,no\n"
    + "1002,Luis Ejemplo,6195550102,\"456 Oak, CA\",Sartén,80,2026-11-16,reciente,Jorge,2026-10-01,no\n";
  const out = C.filas(csv);
  assert.equal(out.warnings.length, 0);
  assert.equal(out.rows[0].fecha_cancelacion, "2022-03-15");
  assert.equal(out.rows[0].direccion, "123 Main, San Diego, CA");
  assert.equal(out.rows[0].productos, "Olla, sartén");
  assert.equal(out.rows[0].emprendedor, "Rebeca");
  assert.equal(C.visibleEn(out.rows[0].fecha_cancelacion, "2026-11-28"), true);
  assert.equal(out.rows[1].fecha_cancelacion, "2026-11-16");
  assert.equal(C.visibleEn(out.rows[1].fecha_cancelacion, "2026-11-28"), false);
  const viejo = C.filas(csv);
  assert.equal(C.visibleEn("", "2026-11-28"), false);
  assert.equal(C.visibleEn({ seconds: Date.UTC(2022, 2, 15) / 1000 }, "2026-11-28"), true);
  assert.equal(viejo.rows.length, 2);
});

test("la distribución de Katerine es ella y sus emprendedores directos", () => {
  const members = {
    kat: { role: "admin", name: "Katerine", email: "lunatikatgroup@gmail.com" },
    rebeca: { role: "socio", name: "Rebeca", upline: "kat" },
    andres: { role: "socio", name: "Andrés Mantilla", leadsPropios: true },
    jorge: { role: "socio", name: "Jorge", upline: "andres" },
    byron: { role: "socio", tipo: "Socio distribuidor", name: "Byron" },
    seb: { role: "socio", name: "Sebastián", upline: "byron" }
  };
  assert.equal(C.esDistribucionPrincipal("kat", "kat", members), true);
  assert.equal(C.esDistribucionPrincipal("rebeca", "kat", members), true);
  assert.equal(C.esDistribucionPrincipal("andres", "kat", members), false);
  assert.equal(C.esDistribucionPrincipal("jorge", "kat", members), false);
  assert.equal(C.esDistribucionPrincipal("byron", "kat", members), false);
  assert.equal(C.esDistribucionPrincipal("seb", "kat", members), false);
  assert.equal(C.esDistribucionPrincipal("", "kat", members), false);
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
