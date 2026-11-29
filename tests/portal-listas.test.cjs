const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../portal-listas.js");

test("el cumpleaños guarda mes y día, sin año, y el mes del reporte", () => {
  const aoa = [
    ["", "", "", "Print Date:", "", 46354],
    ["", "CUSTOMER NAME", "CUSTOMER NO", "HOME PHONE", "WORK PHONE", "CUSTOMER BALANCE", "BIRTH DAY"],
    ["", "Ana Ejemplo", "10000001", "619-555-0101", "", 120.5, "November 6"],
    ["", "Luis Ejemplo", "10000002", "", "619-555-0199", 0, "November 28"]
  ];
  const out = P.parse("cumple", aoa);
  assert.equal(out.warnings.length, 0);
  assert.equal(out.mes, "2026-11");
  assert.equal(out.rows.length, 2);
  assert.equal(out.rows[0].cuenta, "10000001");
  assert.equal(out.rows[0].tel, "6195550101");
  assert.equal(out.rows[0].cumple, "11-06");
  assert.equal(out.rows[0].saldo, 120.5);
  assert.equal(out.rows[1].tel, "6195550199");
  assert.equal(P.cumpleTxt("11-06"), "6 de noviembre");
  assert.equal(P.docId("cumple", out.mes, out.rows[0].cuenta), "cumple_2026-11_10000001");
});

test("el reporte de filtros junta las filas del mismo cliente", () => {
  const aoa = [
    ["Customer Marketing", "", "", "", "", "", "", "From:", 46327],
    ["", "Free filters", "", "", "", "", "", "", ""],
    ["", "Customer#", "Name", "Phone", "Description", "Action Date", "Promotion Code", "Promo Month", "Customer Status"],
    ["", "20000001", "Ana Ejemplo", "619-555-0101", "EMAIL", 46333.5, "X", 1, "Active"],
    ["", "", "", "", "POST CARD", "SCHED - 11/28/2026", "Y", 1, "Active"],
    ["", "20000002", "Luis Ejemplo", "", "WEB", "", "Z", 1, "Active"]
  ];
  const out = P.parse("filtros", aoa);
  assert.equal(out.mes, "2026-11");
  assert.equal(out.rows.length, 2);
  assert.equal(out.rows[0].cuenta, "20000001");
  assert.equal(out.rows[0].tel, "6195550101");
  assert.equal(out.rows[0].promo, "Free filters");
  assert.equal(out.rows[0].detalle, "EMAIL, POST CARD");
  assert.equal(out.rows[0].accion, "2026-11-28");
  assert.equal(out.rows[1].detalle, "WEB");
});

test("un producto entre comillas no corre las columnas del mantenimiento", () => {
  const rows = P.parseTabla('cuenta,nombre,telefono,direccion,producto,fecha\n30000001,Ana Ejemplo,619-555-0101,"123 Main, San Diego","FP3K,PLUS,3500",2026-05-15\n');
  const out = P.parseMantRows(rows);
  assert.equal(out.rows[0].producto, "FP3K,PLUS,3500");
  assert.equal(out.rows[0].direccion, "123 Main, San Diego");
  assert.equal(out.rows[0].vence, "2026-11-15");
  const aoa = P.parseAoa('Customer Name,Customer No,Home Phone\n"Ana, Ejemplo",10000001,619-555-0101\n');
  assert.equal(aoa[1][0], "Ana, Ejemplo");
  assert.equal(aoa[1][1], "10000001");
});

test("el mantenimiento se archiva en el mes en que cumple 6 meses", () => {
  const rows = P.parseTabla("cuenta,nombre,telefono,direccion,producto,fecha\n30000001,Ana Ejemplo,619-555-0101,123 Main St,Fresca Flow,2026-05-15\n");
  const out = P.parseMantRows(rows);
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].vence, "2026-11-15");
  assert.equal(out.rows[0].direccion, "123 Main St");
  assert.equal(out.rows[0].producto, "Fresca Flow");
  assert.equal(P.docId("mant", out.rows[0].vence.slice(0, 7), out.rows[0].cuenta), "mant_2026-11_30000001");
});

test("una fecha de Excel se vuelve día de calendario", () => {
  assert.equal(P.serialToISO(46327), "2026-11-01");
});

