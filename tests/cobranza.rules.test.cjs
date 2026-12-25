const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, addDoc, getDocs, collectionGroup, arrayUnion, query, where } = require("firebase/firestore");

let env, owner, bot, aris, milady, otra, stranger;

const OWNER = "lunatikatgroup@gmail.com";

function db(ctx) { return ctx.firestore(); }

function act(by, extra) {
  return Object.assign({
    by: by, at: Date.now(), tipo: "llamada", resultado: "no", mensaje: "no contestó", clientId: "ana", quien: by, byName: by
  }, extra);
}
function card(by, extra) {
  return Object.assign({
    clientId: "ana", cliente: "Ana", titular: "Ana Lopez", numero: "4111111111111111",
    exp: "12/28", zip: "92101", notas: "", updatedAt: Date.now(), by: by
  }, extra);
}
function orden(by, extra) {
  return Object.assign({
    clientId: "ana", nombre: "Ana", tel: "6195550101", email: "", producto: "Olla", pedido: "",
    carrier: "UPS", tracking: "1Z999", entrega: "2026-11-25", entregado: false, recibio: false,
    recibioAt: 0, recibioBy: "", autopay: false, autopayFecha: "", autopayMetodo: "", notas: "",
    createdAt: Date.now(), updatedAt: Date.now(), by: by
  }, extra);
}
function pago(by, extra) {
  return Object.assign({
    clientId: "ana", nombre: "Ana", fecha: "2026-11-25", at: Date.now(), monto: 40,
    metodo: "link", by: by, nota: "", quien: by
  }, extra);
}
function pedido(by, extra) {
  return Object.assign({
    clientId: "ana", nombre: "Ana", status: "pendiente", url: "", askedBy: by, askedAt: Date.now(),
    filledBy: "", filledAt: 0, nota: ""
  }, extra);
}

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: "lunaya-demo",
    firestore: { rules: fs.readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 }
  });
  owner = env.authenticatedContext("kat", { email: OWNER });
  bot = env.authenticatedContext("bot1", { email: "bot@example.com" });
  aris = env.authenticatedContext("aris", { email: "arisbel@example.com" });
  milady = env.authenticatedContext("milady", { email: "milady@example.com" });
  otra = env.authenticatedContext("otra", { email: "otra@example.com" });
  stranger = env.authenticatedContext("x", { email: "x@example.com" });
});

test.after(async () => { if (env) await env.cleanup(); });

test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = db(ctx);
    await setDoc(doc(d, "members/bot1"), { role: "bot", jefe: "kat" });
    await setDoc(doc(d, "members/aris"), { role: "tele", name: "Arisbel", email: "arisbel@example.com" });
    await setDoc(doc(d, "members/milady"), { role: "tele", name: "Milady", email: "milady@example.com" });
    await setDoc(doc(d, "members/otra"), { role: "tele", name: "Otra", email: "otra@example.com" });
    await setDoc(doc(d, "members/kat"), { role: "admin" });
    await setDoc(doc(d, "cconfig/main"), {
      staff: {
        "arisbel@example.com": { name: "Arisbel", roles: ["g30"] },
        "milady@example.com": { name: "Milady", roles: ["g60"] },
        "otra@example.com": { name: "Otra", roles: ["post"] }
      },
      tarjetas: ["aris", "milady", "bot1"]
    });
    await setDoc(doc(d, "ccli/ana"), { nombre: "Ana", atraso: 12, skip: false, saldo: 100, payLink: "" });
    await setDoc(doc(d, "ccli/skipme"), { nombre: "Skip", atraso: 20, skip: true, payLink: "" });
  });
});

test("quien está en el equipo puede leer la configuración de cobranza", async () => {
  await assertSucceeds(getDoc(doc(db(aris), "cconfig/main")));
  await assertSucceeds(getDoc(doc(db(milady), "cconfig/main")));
  await assertFails(getDoc(doc(db(env.unauthenticatedContext()), "cconfig/main")));
});

