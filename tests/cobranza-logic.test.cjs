const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../cobranza/logic.js");

test("el grupo sale de los días de atraso", () => {
  assert.equal(C.bucketOf(0), "aldia");
  assert.equal(C.bucketOf(-3), "aldia");
  assert.equal(C.bucketOf(1), "g30");
  assert.equal(C.bucketOf(30), "g30");
  assert.equal(C.bucketOf(31), "g60");
  assert.equal(C.bucketOf(60), "g60");
  assert.equal(C.bucketOf(61), "g90");
});

test("el color respeta el orden: skip, update, promesa, sin contestar, al día", () => {
  assert.equal(C.toneOf({ skip: true, updateOn: true, atraso: 0 }), "rojo");
  assert.equal(C.toneOf({ updateOn: true, updateAprobado: false, sinContestar: 5, atraso: 40 }), "azul");
  assert.equal(C.toneOf({ updateOn: true, updateAprobado: true, promesa: { fecha: "2026-12-01", ok: false }, atraso: 10 }), "amarillo");
  assert.equal(C.toneOf({ sinContestar: 3, atraso: 12 }), "naranja");
  assert.equal(C.toneOf({ sinContestar: 2, atraso: 12 }), "normal");
  assert.equal(C.toneOf({ atraso: 0 }), "verde");
  assert.equal(C.toneOf({ etapa: "cerrado", atraso: 80 }), "verde");
  assert.equal(C.toneOf({ skip: "sí", atraso: 0 }), "rojo");
});

test("en skip el mensaje sigue llevando el link y pide llamar a Hy Cite", () => {
  const c = { nombre: "Ana", cuenta: "9", saldo: 10, payLink: "https://pay.example/a", skip: true };
  assert.equal(C.canPay(c), true);
  const msg = C.mensajeCliente(c, "Arisbel");
  assert.equal(msg.includes("https://pay.example/a"), true);
  assert.equal(msg.includes("llamar a Hy Cite"), true);
  assert.equal(msg.includes("Hy Cite #29733"), true);
  assert.equal(C.mensajeCliente({ payLink: "javascript:alert(1)" }).includes("javascript:"), false);
});

test("la tarjeta se muestra con los últimos 4", () => {
  assert.equal(C.maskCard("4111111111111111"), "•••• •••• •••• 1111");
  assert.equal(C.maskCard("4111 1111 1111 4242"), "•••• •••• •••• 4242");
  assert.equal(C.digitsCard("4111 1111 1111 4242"), "4111111111114242");
  assert.equal(C.maskCard("12"), "••••");
});

test("el CSV y el JSON arman la cuenta y tiran la tarjeta", () => {
  const csv = C.parseTable('nombre,cuenta,telefono,dias,saldo,skip,link\n"López, Ana",A-1,619-555-0101,40,"$320.50",si,https://pay.example/x\n', "clientes");
  assert.equal(csv.errors.length, 0);
  assert.equal(csv.rows.length, 1);
  assert.equal(csv.rows[0].nombre, "López, Ana");
  assert.equal(csv.rows[0].atraso, 40);
  assert.equal(csv.rows[0].saldo, 320.5);
  assert.equal(csv.rows[0].skip, true);
  assert.equal(csv.rows[0].payLink, "https://pay.example/x");

  const json = C.parseTable(JSON.stringify([{ nombre: "Bo", cuenta: "2", numero: "4111111111111111", cvv: "123", dias: 5 }]), "clientes");
  assert.equal(json.rows[0].cuenta, "2");
  assert.equal(json.rows[0].atraso, 5);
  assert.equal(json.rows[0].numero, undefined);
  assert.equal(json.rows[0].cvv, undefined);
  assert.equal(json.warnings.length > 0, true);
});