test("el cartucho abre el mes actual, no el mantenimiento más lejano", () => {
  assert.equal(P.mesParaVer(["2026-11", "2027-05"], "2026-11", ""), "2026-11");
  assert.equal(P.mesParaVer(["2026-11", "2027-05"], "2026-11", "2027-05"), "2027-05");
  assert.equal(P.mesParaVer(["2026-10", "2027-01"], "2026-11", ""), "2026-10");
  assert.equal(P.mesParaVer([], "2026-11", ""), "2026-11");
});

test("el estado sale con nombre completo, de la dirección o del teléfono", () => {
  assert.equal(P.nombreEstado("CA"), "California");
  assert.equal(P.nombreEstado("NY"), "Nueva York");
  assert.equal(P.nombreEstado("FL"), "Florida");
  assert.equal(P.lugarDe("1 Palm, Miami, FL 33101").codigo, "FL");
  assert.equal(P.lugarDe("20 Lake, Orlando, Florida 32801").codigo, "FL");
  const deDir = P.estadoCliente({ direccion: "1 Palm, Miami, FL 33101", tel: "6195550101" });
  assert.equal(deDir.codigo, "FL");
  assert.equal(deDir.nombre, "Florida");
  const deTel = P.estadoCliente({ direccion: "", tel: "3055550101" });
  assert.equal(deTel.codigo, "FL");
  assert.equal(deTel.nombre, "Florida");
  const deNY = P.estadoCliente({ tel: "7185550101" });
  assert.equal(deNY.nombre, "Nueva York");
  assert.equal(P.estadoCliente({}).codigo, "");
  assert.equal(P.estadoCliente({}).nombre, "");
});

test("la dirección dice si es California o Nueva York", () => {
  assert.equal(P.lugarDe("123 Main, San Diego, CA 92101").codigo, "CA");
  assert.equal(P.lugarDe("123 Main, San Diego, CA 92101").ciudad, "San Diego");
  assert.equal(P.lugarDe("456 Oak, Brooklyn, NY 11201").codigo, "NY");
  assert.equal(P.lugarDe("456 Oak, Brooklyn, New York 11201").codigo, "NY");
  assert.equal(P.lugarDe("1 Pine, Austin, TX 78701").codigo, "TX");
  assert.equal(P.lugarDe("").codigo, "");
});

test("el cruce usa la cuenta y solo el nombre si no hay dos iguales", () => {
  const indice = P.indiceCredito([
    { cuenta: "10000001", nombre: "Ana Ejemplo", tel: "6195550101", direccion: "123 Main, San Diego, CA 92101", debe: 40, creditoDisponible: 1500, cuota: 25 },
    { cuenta: "20000002", nombre: "Luis Igual", tel: "6195550102", direccion: "1 A, Brooklyn, NY 11201", debe: 10, creditoDisponible: 400, cuota: 10 },
    { cuenta: "20000003", nombre: "Luis Igual", tel: "6195550103", direccion: "2 B, Buffalo, NY 14201", debe: 10, creditoDisponible: 50, cuota: 10 }
  ]);
  const porCuenta = P.cruzar({ cuenta: "10000001", nombre: "Otra", tel: "", direccion: "" }, indice);
  assert.equal(porCuenta.como, "cuenta");
  assert.equal(porCuenta.tel, "6195550101");
  assert.equal(porCuenta.disponible, 1500);
  assert.equal(porCuenta.cuota, 25);
  assert.equal(porCuenta.codigo, "CA");
  const porNombre = P.cruzar({ cuenta: "999", nombre: "Ana Ejemplo", tel: "6195550199", direccion: "" }, indice);
  assert.equal(porNombre.como, "nombre");
  assert.equal(porNombre.tel, "6195550199");
  assert.equal(porNombre.direccion.includes("San Diego"), true);
  const ambiguo = P.cruzar({ cuenta: "", nombre: "Luis Igual", tel: "", direccion: "" }, indice);
  assert.equal(ambiguo.como, "");
  assert.equal(ambiguo.disponible, null);
});

test("el cumpleaños llama al trabajo o al celular si no hay casa", () => {
  const aoa = [
    ["CUSTOMER NAME", "CUSTOMER NO", "WORK PHONE", "CELL PHONE", "BIRTH DAY"],
    ["Ana Ejemplo", "10000001", "619-555-0101", "619-555-0102", "November 6"]
  ];
  const out = P.parse("cumple", aoa);
  assert.equal(out.rows[0].tel, "6195550101");
  assert.equal(out.rows[0].tel2, "6195550102");
  const soloTrabajo = P.cruzar({ cuenta: "9", nombre: "Nadie", tel: "", tel2: "6195550108", direccion: "" }, P.indiceCredito([]));
  assert.equal(soloTrabajo.tel, "6195550108");
});