test("solo cobranza no lee telemarketing y solo la dueña quita el área", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = db(ctx);
    await setDoc(doc(d, "members/solo"), { role: "tele", sinTele: true, email: "solo@example.com" });
    await setDoc(doc(d, "members/andres"), { role: "admin", email: "andres@example.com" });
    await setDoc(doc(d, "appts/a1"), { teleId: "aris", socioId: "kat" });
    await setDoc(doc(d, "cconfig/main"), { staff: { "solo@example.com": { name: "Solo", roles: [] } } }, { merge: true });
  });
  const solo = env.authenticatedContext("solo", { email: "solo@example.com" });
  const andres = env.authenticatedContext("andres", { email: "andres@example.com" });
  await assertSucceeds(getDoc(doc(db(solo), "ccli/ana")));
  await assertSucceeds(getDoc(doc(db(solo), "cconfig/main")));
  await assertFails(getDoc(doc(db(solo), "appts/a1")));
  await assertSucceeds(getDoc(doc(db(aris), "appts/a1")));
  await assertFails(updateDoc(doc(db(bot), "members/aris"), { sinTele: true }));
  await assertFails(updateDoc(doc(db(andres), "members/aris"), { sinTele: true }));
  await assertSucceeds(updateDoc(doc(db(owner), "members/solo"), { sinTele: false }));
});

test("quien no está en el equipo no lee cuentas", async () => {
  await assertFails(getDoc(doc(db(stranger), "ccli/ana")));
  await assertFails(getDocs(collection(db(stranger), "ccli")));
});

test("el equipo y el bot leen y escriben cuentas, y solo la dueña borra", async () => {
  await assertSucceeds(getDoc(doc(db(aris), "ccli/ana")));
  await assertSucceeds(setDoc(doc(db(bot), "ccli/nueva"), { nombre: "Nueva", atraso: 4, skip: false, payLink: "", by: "bot@example.com" }));
  await assertSucceeds(updateDoc(doc(db(milady), "ccli/ana"), { atraso: 15 }));
  await assertFails(deleteDoc(doc(db(bot), "ccli/ana")));
  await assertFails(deleteDoc(doc(db(aris), "ccli/ana")));
  await assertSucceeds(deleteDoc(doc(db(owner), "ccli/ana")));
});

test("en skip igual se puede guardar el link y el pago", async () => {
  await assertSucceeds(updateDoc(doc(db(bot), "ccli/skipme"), { payLink: "https://pay.example/a" }));
  await assertSucceeds(addDoc(collection(db(milady), "cpagos"), pago("milady@example.com", { clientId: "skipme" })));
  await assertSucceeds(addDoc(collection(db(aris), "clinkreq"), pedido("arisbel@example.com", { clientId: "skipme" })));
  await assertSucceeds(addDoc(collection(db(bot), "ccli/skipme/act"), act("bot@example.com", { clientId: "skipme", resultado: "pago" })));
});

test("el bot guarda la carta de charge back y las referencias en la cuenta", async () => {
  await assertSucceeds(updateDoc(doc(db(bot), "ccli/ana"), {
    fechaChargeBack: "2026-11-29",
    referencias: [{ nombre: "Carlos Nicolas", tel: "6193666416" }],
    nivel: 9,
    pagos: 8
  }));
});

test("la cuenta no acepta datos de tarjeta", async () => {
  await assertFails(updateDoc(doc(db(bot), "ccli/ana"), { cvv: "123" }));
  await assertFails(updateDoc(doc(db(bot), "ccli/ana"), { numero: "4111111111111111" }));
});

test("las tarjetas las ve quien Katerine marcó, ella siempre, y el bot nunca", async () => {
  await assertSucceeds(setDoc(doc(db(aris), "ctarjetas/c1"), card("arisbel@example.com")));
  await assertSucceeds(getDoc(doc(db(milady), "ctarjetas/c1")));
  await assertSucceeds(getDoc(doc(db(owner), "ctarjetas/c1")));
  await assertFails(getDoc(doc(db(bot), "ctarjetas/c1")));
  await assertFails(getDocs(collection(db(bot), "ctarjetas")));
  await assertFails(getDoc(doc(db(otra), "ctarjetas/c1")));
  await assertFails(setDoc(doc(db(bot), "ctarjetas/c2"), card("bot@example.com")));
  await assertFails(setDoc(doc(db(aris), "ctarjetas/c3"), card("arisbel@example.com", { cvv: "123" })));
  await assertFails(setDoc(doc(db(aris), "ctarjetas/c4"), card("arisbel@example.com", { numero: "4111 1111 1111 1111" })));
  await assertFails(deleteDoc(doc(db(milady), "ctarjetas/c1")));
  await assertSucceeds(deleteDoc(doc(db(owner), "ctarjetas/c1")));
});

test("el bot no cambia la lista de tarjetas ni la configuración", async () => {
  await assertFails(updateDoc(doc(db(bot), "cconfig/main"), { tarjetas: ["bot1"] }));
  await assertFails(setDoc(doc(db(milady), "cconfig/main"), { tarjetas: ["milady"] }, { merge: true }));
  await assertSucceeds(setDoc(doc(db(owner), "cconfig/main"), { tarjetas: ["aris"] }, { merge: true }));
});