test("la actividad reconoce el resultado", () => {
  const out = C.parseTable(JSON.stringify([{ cuenta: "2", tipo: "WhatsApp", resultado: "No contestó", mensaje: "dejé texto", fecha: "2026-11-25" }]), "actividad");
  assert.equal(out.errors.length, 0);
  assert.equal(out.rows[0].tipo, "whatsapp");
  assert.equal(out.rows[0].resultado, "no");
  assert.equal(out.rows[0].fecha, "2026-11-25");
  assert.equal(out.rows[0].at, null);
});

test("la importación guarda teléfono, dirección completa y correo", () => {
  const csv = C.parseTable("nombre,telefono,correo,direccion,ciudad,estado,zip\nAna,619-555-0101,ana@example.com,123 Main St,San Diego,CA,92101\n", "clientes");
  assert.equal(csv.errors.length, 0);
  assert.equal(csv.rows[0].tel, "619-555-0101");
  assert.equal(csv.rows[0].email, "ana@example.com");
  assert.equal(csv.rows[0].direccion, "123 Main St, San Diego, CA, 92101");
  assert.equal(csv.rows[0]._keys.includes("direccion"), true);
});

test("el nombre de la cita junta el apellido cuando existe", () => {
  assert.equal(C.nombreCompleto({ client: "Rosario", apellido: "García" }), "Rosario García");
  assert.equal(C.nombreCompleto({ client: "Janet" }), "Janet");
  assert.equal(C.nombreCompleto({ client: "Noe", nomVenta: "Noe Ramírez" }), "Noe Ramírez");
  assert.equal(C.nombreMasLargo("Rosa", "Rosario García"), "Rosa");
  assert.equal(C.nombreMasLargo("Noe", "Noe Ramírez"), "Noe Ramírez");
});

test("la revisión del pago automático es al día siguiente", () => {
  assert.equal(C.revisionFecha({ dia: 15 }, "2026-11-25"), "2026-11-16");
  assert.equal(C.revisionFecha({ fecha: "2026-11-30" }, "2026-11-25"), "2026-12-01");
  assert.equal(C.revisionFecha({ dia: 31 }, "2026-11-02"), "2026-12-01");
  assert.equal(C.revisionFecha({}, "2026-11-25"), "");
});

test("la pestaña de Cobranza sale si el correo está en el equipo", () => {
  const staff = { "arisbel@example.com": { name: "Arisbel" }, "milady@example.com": { name: "Milady" } };
  assert.equal(C.enStaffCobranza("arisbel@example.com", staff), true);
  assert.equal(C.enStaffCobranza("Arisbel@Example.com", staff), true);
  assert.equal(C.enStaffCobranza("otra@example.com", staff), false);
  assert.equal(C.enStaffCobranza("milady@example.com", null), false);
  assert.equal(C.enStaffCobranza("", staff), false);
});

test("Arisbel y Milady se marcan si hay una sola de cada una", () => {
  const both = C.sugerirTarjetas({
    a1: { name: "Arisbel Ruiz", email: "a@example.com", role: "tele" },
    m1: { name: "Otra", email: "milady@example.com", role: "tele" },
    k: { name: "Katerine", role: "admin" }
  });
  assert.deepEqual(both.uids.sort(), ["a1", "m1"]);
  assert.equal(both.notes.length, 0);

  const none = C.sugerirTarjetas({ k: { name: "Katerine", role: "admin" } });
  assert.deepEqual(none.uids, []);
  assert.equal(none.notes.length, 2);
  assert.equal(none.notes.some(n => n.includes("Arisbel")), true);
  assert.equal(none.notes.some(n => n.includes("Milady")), true);

  const bot = C.sugerirTarjetas({
    b: { name: "Arisbel Bot", role: "bot" },
    m1: { name: "Milady", role: "tele" }
  });
  assert.deepEqual(bot.uids, ["m1"]);
  assert.equal(bot.notes.some(n => n.includes("Arisbel") && n.includes("bot")), true);

  const dos = C.sugerirTarjetas({
    a1: { name: "Arisbel Uno", role: "tele" },
    a2: { name: "Arisbel Dos", role: "tele" },
    m1: { name: "Milady", role: "tele" }
  });
  assert.deepEqual(dos.uids, ["m1"]);
  assert.equal(dos.notes.some(n => n.includes("más de una")), true);
});