test("otro estado tiene color propio y sin dato no", () => {
  assert.equal(P.tonoEstado("CA"), "ca");
  assert.equal(P.tonoEstado("NY"), "ny");
  assert.equal(P.tonoEstado("TX"), "otro");
  assert.equal(P.tonoEstado(""), "");
});

test("una carga nueva no revive a quien ya se quitó", () => {
  const base = { nombre: "Ana", tel: "6195550101", saldo: 0 };
  const fresco = P.fusionarImport(null, base);
  assert.equal(fresco.quitado, undefined);
  assert.equal(P.fusionarImport({ quitado: false }, base).quitado, undefined);
  const sigue = P.fusionarImport({ quitado: true, quitadoMotivo: "recomprado", quitadoPor: "bot1", quitadoAt: 5, nombre: "Viejo" }, base);
  assert.equal(sigue.quitado, true);
  assert.equal(sigue.quitadoMotivo, "recomprado");
  assert.equal(sigue.quitadoPor, "bot1");
  assert.equal(sigue.quitadoAt, 5);
  assert.equal(sigue.nombre, "Ana");
  assert.equal(sigue.tel, "6195550101");
  assert.equal(P.estaQuitado(sigue), true);
  assert.equal(P.estaQuitado({}), false);
  assert.equal(P.fusionarImport({ quitado: true, quitadoMotivo: "inventado" }, base).quitadoMotivo, "otro");
});

test("la cita previa sale por la cuenta y, si no hay, por el teléfono", () => {
  const vieja = { id: "a", cuenta: "1001", tel: "6195550101", when: 100, teleId: "carly", status: "hecha" };
  const nueva = { id: "b", cuenta: "", tel: "6195550199", when: 300, teleId: "kat", status: "agendada" };
  const porCuenta = P.citaPrevia([vieja, nueva], { cuenta: "1001", tel: "6195550199" });
  assert.equal(porCuenta.id, "a");
  assert.equal(porCuenta.teleId, "carly");
  assert.equal(porCuenta.status, "hecha");
  const porTel = P.citaPrevia([nueva, { id: "c", tel: "6195550108", when: 50, teleId: "otra", status: "cancelada" }], { cuenta: "", tel: "6195550108" });
  assert.equal(porTel.id, "c");
  const enNotas = P.citaPrevia([{ id: "d", notes: "Nivel de crédito. Cuenta 2002.", tel: "", when: 80, teleId: "carly", status: "agendada" }], { cuenta: "2002", tel: "" });
  assert.equal(enNotas.id, "d");
  assert.equal(P.citaPrevia([nueva], { cuenta: "9999", tel: "6195550000" }), null);
  const porNombre = P.citaPrevia([{ id: "e", nombre: "María López", tel: "6195550001", when: 90, teleId: "carly", status: "no_se_hizo", nota: "No estaba" }], { cuenta: "", tel: "6195552222", nombre: "Maria Lopez" });
  assert.equal(porNombre.id, "e");
  assert.equal(P.textoResultado(porNombre), "No se hizo. No estaba");
  assert.equal(P.textoResultado({ sale: true, saleStatus: "aprobada", status: "hecha", nota: "" }), "Vendida");
  assert.equal(P.textoResultado({ sale: true, saleStatus: "cancelada", status: "hecha" }), "Venta cancelada");
  assert.equal(P.citaPrevia([{ id: "f", nombre: "Ana", tel: "", when: 1, status: "agendada" }], { cuenta: "", tel: "", nombre: "Ana" }), null);
});

test("la dirección abre Google Maps", () => {
  assert.equal(P.mapaUrl("123 Main, San Diego, CA 92101"), "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("123 Main, San Diego, CA 92101"));
  assert.equal(P.mapaUrl(""), "");
});

test("el cumpleaños guarda la dirección si el Excel la trae", () => {
  const aoa = [
    ["CUSTOMER NAME", "CUSTOMER NO", "HOME PHONE", "CUSTOMER BALANCE", "BIRTH DAY", "ADDRESS", "CITY", "STATE", "ZIP"],
    ["Ana Ejemplo", "10000001", "619-555-0101", 80, "November 6", "123 Main", "San Diego", "CA", "92101"]
  ];
  const out = P.parse("cumple", aoa);
  assert.equal(out.rows[0].direccion, "123 Main, San Diego, CA 92101");
  assert.equal(P.lugarDe(out.rows[0].direccion).codigo, "CA");
});