test("el vendedor lo cambia la dueña y el bot no", async () => {
  await assertSucceeds(updateDoc(doc(db(owner), "ccli/ana"), { vendedorId: "rebeca", vendedorNombre: "Rebeca", changedBy: OWNER, changedAt: Date.now() }));
  await assertFails(updateDoc(doc(db(bot), "ccli/ana"), { vendedorNombre: "Otra" }));
  await assertFails(updateDoc(doc(db(aris), "ccli/ana"), { vendedorId: "x", vendedorNombre: "X" }));
  await assertSucceeds(updateDoc(doc(db(bot), "ccli/ana"), { atraso: 9 }));
  await assertFails(setDoc(doc(db(bot), "ccli/botcli"), { nombre: "Bot", vendedorId: "rebeca", vendedorNombre: "Rebeca", by: "bot@example.com" }));
});

test("el bot anota pagos automáticos y agenda, y no los borra", async () => {
  const fila = { clientId: "ana", nombre: "Ana", cuenta: "9", dia: 15, fecha: "", monto: 80, metodo: "tarjeta", notas: "", by: "bot@example.com", updatedAt: Date.now() };
  const cita = { fecha: "2026-11-26", hora: "09:00", clientId: "ana", nombre: "Ana", tipo: "llamar", asignada: "arisbel@example.com", notas: "", estado: "pendiente", by: "bot@example.com", createdAt: Date.now(), hechoAt: 0 };
  const ref = await assertSucceeds(addDoc(collection(db(bot), "cautopago"), fila));
  await assertSucceeds(getDoc(doc(db(aris), ref.path)));
  await assertFails(deleteDoc(ref));
  await assertFails(getDoc(doc(db(stranger), ref.path)));
  const ag = await assertSucceeds(addDoc(collection(db(bot), "cagenda"), cita));
  await assertFails(deleteDoc(ag));
  await assertSucceeds(setDoc(doc(db(bot), "cautolink/main"), { url: "https://docs.google.com/spreadsheets/d/abc", by: "bot@example.com", updatedAt: Date.now() }));
});

function ficha(by, extra) {
  return Object.assign({
    cuenta: "10000001", nombre: "Ana Ejemplo", tel: "6195550101", correo: "ana@example.com",
    direccion: "123 Main", nivel: 9, pagos: 7, ultimoPago: "2026-11-01", saldo: 0,
    emprendedor: "Rebeca", califica: true, motivo: "", by: by,
    status: "nuevo", notes: "", socioId: "", apptId: "", intentos: []
  }, extra);
}

test("el nivel de crédito lo ve la operación de Katerine y lo importa el bot", async () => {
  const andres = env.authenticatedContext("andres", { email: "andres@example.com" });
  const dist = env.authenticatedContext("dist", { email: "dist@example.com" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, "members/andres"), { role: "admin", name: "Andrés" });
    await setDoc(doc(d, "members/dist"), { role: "tele", upline: "otro", name: "De un distribuidor" });
  });
  await assertSucceeds(setDoc(doc(db(owner), "hcredito/10000001"), ficha("kat")));
  await assertSucceeds(getDoc(doc(db(aris), "hcredito/10000001")));
  await assertSucceeds(updateDoc(doc(db(aris), "hcredito/10000001"), { intentos: arrayUnion({ at: 1, by: "aris", r: "nc" }), status: "nuevo", statusAt: 1 }));
  await assertSucceeds(updateDoc(doc(db(aris), "hcredito/10000001"), { creditoDisponible: 1500, debe: 200, cuota: 40 }));
  await assertFails(updateDoc(doc(db(aris), "hcredito/10000001"), { nombre: "Otro nombre" }));
  await assertFails(getDoc(doc(db(stranger), "hcredito/10000001")));
  await assertFails(getDoc(doc(db(andres), "hcredito/10000001")));
  await assertFails(getDoc(doc(db(dist), "hcredito/10000001")));
  await assertSucceeds(setDoc(doc(db(bot), "hcredito/10000002"), ficha("bot1", { cuenta: "10000002", nombre: "Luis Ejemplo", nivel: 8, pagos: 5, califica: false, motivo: "Faltan pagos." })));
  await assertFails(deleteDoc(doc(db(bot), "hcredito/10000002")));
  await assertSucceeds(deleteDoc(doc(db(owner), "hcredito/10000002")));
  await assertFails(updateDoc(doc(db(bot), "hcredito/10000001"), { status: "llamado" }));
});