test("recomprado, chargeback, cargo de vuelta y purgado son la misma marca", () => {
  assert.equal(C.esMarcaRecompra("Chargeback 12/1"), true);
  assert.equal(C.esMarcaRecompra("cargo de vuelta de la reserva"), true);
  assert.equal(C.esMarcaRecompra("cliente recomprado"), true);
  assert.equal(C.esMarcaRecompra("cuenta purgada"), true);
  assert.equal(C.esMarcaRecompra("pasa a recompra este mes"), false);
  assert.equal(C.detectarEnCuenta({ notasHy: "Charge back tomado de la reserva" }), true);
  assert.equal(C.idRecompra("20-001234"), "20001234");
  assert.equal(C.idRecompra("12"), "");
  const ok = C.armarRecompra({ nombre: "Ana", cuenta: "20001", monto: 120.5, resultado: "acuerdo", fuente: "financiado-distribuidor" });
  assert.equal(ok.ok, true);
  assert.equal(ok.id, "20001");
  assert.equal(ok.row.cuenta, "20001");
  assert.equal(ok.row.fuente, "financiado-distribuidor");
  assert.equal(C.armarRecompra({ nombre: "Ana", cuenta: "12" }).ok, false);
  assert.equal(C.pendienteRecompra({ resultado: "sin_contactar" }), true);
  assert.equal(C.pendienteRecompra({ resultado: "pagando" }), false);
});

test("la carta de charge back mete a Deniss en noviembre y no inventa a las demás", () => {
  const hoy = "2026-11-29";
  const ahora = Date.parse(hoy + "T20:00:00Z");
  const base = { etapa: "activo", atraso: 95, atrasoAt: ahora, saldo: 100, vencido: 40 };
  const rows = C.recompraDelMes([
    { id: "deniss", c: Object.assign({ nombre: "Deniss Angulo", cuenta: "29062995" }, base) },
    { id: "laura", c: Object.assign({ nombre: "Laura Benitez", cuenta: "23944354", saldo: 4053.22, vencido: 500 }, base) },
    { id: "maria", c: { nombre: "Maria Olivares", cuenta: "24963773", etapa: "activo", atraso: 20, saldo: 1380.76, vencido: 200, fechaChargeBack: "2026-11-15" } },
    { id: "dic", c: { nombre: "Otra", cuenta: "11112222", etapa: "activo", atraso: 10, saldo: 10, fechaChargeBack: "2026-12-02" } }
  ], { hoy: hoy, umbral: 61, ym: "2026-11", ahora: ahora });
  const ids = rows.map(r => r.id);
  assert.deepEqual(ids.filter(id => id === "deniss"), ["deniss"]);
  assert.equal(rows.find(r => r.id === "deniss").carta, "2026-11-29");
  assert.equal(rows.find(r => r.id === "deniss").c.etapa, "activo");
  assert.equal(ids.includes("laura"), false);
  assert.equal(ids.includes("maria"), true);
  assert.equal(ids.includes("dic"), false);
  assert.equal(C.fechaChargeBackDe({ cuenta: "2906-2995" }), "2026-11-29");
  assert.equal(C.fechaChargeBackDe({ cuenta: "29062995", fechaChargeBack: "2026-12-01" }), "2026-12-01");
  assert.equal(C.fechaChargeBackDe({ cuenta: "24963773", charge_back: "11/15/2026" }), "2026-11-15");
  assert.equal(C.fechaChargeBackDe({ cuenta: "23944354" }), "");
  assert.equal(C.textoListoRecomprado({ cuenta: "29062995", notasHy: "charge back letter" }), false);
  assert.equal(C.textoListoRecomprado({ cuenta: "111", notasHy: "charge back letter" }), false);
  assert.equal(C.textoListoRecomprado({ cuenta: "111", notasHy: "financiado por el distribuidor" }), true);
});

test("el mosaico suma vencido y saldo de todos los del mes, también los que ya cruzaron", () => {
  const hoy = "2026-11-29";
  const ahora = Date.parse(hoy + "T20:00:00Z");
  const rows = C.recompraDelMes([
    { id: "ya", c: { nombre: "Ya", cuenta: "10001", etapa: "activo", atraso: 70, atrasoAt: ahora, saldo: 4053.22, vencido: 800 } },
    { id: "falta", c: { nombre: "Falta", cuenta: "10002", etapa: "activo", atraso: 60, atrasoAt: ahora, saldo: 2135.70, vencido: 400 } },
    { id: "carta", c: { nombre: "Carta", cuenta: "10003", etapa: "activo", atraso: 120, atrasoAt: ahora, saldo: 1958.52, vencido: 300, fechaChargeBack: "2026-11-29" } }
  ], { hoy: hoy, umbral: 61, ym: "2026-11", ahora: ahora });
  assert.equal(rows.length, 3);
  assert.equal(rows.filter(r => r.ya).length >= 1, true);
  const suma = C.sumaRecompra(rows);
  assert.equal(suma.n, 3);
  assert.equal(suma.vencido, 1500);
  assert.equal(suma.saldo, 8147.44);
  const seis = C.sumaRecompra([
    { c: { saldo: 4053.22, vencido: 1 } },
    { c: { saldo: 2135.70, vencido: 1 } },
    { c: { saldo: 1958.52, vencido: 1 } },
    { c: { saldo: 1684.20, vencido: 1 } },
    { c: { saldo: 1380.76, vencido: 1 } },
    { c: { saldo: 857.21, vencido: 1 } }
  ]);
  assert.equal(seis.saldo, 12069.61);
});

test("las referencias guardan nombre y teléfono y no inventan ninguna", () => {
  assert.deepEqual(C.armarReferencias(null), []);
  assert.deepEqual(C.armarReferencias([{ nombre: "Carlos Nicolas", tel: "+1 (619) 366-6416" }]), [{ nombre: "Carlos Nicolas", tel: "6193666416" }]);
  assert.deepEqual(C.armarReferencias([{ nombre: "", tel: "6195550100" }, { nombre: "Ana", tel: "12" }]), []);
});

test("la reserva usa el porcentaje del nivel, y 61+ va al 100%", () => {
  assert.equal(C.reservaCuenta({ saldo: 1000, nivel: 9, atraso: 10 }).requerido, 420);
  assert.equal(C.reservaCuenta({ saldo: 1000, nivel: 9, atraso: 45 }).requerido, 420);
  assert.equal(C.reservaCuenta({ saldo: 1000, nivel: 9, atraso: 45 }).banda, "31-60");
  assert.equal(C.reservaCuenta({ saldo: 1000, nivel: 8, atraso: 70 }).requerido, 1000);
  assert.equal(C.reservaCuenta({ saldo: 1000, atraso: 20 }).requerido, null);
  const ev = C.evaluarReserva([
    { nombre: "Nueve", cuenta: "1", nivel: 9, saldo: 1000, atraso: 70, updateOn: true, pagos: 8 },
    { nombre: "Ocho", cuenta: "2", nivel: 8, saldo: 500, atraso: 0, pagos: 4 },
    { nombre: "Sin", cuenta: "3", saldo: 200, atraso: 20 }
  ]);
  assert.equal(ev.req61, 1000);
  assert.equal(ev.requerido, 1000 + 160);
  assert.equal(ev.sinNivel, 1);
  assert.equal(ev.updates[0].baja, 580);
  assert.equal(ev.venta[0].bajaSiTodoElSaldoPasaA3, 240);
  assert.equal(ev.venta[1].bajaSiTodoElSaldoPasaA3, 70);
  assert.equal(ev.ejemplo.required, 86761.77);
  assert.equal(ev.ejemplo.requerido61, 20789.49);
  assert.equal(C.RESERVA_PCT[1], 0.10);
  assert.equal(C.RESERVA_PCT[3], 0.18);
  assert.equal(C.RESERVA_PCT[8], 0.32);
  assert.equal(C.RESERVA_PCT[9], 0.42);
});