test("la lista del portal la ve la telemarketer y no el público", async () => {
  const fila = {
    lista: "filtros", mes: "2026-11", cuenta: "1001", nombre: "Ana Ejemplo", tel: "6195550101", tel2: "",
    direccion: "", producto: "Filtro", vence: "",
    saldo: 0, cumple: "", promo: "", detalle: "", estado: "", accion: "", by: "kat", updatedAt: Date.now(),
    status: "nuevo", notes: "", sigue: "", statusAt: 0, intentos: []
  };
  await assertSucceeds(setDoc(doc(db(owner), "portallists/filtros_2026-11_1001"), fila));
  await assertSucceeds(getDoc(doc(db(aris), "portallists/filtros_2026-11_1001")));
  await assertFails(getDoc(doc(db(stranger), "portallists/filtros_2026-11_1001")));
  await assertSucceeds(getDoc(doc(db(bot), "portallists/filtros_2026-11_1001")));
  await assertSucceeds(setDoc(doc(db(bot), "portallists/mant_2026-11_1003"), Object.assign({}, fila, { lista: "mant", cuenta: "1003", by: "bot1" })));
  await assertSucceeds(getDoc(doc(db(owner), "portallists/mant_2026-11_1003")));
  const direccion = env.authenticatedContext("dir2", { email: "dir2@example.com" });
  const andres = env.authenticatedContext("andres", { email: "andres@example.com" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, "members/dir2"), { role: "admin", name: "Dirección" });
    await setDoc(doc(d, "members/andres"), { role: "socio", leadsPropios: true, name: "Andrés Mantilla" });
  });
  // Desde el 30 nov 2026 otro director ya no ve las listas de Katerine: tiene las suyas en su perfil
  await assertFails(getDoc(doc(db(direccion), "portallists/filtros_2026-11_1001")));
  await assertFails(getDoc(doc(db(andres), "portallists/filtros_2026-11_1001")));
  await assertFails(setDoc(doc(db(aris), "portallists/filtros_2026-11_1002"), fila));
  await assertFails(deleteDoc(doc(db(bot), "portallists/filtros_2026-11_1001")));
  await assertSucceeds(updateDoc(doc(db(aris), "portallists/filtros_2026-11_1001"), {
    status: "seguimiento", notes: "volver a llamar", sigue: "2026-12-01", statusAt: Date.now(), updatedAt: Date.now(),
    intentos: arrayUnion({ at: Date.now(), by: "aris", r: "nc" })
  }));
  await assertFails(updateDoc(doc(db(aris), "portallists/filtros_2026-11_1001"), { tel: "0000000000" }));
});

test("quitar de la lista solo lo hacen la dueña y el bot, y el Excel no lo revive", async () => {
  const fila = {
    lista: "cumple", mes: "2026-11", cuenta: "2001", nombre: "Ana Ejemplo", tel: "6195550101", tel2: "",
    direccion: "123 Main", producto: "", vence: "",
    saldo: 0, cumple: "11-06", promo: "", detalle: "", estado: "", accion: "", by: "kat", updatedAt: 1,
    status: "nuevo", notes: "", sigue: "", statusAt: 0, intentos: []
  };
  const cuando = 1700000000000;
  const marca = { quitado: true, quitadoMotivo: "recomprado", quitadoPor: "bot1", quitadoAt: cuando, updatedAt: cuando };
  await assertSucceeds(setDoc(doc(db(owner), "portallists/cumple_2026-11_2001"), fila));
  await assertFails(updateDoc(doc(db(aris), "portallists/cumple_2026-11_2001"), Object.assign({}, marca, { quitadoPor: "aris" })));
  const direccion = env.authenticatedContext("dir2", { email: "dir2@example.com" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(db(ctx), "members/dir2"), { role: "admin", name: "Dirección" });
  });
  await assertFails(updateDoc(doc(db(direccion), "portallists/cumple_2026-11_2001"), Object.assign({}, marca, { quitadoPor: "dir2" })));
  await assertFails(updateDoc(doc(db(bot), "portallists/cumple_2026-11_2001"), Object.assign({}, marca, { quitadoMotivo: "no-vale" })));
  await assertSucceeds(updateDoc(doc(db(bot), "portallists/cumple_2026-11_2001"), marca));
  await assertFails(updateDoc(doc(db(owner), "portallists/cumple_2026-11_2001"), { quitado: false, updatedAt: 2 }));
  await assertSucceeds(setDoc(doc(db(owner), "portallists/cumple_2026-11_2001"), {
    tel: "6195550108", by: "kat", updatedAt: 3,
    quitado: true, quitadoMotivo: "recomprado", quitadoPor: "bot1", quitadoAt: cuando
  }, { merge: true }));
  await assertFails(setDoc(doc(db(bot), "portallists/cumple_2026-11_2001"), { quitado: false, by: "bot1", updatedAt: 4 }, { merge: true }));
  await assertSucceeds(setDoc(doc(db(owner), "portallists/cumple_2026-11_2002"), Object.assign({}, fila, { cuenta: "2002" })));
  await assertSucceeds(updateDoc(doc(db(owner), "portallists/cumple_2026-11_2002"), {
    quitado: true, quitadoMotivo: "atrasado", quitadoPor: "kat", quitadoAt: cuando, updatedAt: cuando
  }));
});

function deposito(by, extra) {
  return Object.assign({
    cliente: "Ana Ejemplo", cuenta: "20000001", telefono: "6195550101", monto: 250,
    fecha: "2026-11-01", emprendedor: "Rebeca", estado: "pendiente", notas: "",
    actualizado: Date.now(), by: by
  }, extra);
}

test("los depósitos los ven Dirección y el bot, no el distribuidor", async () => {
  const andres = env.authenticatedContext("andres", { email: "andres@example.com" });
  const dist = env.authenticatedContext("dist", { email: "dist@example.com" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, "members/andres"), { role: "admin", name: "Andrés" });
    await setDoc(doc(d, "members/dist"), { role: "socio", tipo: "Socio distribuidor", name: "Distribuidor" });
  });
  await assertSucceeds(setDoc(doc(db(owner), "depositospendientes/20000001"), deposito("kat")));
  await assertSucceeds(getDoc(doc(db(andres), "depositospendientes/20000001")));
  await assertSucceeds(updateDoc(doc(db(andres), "depositospendientes/20000001"), { estado: "pagado", actualizado: Date.now(), by: "andres" }));
  await assertSucceeds(setDoc(doc(db(bot), "depositospendientes/20000002"), deposito("bot1", { cuenta: "20000002", cliente: "Luis Ejemplo" })));
  await assertFails(getDoc(doc(db(stranger), "depositospendientes/20000001")));
  await assertFails(getDoc(doc(db(aris), "depositospendientes/20000001")));
  await assertFails(getDoc(doc(db(dist), "depositospendientes/20000001")));
  await assertFails(deleteDoc(doc(db(bot), "depositospendientes/20000002")));
  await assertSucceeds(deleteDoc(doc(db(owner), "depositospendientes/20000002")));
});

test("los abonos y la agenda caben en el mismo depósito y no abren la lista a otros roles", async () => {
  const dist = env.authenticatedContext("dist", { email: "dist@example.com" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, "members/dist"), { role: "socio", tipo: "Socio distribuidor", name: "Distribuidor" });
  });
  await assertSucceeds(setDoc(doc(db(owner), "depositospendientes/20000003"), deposito("kat", { cuenta: "20000003" })));
  await assertSucceeds(updateDoc(doc(db(owner), "depositospendientes/20000003"), {
    abonos: [{ fecha: "2026-12-01", monto: 150, nota: "primer abono" }, { fecha: "2026-12-19", monto: 200, nota: "" }],
    proximaFecha: "2027-01-19", frecuencia: "mensual", abonoAcordado: 200,
    actualizado: Date.now(), by: "kat"
  }));
  await assertSucceeds(updateDoc(doc(db(bot), "depositospendientes/20000003"), {
    proximaFecha: "2027-02-19", actualizado: Date.now(), by: "bot1"
  }));
  await assertFails(updateDoc(doc(db(owner), "depositospendientes/20000003"), {
    frecuencia: "anual", actualizado: Date.now(), by: "kat"
  }));
  await assertFails(updateDoc(doc(db(owner), "depositospendientes/20000003"), {
    abonos: "no-es-lista", actualizado: Date.now(), by: "kat"
  }));
  await assertFails(getDoc(doc(db(dist), "depositospendientes/20000003")));
  await assertFails(getDoc(doc(db(aris), "depositospendientes/20000003")));
  await assertSucceeds(deleteDoc(doc(db(owner), "depositospendientes/20000003")));
});