test("el saldo total atrasado suma la deuda de la cuenta por tramo y en total, y el monto vencido sigue siendo la cuota", () => {
  const cinco = [1, 5, 12, 20, 30].map(dias => ({ atraso: dias, saldo: 2000, vencido: 100 }));
  const c5 = C.resumenAtraso(cinco);
  assert.equal(c5.g30.n, 5);
  assert.equal(c5.g30.saldo, 10000);
  assert.equal(c5.g30.vencido, 500);
  assert.equal(c5.g60.n, 0);
  assert.equal(c5.g60.saldo, 0);
  assert.equal(c5.g90.n, 0);
  assert.equal(c5.total.n, 5);
  assert.equal(c5.total.saldo, 10000);
  assert.equal(c5.total.vencido, 500);

  const libro = C.resumenAtraso([
    { nombre: "A", atraso: 10, saldo: 2000, vencido: 180 },
    { nombre: "B", atraso: 31, saldo: 3000, vencido: 400 },
    { nombre: "C", atraso: 60, saldo: 1500.25, vencido: 250.1 },
    { nombre: "D", atraso: 61, saldo: 8000, vencido: 900 },
    { nombre: "E", atraso: 120, saldo: 1200.1, vencido: 100.05 },
    { nombre: "Al dia", atraso: 0, saldo: 50000, vencido: 0 },
    { nombre: "Cerrada", etapa: "cerrado", atraso: 40, saldo: 9000, vencido: 800 },
    { nombre: "Postventa", etapa: "postventa", atraso: 8, saldo: 300, vencido: 40 },
    ["par", { atraso: 45, saldo: 10.1, vencido: 1.2 }]
  ]);
  assert.equal(libro.g30.n, 2);
  assert.equal(libro.g30.saldo, 2300);
  assert.equal(libro.g30.vencido, 220);
  assert.equal(libro.g60.n, 3);
  assert.equal(libro.g60.saldo, 4510.35);
  assert.equal(libro.g60.vencido, 651.3);
  assert.equal(libro.g90.n, 2);
  assert.equal(libro.g90.saldo, 9200.1);
  assert.equal(libro.g90.vencido, 1000.05);
  assert.equal(libro.total.n, 7);
  assert.equal(libro.total.saldo, 16010.45);
  assert.equal(libro.total.vencido, 1871.35);
  assert.equal(libro.total.saldo, libro.g30.saldo + libro.g60.saldo + libro.g90.saldo);
  assert.equal(libro.total.vencido, libro.g30.vencido + libro.g60.vencido + libro.g90.vencido);
  assert.equal(libro.total.saldo < 16010.45 + 50000, true);
  assert.equal(libro.total.saldo < 16010.45 + 9000, true);

  const sinCuota = C.resumenAtraso([{ atraso: 15, saldo: 2000, vencido: 0 }]);
  assert.equal(sinCuota.g30.vencido, 0);
  assert.equal(sinCuota.g30.saldo, 2000);

  const sinCampo = C.resumenAtraso([{ atraso: 10, saldo: 500 }]);
  assert.equal(sinCampo.g30.vencido, 500);
  assert.equal(sinCampo.g30.saldo, 500);

  const soloCuota = C.resumenAtraso([{ atraso: 10, vencido: 80, saldo: 0, balance: 99999 }]);
  assert.equal(soloCuota.g30.vencido, 80);
  assert.equal(soloCuota.g30.saldo, 0);

  assert.equal(C.resumenAtraso([{ atraso: 30, saldo: 1, vencido: 1 }]).g30.n, 1);
  assert.equal(C.resumenAtraso([{ atraso: 31, saldo: 1, vencido: 1 }]).g60.n, 1);
  assert.equal(C.resumenAtraso([{ atraso: 60, saldo: 1, vencido: 1 }]).g60.n, 1);
  assert.equal(C.resumenAtraso([{ atraso: 61, saldo: 1, vencido: 1 }]).g90.n, 1);
  assert.equal(C.resumenAtraso([{ atraso: -4, saldo: 80, vencido: 80 }]).total.n, 0);

  const vacio = C.resumenAtraso([]);
  assert.equal(vacio.total.n, 0);
  assert.equal(vacio.total.saldo, 0);
  assert.equal(vacio.total.vencido, 0);
  assert.equal(vacio.g30.saldo, 0);
  assert.equal(C.resumenAtraso(null).total.n, 0);

  const orig = { atraso: 5, saldo: 2000, vencido: 100 };
  C.resumenAtraso([orig]);
  assert.equal(orig.saldo, 2000);
  assert.equal(orig.vencido, 100);

  const neg = C.resumenAtraso([{ atraso: 20, saldo: -5, vencido: -8 }]);
  assert.equal(neg.g30.saldo, 0);
  assert.equal(neg.g30.vencido, 0);
  assert.equal(neg.g30.n, 1);
});