function cancelada(by, extra) {
  return Object.assign({
    orden: "A100", cliente: "Ana Ejemplo", telefono: "6195550101", direccion: "123 Main",
    productos: "Olla", total: 250, fecha_cancelacion: "2026-09-01", razon: "cambió de opinión",
    emprendedor: "Rebeca", estado_seguimiento: "pendiente", notas: "", mal_credito: false,
    actualizado: Date.now(), by: by
  }, extra);
}

test("las ventas canceladas las ven las telemarketers y no el distribuidor", async () => {
  const dist = env.authenticatedContext("dist", { email: "dist@example.com" });
  const andres = env.authenticatedContext("andres", { email: "andres@example.com" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, "members/dist"), { role: "socio", tipo: "Socio distribuidor", name: "Distribuidor" });
    await setDoc(doc(d, "members/andres"), { role: "admin", name: "Andrés" });
  });
  await assertSucceeds(setDoc(doc(db(owner), "ventascanceladas/A100"), cancelada("kat")));
  await assertSucceeds(getDoc(doc(db(aris), "ventascanceladas/A100")));
  await assertSucceeds(updateDoc(doc(db(aris), "ventascanceladas/A100"), { estado_seguimiento: "contactado", notas: "volver a llamar", actualizado: Date.now() }));
  // Otro director (rol admin, no la dueña) ya no ve las canceladas de Katerine
  await assertFails(getDoc(doc(db(andres), "ventascanceladas/A100")));
  await assertSucceeds(setDoc(doc(db(bot), "ventascanceladas/B200"), cancelada("bot1", { orden: "B200", cliente: "Luis Ejemplo" })));
  await assertFails(getDoc(doc(db(stranger), "ventascanceladas/A100")));
  await assertFails(getDoc(doc(db(dist), "ventascanceladas/A100")));
  await assertFails(setDoc(doc(db(aris), "ventascanceladas/C300"), cancelada("aris")));
  await assertFails(deleteDoc(doc(db(bot), "ventascanceladas/B200")));
  await assertFails(setDoc(doc(db(owner), "ventascanceladas/D400"), cancelada("kat", { orden: "D400", mal_credito: true })));
});

test("listar canceladas sin filtro falla; con mal_credito distinto de true sí", async () => {
  await assertSucceeds(setDoc(doc(db(owner), "ventascanceladas/A100"), cancelada("kat")));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "ventascanceladas/Z0"), cancelada("kat", { orden: "Z0", cliente: "Cero", mal_credito: 0 }));
  });
  await assertFails(getDocs(collection(db(owner), "ventascanceladas")));
  const snap = await assertSucceeds(getDocs(query(collection(db(owner), "ventascanceladas"), where("mal_credito", "!=", true))));
  assert.deepEqual(snap.docs.map(d => d.id).sort(), ["A100", "Z0"]);
});

function transferencia(extra) {
  return Object.assign({
    ordenId: "ord1", cliente: "Ana Ejemplo", tel: "6195550101", producto: "Olla", entrega: "2026-11-20",
    emprendedorId: "rebeca", emprendedorNombre: "Rebeca", visita: "", servicio: "", autopago: false,
    notas: "", actualizado: Date.now()
  }, extra);
}

test("el emprendedor solo ve y anota los clientes que le transfirieron", async () => {
  const rebeca = env.authenticatedContext("rebeca", { email: "rebeca@example.com" });
  const otraEmp = env.authenticatedContext("emp2", { email: "emp2@example.com" });
  const tele = env.authenticatedContext("tele2", { email: "tele2@example.com" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, "members/rebeca"), { role: "socio", tipo: "Emprendedor", name: "Rebeca" });
    await setDoc(doc(d, "members/tele2"), { role: "tele", name: "Tele" });
  });
  await assertSucceeds(setDoc(doc(db(owner), "ctransfer/ord1"), transferencia()));
  await assertSucceeds(getDoc(doc(db(rebeca), "ctransfer/ord1")));
  await assertSucceeds(getDoc(doc(db(aris), "ctransfer/ord1")));
  await assertFails(getDoc(doc(db(stranger), "ctransfer/ord1")));
  await assertFails(getDoc(doc(db(tele), "ctransfer/ord1")));
  await assertFails(getDoc(doc(db(otraEmp), "ctransfer/ord1")));
  await assertSucceeds(updateDoc(doc(db(rebeca), "ctransfer/ord1"), { visita: "2026-11-21", servicio: "2026-11-22", autopago: true, notas: "listo", actualizado: Date.now() }));
  await assertFails(updateDoc(doc(db(rebeca), "ctransfer/ord1"), { emprendedorId: "emp2" }));
  await assertFails(setDoc(doc(db(rebeca), "ctransfer/ord2"), transferencia({ ordenId: "ord2" })));
  await assertFails(setDoc(doc(db(bot), "ctransfer/ord3"), transferencia({ ordenId: "ord3" })));
});

test("la distribución de Andrés no ve las cancelaciones de Katerine", async () => {
  const andres = env.authenticatedContext("andres", { email: "andres@example.com" });
  const jorge = env.authenticatedContext("jorge", { email: "jorge@example.com" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, "members/andres"), { role: "socio", tipo: "Socio distribuidor", leadsPropios: true, name: "Andrés Mantilla" });
    await setDoc(doc(d, "members/jorge"), { role: "socio", tipo: "Emprendedor", upline: "andres", name: "Jorge" });
  });
  await assertSucceeds(setDoc(doc(db(owner), "ventascanceladas/A100"), cancelada("kat")));
  await assertFails(getDoc(doc(db(andres), "ventascanceladas/A100")));
  await assertFails(getDoc(doc(db(jorge), "ventascanceladas/A100")));
  const suya = cancelada("jorge", { dist: "andres" });
  await assertSucceeds(setDoc(doc(db(jorge), "members/andres/ventascanceladas/A100"), suya));
  await assertSucceeds(getDoc(doc(db(andres), "members/andres/ventascanceladas/A100")));
  await assertSucceeds(updateDoc(doc(db(jorge), "members/andres/ventascanceladas/A100"), { estado_seguimiento: "cita", notas: "reagendada", actualizado: Date.now() }));
  await assertFails(getDoc(doc(db(owner), "members/andres/ventascanceladas/A100")));
  await assertFails(getDoc(doc(db(aris), "members/andres/ventascanceladas/A100")));
  await assertFails(setDoc(doc(db(jorge), "members/kat/ventascanceladas/A100"), cancelada("jorge", { dist: "kat" })));
});

function prodInv(by, extra) {
  return Object.assign({ codigo: "FP3K", nombre: "Filtro Plus", cantidad: 2, ubicacion: "Bodega", actualizado: Date.now(), by: by }, extra);
}
function movInv(by, extra) {
  return Object.assign({
    fecha: "2026-11-28", codigo: "FP3K", nombre: "Filtro Plus", cantidad: 4, tipo: "entrada",
    razon: "Llegó", cliente: "", pedido: "", anterior: 2, queda: 6, by: by, byName: "Iker", at: Date.now()
  }, extra);
}

test("el inventario lo comparten Katerine, Andrés y el bot", async () => {
  const andres = env.authenticatedContext("andres", { email: "andres@example.com" });
  const jorge = env.authenticatedContext("jorge", { email: "jorge@example.com" });
  const otro = env.authenticatedContext("otroadmin", { email: "otra@admin.example" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, "members/andres"), { role: "socio", tipo: "Socio distribuidor", leadsPropios: true, name: "Andrés Mantilla" });
    await setDoc(doc(d, "members/jorge"), { role: "socio", tipo: "Emprendedor", upline: "andres", name: "Jorge" });
    await setDoc(doc(d, "members/otroadmin"), { role: "admin", name: "Otra dirección" });
  });
  await assertSucceeds(setDoc(doc(db(owner), "inventario/FP3K"), prodInv("kat")));
  await assertSucceeds(getDoc(doc(db(andres), "inventario/FP3K")));
  await assertSucceeds(setDoc(doc(db(bot), "inventarioMov/m1"), movInv("bot1")));
  await assertSucceeds(getDoc(doc(db(andres), "inventarioMov/m1")));
  await assertFails(setDoc(doc(db(bot), "inventarioMov/m2"), movInv("bot1", { queda: 1 })));
  await assertFails(updateDoc(doc(db(owner), "inventarioMov/m1"), { razon: "cambio" }));
  await assertSucceeds(setDoc(doc(db(andres), "inventarioPed/p1"), { estado: "borrador", items: [{ codigo: "FP3K", nombre: "Filtro Plus", cantidad: 4 }], notas: "", creado: 1, actualizado: 1, by: "andres", recibidoAt: 0 }));
  await assertFails(getDoc(doc(db(aris), "inventario/FP3K")));
  await assertFails(getDoc(doc(db(jorge), "inventario/FP3K")));
  await assertFails(getDoc(doc(db(otro), "inventario/FP3K")));
  await assertFails(getDoc(doc(db(stranger), "inventarioPed/p1")));
  await assertFails(setDoc(doc(db(aris), "inventario/FP3K"), prodInv("aris")));
});