test("quien ya está en Recomprados sale de 61+ y no suma en el atraso activo", () => {
  const cuentas = [
    ["deniss", { nombre: "Deniss", cuenta: "111", atraso: 95, saldo: 8000, vencido: 900, notasHy: "financiado por el distribuidor" }],
    ["otra", { nombre: "Otra", cuenta: "2906-2995", atraso: 80, saldo: 1500, vencido: 200 }],
    ["sigue", { nombre: "Sigue", cuenta: "55556666", atraso: 70, saldo: 2000, vencido: 100 }],
    ["mes", { nombre: "Solo carta", cuenta: "44445555", atraso: 61, saldo: 3000, vencido: 250, notasHy: "charge back letter" }],
    ["g30ok", { nombre: "Al día de cuota", cuenta: "33334444", atraso: 12, saldo: 2000, vencido: 80 }],
    ["g30ya", { nombre: "Ya recomprada joven", cuenta: "7777-8888", atraso: 10, saldo: 500, vencido: 40 }]
  ];
  const recomp = {
    "29062995": { id: "29062995", cuenta: "2906-2995", ccliId: "deniss", resultado: "pagando", saldo: 8000 },
    "77778888": { cuenta: "77778888", resultado: "sin_contactar", saldo: 500 }
  };
  const idx = C.indiceRecompra(recomp);
  assert.equal(C.estaEnRecomprados(cuentas[0][1], "deniss", idx), true);
  assert.equal(C.estaEnRecomprados(cuentas[1][1], "otra", idx), true);
  assert.equal(C.estaEnRecomprados(cuentas[2][1], "sigue", idx), false);
  assert.equal(C.estaEnRecomprados(cuentas[3][1], "mes", idx), false);
  assert.equal(C.estaEnRecomprados({ cuenta: "12" }, "x", C.indiceRecompra({ ab12cd: { cuenta: "", ccliId: "" } })), false);

  const r = C.resumenAtraso(cuentas, recomp);
  assert.equal(r.g90.n, 2);
  assert.equal(r.g90.saldo, 5000);
  assert.equal(r.g90.vencido, 350);
  assert.equal(r.g30.n, 1);
  assert.equal(r.g30.saldo, 2000);
  assert.equal(r.g30.vencido, 80);
  assert.equal(r.g60.n, 0);
  assert.equal(r.total.n, 3);
  assert.equal(r.total.saldo, 7000);
  assert.equal(r.total.vencido, 430);
  assert.equal(r.total.saldo < 7000 + 8000, true);
  assert.equal(r.total.saldo < 7000 + 1500, true);
  assert.equal(r.total.saldo < 7000 + 500, true);

  const sinLista = C.resumenAtraso(cuentas);
  assert.equal(sinLista.g90.n, 4);
  assert.equal(sinLista.g90.saldo, 14500);
  assert.equal(sinLista.g90.vencido, 1450);
  assert.equal(sinLista.total.saldo, 14500 + 2000 + 500);

  const porId = C.resumenAtraso(
    [["cli-1", { cuenta: "99990000", atraso: 100, saldo: 4000, vencido: 10 }]],
    [{ id: "doc-sin-digitos", ccliId: "cli-1", cuenta: "" }]
  );
  assert.equal(porId.g90.n, 0);
  assert.equal(porId.total.saldo, 0);
  assert.equal(porId.total.vencido, 0);
});