function recompra(by, extra) {
  return Object.assign({
    nombre: "Ana Ejemplo", cuenta: "20001", tel: "6195550101", fecha: "2026-01-15",
    monto: 800, saldo: 800, fuente: "financiado-distribuidor", prox: "", responsable: "",
    resultado: "sin_contactar", notas: [], ccliId: "", by: by, createdAt: 1, updatedAt: 1
  }, extra);
}

test("el bot carga recomprados por número de cuenta y no borra el seguimiento", async () => {
  await assertFails(setDoc(doc(db(bot), "crecompra/otra"), recompra("bot@example.com")));
  await assertSucceeds(setDoc(doc(db(bot), "crecompra/20001"), recompra("bot@example.com")));
  await assertSucceeds(getDoc(doc(db(aris), "crecompra/20001")));
  await assertFails(getDoc(doc(db(stranger), "crecompra/20001")));
  await assertSucceeds(updateDoc(doc(db(bot), "crecompra/20001"), { saldo: 100, monto: 800, nombre: "Ana Ejemplo", cuenta: "20001", tel: "6195550101", fecha: "2026-01-15", fuente: "financiado-distribuidor", updatedAt: 3 }));
  await assertFails(updateDoc(doc(db(bot), "crecompra/20001"), { resultado: "acuerdo", updatedAt: 4 }));
  await assertSucceeds(updateDoc(doc(db(aris), "crecompra/20001"), { resultado: "acuerdo", updatedAt: 5 }));
  await assertFails(deleteDoc(doc(db(bot), "crecompra/20001")));
  await assertSucceeds(deleteDoc(doc(db(owner), "crecompra/20001")));
});

function prestamo(by, extra) {
  return Object.assign({
    codigo: "FP3K", nombre: "Filtro Plus", cantidad: 1, quien: "Ana", fecha: "2026-11-01", nota: "",
    estado: "pendiente", creado: 1, actualizado: 1, by: by, byName: "Katerine", cerradoAt: 0, cerradoPor: ""
  }, extra);
}

test("un préstamo lo cierran Katerine o Andrés y no lo ve una telemarketer", async () => {
  const andres = env.authenticatedContext("andres", { email: "andres@example.com" });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "members/andres"), { role: "socio", leadsPropios: true, name: "Andrés Mantilla" });
  });
  await assertSucceeds(setDoc(doc(db(owner), "inventarioPrestamo/p1"), prestamo("kat")));
  await assertSucceeds(getDoc(doc(db(andres), "inventarioPrestamo/p1")));
  await assertSucceeds(getDoc(doc(db(bot), "inventarioPrestamo/p1")));
  await assertFails(getDoc(doc(db(aris), "inventarioPrestamo/p1")));
  await assertFails(setDoc(doc(db(owner), "inventarioPrestamo/p2"), prestamo("kat", { estado: "devuelto" })));
  await assertSucceeds(updateDoc(doc(db(andres), "inventarioPrestamo/p1"), { estado: "devuelto", actualizado: 2, cerradoAt: 2, cerradoPor: "andres" }));
  await assertFails(updateDoc(doc(db(owner), "inventarioPrestamo/p1"), { estado: "no_regreso", actualizado: 3, cerradoAt: 3, cerradoPor: "kat" }));
  await assertFails(updateDoc(doc(db(owner), "inventarioPrestamo/p1"), { quien: "Otra", actualizado: 3, cerradoAt: 3, cerradoPor: "kat", estado: "devuelto" }));
  await assertFails(deleteDoc(doc(db(owner), "inventarioPrestamo/p1")));
  await assertSucceeds(setDoc(doc(db(bot), "inventarioPrestamo/p3"), prestamo("bot1", { byName: "Iker" })));
  await assertSucceeds(updateDoc(doc(db(bot), "inventarioPrestamo/p3"), { estado: "no_regreso", actualizado: 4, cerradoAt: 4, cerradoPor: "bot1" }));
});

test("el bot crea postventa y no la borra", async () => {
  const ref = await assertSucceeds(addDoc(collection(db(bot), "cpost"), orden("bot@example.com")));
  await assertFails(deleteDoc(ref));
  await assertSucceeds(addDoc(collection(db(bot), "ccli/ana/act"), act("bot@example.com")));
  await assertSucceeds(getDocs(collectionGroup(db(bot), "act")));
  await assertFails(getDocs(collectionGroup(db(stranger), "act")));
});