test("cobranza muestra el saldo total atrasado junto al monto vencido, sin pestaña nueva y sin tocar Pagos", () => {
  const root = path.join(__dirname, "..");
  const ver = fs.readFileSync(path.join(root, "version.txt"), "utf8").trim();
  const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const html = fs.readFileSync(path.join(root, "cobranza/index.html"), "utf8");
  assert.match(index, new RegExp('const APP_VER = "' + ver + '"'));
  assert.match(html, new RegExp("logic\\.js\\?v=" + ver));
  assert.equal(html.includes("Saldo total atrasado"), true);
  assert.equal(html.includes(">Monto vencido<"), true);
  assert.equal(html.includes("Total atrasado"), true);
  assert.equal(html.includes("cuotas atrasadas"), true);
  assert.equal(html.includes("deuda de estas cuentas, no la cuota"), true);
  assert.equal(html.includes("Quien ya está en Recomprados no sale en 61+ ni suma en estos totales."), true);
  assert.equal(html.includes("Quien ya está en Recomprados no sale en esta lista."), true);
  assert.equal(html.includes("estaEnRecomprados"), true);
  const menuStart = html.indexOf("const MENU = ");
  const menu = html.slice(menuStart, html.indexOf(";", menuStart));
  assert.equal((menu.match(/\["/g) || []).length, 10);
  assert.equal(menu.includes('["pagos","Pagos/Actividad"'), true);
  assert.equal(menu.includes("Saldo"), false);
  const pagos = html.slice(html.indexOf("function vPagos("), html.indexOf("function notasTarjeta("));
  assert.equal(pagos.includes("resumenAtraso"), false);
  assert.equal(pagos.includes("Saldo total"), false);
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m, n = 0;
  while ((m = re.exec(html))) {
    if (/\bsrc\s*=/i.test(m[1] || "")) continue;
    if (!m[2].trim()) continue;
    n += 1;
    assert.doesNotThrow(() => { new Function(m[2]); }, "el script de cobranza no parsea");
  }
  assert.equal(n >= 1, true);
});

test("la fecha de entrega del paquete se lee en español y no se confunde con la orden", () => {
  const hoy = "2026-12-19";
  assert.equal(C.fmtEntregaPaquete("2026-12-19", hoy), "Hoy · 19 dic");
  assert.equal(C.fmtEntregaPaquete("2026-12-20", hoy), "Mañana · 20 dic");
  assert.equal(C.fmtEntregaPaquete("2026-12-22", hoy), "Mar 22 dic");
  assert.equal(C.fmtEntregaPaquete("2026-11-28", hoy), "Sáb 28 nov");
  assert.equal(C.fmtEntregaPaquete("", hoy), "Sin fecha");
  assert.equal(C.fmtDiaCorto("2026-12-12"), "12 dic");
  assert.equal(C.fmtSeccionEntrega("2026-12-19", hoy), "Hoy · Sáb 19 dic");
  assert.equal(C.fmtSeccionEntrega("2026-12-20", hoy), "Mañana · Dom 20 dic");
  assert.equal(C.fmtSeccionEntrega("2026-12-22", hoy), "Mar 22 dic");
  assert.equal(C.fmtSeccionEntrega("2026-12-24", hoy), "Jue 24 dic");
  assert.equal(C.fmtSeccionEntrega("2026-12-28", hoy), "Lun 28 dic");
});

test("los paquetes próximos no se mezclan con noviembre ni con los ya entregados", () => {
  const hoy = "2026-12-19";
  assert.equal(C.grupoPaquete({ entrega: "2026-12-19" }, hoy), "hoy");
  assert.equal(C.grupoPaquete({ entrega: "2026-12-20" }, hoy), "semana");
  assert.equal(C.grupoPaquete({ entrega: "2026-12-22" }, hoy), "luego");
  assert.equal(C.grupoPaquete({ entrega: "2026-11-28" }, hoy), "pasada");
  assert.equal(C.grupoPaquete({ entrega: "" }, hoy), "sinfecha");
  assert.equal(C.grupoPaquete({ entrega: "2026-12-19", entregado: true }, hoy), "entregado");
  assert.equal(C.vistaPaquete({ entrega: "2026-11-28", entregado: false }, "proximos", hoy), false);
  assert.equal(C.vistaPaquete({ entrega: "2026-11-28", entregado: false }, "pendientes", hoy), true);
  assert.equal(C.vistaPaquete({ entrega: "2026-12-22", entregado: false }, "entregas", hoy), true);
  assert.equal(C.vistaPaquete({ entrega: "2026-12-10", entregado: true, recibio: false }, "pendientes", hoy), true);
  assert.equal(C.vistaPaquete({ entrega: "2026-12-10", entregado: true, recibio: true }, "entregados", hoy), true);
  assert.equal(C.vistaPaquete({ entrega: "2026-12-10", entregado: true, recibio: true }, "pendientes", hoy), false);
  const dias = C.gruposPorFechaEntrega([
    ["a", { entrega: "2026-12-24" }],
    ["b", { entrega: "2026-12-19" }],
    ["c", { entrega: "2026-12-22" }],
    ["d", { entrega: "2026-12-20" }],
    ["e", { entrega: "2026-12-22" }]
  ], hoy);
  assert.deepEqual(dias.map(g => g.titulo), ["Hoy · Sáb 19 dic", "Mañana · Dom 20 dic", "Mar 22 dic", "Jue 24 dic"]);
  assert.equal(dias[2].rows.length, 2);
});

test("postventa separa orden y entrega, sin pestaña nueva y sin tocar Pagos", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "cobranza/index.html"), "utf8");
  assert.equal(html.includes("Entrega del paquete"), true);
  assert.equal(html.includes("Entregas por fecha"), true);
  assert.equal(html.includes("data-pfiltro"), true);
  assert.equal(html.includes("Llegan hoy"), true);
  const postVista = html.slice(html.indexOf("function vPost("), html.indexOf("function vPagos("));
  assert.equal(postVista.includes("Esta semana"), false);
  assert.equal(postVista.includes("Órdenes"), true);
  assert.equal(html.includes("Nueva orden"), true);
  assert.equal(html.includes("Importar órdenes"), true);
  assert.equal(html.includes("Transferir al emprendedor"), true);
  assert.equal(html.includes('id="add-ord"'), true);
  assert.equal(html.includes("data-pvista"), true);
  const menuStart = html.indexOf("const MENU = ");
  const menu = html.slice(menuStart, html.indexOf(";", menuStart));
  assert.equal((menu.match(/\["/g) || []).length, 10);
  const pagos = html.slice(html.indexOf("function vPagos("), html.indexOf("function notasTarjeta("));
  assert.equal(pagos.includes("Próximos paquetes"), false);
  assert.equal(pagos.includes("Entrega del paquete"), false);
  const post = html.slice(html.indexOf("function filaOrden("), html.indexOf("function vPagos("));
  assert.equal(post.includes("bloqueOrden"), true);
  assert.equal(post.includes("bloqueEntrega"), true);
  assert.equal(html.includes('S.db.collection("cpost").onSnapshot'), true);
  assert.equal((html.match(/collection\("cpost"\)\.onSnapshot/g) || []).length, 1);
});
