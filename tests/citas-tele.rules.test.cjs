/* Una tele del programa edita y rehace la cita de otro socio y otra tele,
   aunque el distribuidor la haya quitado y la ficha no tenga tv. No puede borrarla.
   Sí puede marcar el estado de la venta, y solo con los campos de la regla. */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc, updateDoc, deleteDoc } = require("firebase/firestore");

let env;
const ctx = (uid, email) => env.authenticatedContext(uid, { email: email || uid + "@x.com" }).firestore();

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: "lunaya-demo",
    firestore: { rules: fs.readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 }
  });
});
test.after(async () => { if (env) await env.cleanup(); });
test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, "members/lucia"), { role: "tele", name: "Lucia" });
    await setDoc(doc(d, "members/francely"), { role: "tele", name: "Francely" });
    await setDoc(doc(d, "members/jho"), { role: "socio", tipo: "Socio distribuidor", name: "Jhojanna", teleNo: ["lucia"] });
    await setDoc(doc(d, "members/otra"), { role: "socio", name: "Otra", upline: "jho" });
    await setDoc(doc(d, "members/ext"), { role: "tele", name: "Externa", upline: "jho" });
    await setDoc(doc(d, "appts/c1"), { socioId: "otra", teleId: "francely", status: "agendada", sale: false, amount: 0, when: 1000, saleStatus: "pendiente" });
    await setDoc(doc(d, "apptp/c1"), { socioId: "otra", teleId: "francely", client: "Zuleika", phone: "6195550101", city: "Chula Vista", address: "1 Main", notes: "n", dir: false, up: "", tv: false });
  });
});

test("la tele del programa lee y corrige la ficha de una cita ajena", async () => {
  const lucia = ctx("lucia");
  const f = doc(lucia, "apptp/c1");
  await assertSucceeds(getDoc(f));
  await assertSucceeds(updateDoc(f, { client: "Zuleika Recio", phone: "6195550199", city: "National City", address: "2 Main", notes: "llamé" }));
  await assertFails(deleteDoc(doc(lucia, "appts/c1")));
  await assertFails(deleteDoc(f));
});

test("la tele del programa rehace la cita de otra tele y otro socio", async () => {
  const lucia = ctx("lucia");
  await assertSucceeds(updateDoc(doc(lucia, "appts/c1"), {
    when: 2000, status: "agendada", sale: false, amount: 0,
    rehechoPor: "lucia", rehechoAt: 9, teleCredit: "lucia", origen: "tm"
  }));
  await assertSucceeds(updateDoc(doc(lucia, "appts/c1"), {
    saleStatus: "aprobada", saleStatusAt: 10, saleStatusBy: "lucia", aprobadaAt: 10,
    saleLog: [{ at: 10, by: "lucia", t: "Estado: Aprobada" }]
  }));
  await assertSucceeds(updateDoc(doc(lucia, "appts/c1"), { saleStatus: "pendiente", saleStatusBy: "lucia" }));
  await assertSucceeds(updateDoc(doc(lucia, "appts/c1"), { saleStatus: "cancelada", saleStatusBy: "lucia", sinCom: "nivel9" }));
  await assertFails(updateDoc(doc(lucia, "appts/c1"), { saleStatus: "aprobada", saleStatusAt: 13, saleStatusBy: "lucia", aprobadaAt: 13 }));
  await assertFails(updateDoc(doc(lucia, "appts/c1"), {
    saleStatus: "aprobada", saleStatusAt: 13, saleStatusBy: "lucia", nomVenta: "Zuleika"
  }));
});

test("la tele no mueve hacia adelante la fecha de aprobación; sí puede corregirla hacia atrás", async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, "appts/c1"), {
      socioId: "otra", teleId: "francely", status: "hecha", sale: true, amount: 650,
      when: 1000, saleStatus: "aprobada", saleStatusAt: 20, aprobadaAt: 20, saleStatusBy: "lucia"
    });
  });
  const lucia = ctx("lucia");
  await assertFails(updateDoc(doc(lucia, "appts/c1"), { saleStatus: "aprobada", saleStatusAt: 30, saleStatusBy: "lucia" }));
  await assertFails(updateDoc(doc(lucia, "appts/c1"), { aprobadaAt: 30 }));
  await assertSucceeds(updateDoc(doc(lucia, "appts/c1"), { saleStatus: "pendiente", saleStatusBy: "lucia", aprobadaAt: 20 }));
  await assertSucceeds(updateDoc(doc(lucia, "appts/c1"), { saleStatus: "aprobada", saleStatusAt: 20, saleStatusBy: "lucia", aprobadaAt: 20 }));
});

test("corregir el monto de una venta aprobada no exige tocar la fecha", async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, "appts/c1"), {
      socioId: "otra", teleId: "francely", status: "hecha", sale: true, amount: 650,
      when: 1000, saleStatus: "aprobada", saleStatusAt: 20, aprobadaAt: 20, resultAt: 15
    });
  });
  const lucia = ctx("lucia");
  await assertSucceeds(updateDoc(doc(lucia, "appts/c1"), {
    status: "hecha", sale: true, amount: 538.65, saleStatus: "aprobada", resultAt: 15
  }));
});

test("Dirección sí puede corregir la fecha de aprobación", async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, "members/kat"), { role: "admin", name: "Katerine Luna" });
    await setDoc(doc(d, "appts/c1"), {
      socioId: "otra", teleId: "francely", status: "hecha", sale: true, amount: 538.65,
      when: 1000, saleStatus: "aprobada", saleStatusAt: 20, aprobadaAt: 20
    });
  });
  const kat = ctx("kat");
  await assertSucceeds(updateDoc(doc(kat, "appts/c1"), { aprobadaAt: 11, saleStatusAt: 11 }));
});

test("una tele externa no entra a esa ficha ni la rehace", async () => {
  const ext = ctx("ext");
  await assertFails(getDoc(doc(ext, "apptp/c1")));
  await assertFails(updateDoc(doc(ext, "apptp/c1"), { client: "No" }));
  await assertFails(updateDoc(doc(ext, "appts/c1"), { when: 3000, rehechoPor: "ext", rehechoAt: 9, teleCredit: "ext", origen: "tm" }));
  await assertFails(updateDoc(doc(ext, "appts/c1"), { saleStatus: "aprobada", saleStatusAt: 10, saleStatusBy: "ext", saleLog: [] }));
});

test("la tele del programa mueve el seguimiento sin aprobar la venta", async () => {
  const lucia = ctx("lucia");
  await assertSucceeds(updateDoc(doc(lucia, "appts/c1"), { segWhen: 4000, status: "hecha", sale: false, amount: 0 }));
});

test("rehacer una cita regresada, de otro día, y quedarse el crédito", async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, "members/kat"), { role: "admin", name: "Katerine Luna" });
    await setDoc(doc(d, "appts/celia"), {
      socioId: "kat", teleId: "francely", teleCredit: "francely", origen: "tm",
      status: "no_se_hizo", sale: false, amount: 0, when: 1000, vent: 60, saleStatus: "pendiente",
      devuelta: { at: 50, de: "rebeca", st: "no_se_hizo" },
      pendCall: { dia: "2026-11-20", hora: "", at: 40, by: "francely", intentos: 2, hecho: null, log: [] }
    });
  });
  const lucia = ctx("lucia");
  const manana = Date.parse("2026-11-19T18:00:00-08:00");
  await assertSucceeds(updateDoc(doc(lucia, "appts/celia"), {
    when: manana, vent: 0, status: "agendada", sale: false, amount: 0,
    pendCall: { dia: "2026-11-20", hora: "", at: 40, by: "francely", intentos: 2, hecho: 99, res: "reagendada", log: [{ at: 99, by: "lucia", r: "Reagendada" }] },
    rehechoPor: "lucia", rehechoAt: 99, teleCredit: "lucia", origen: "tm"
  }));
  await assertSucceeds(updateDoc(doc(lucia, "appts/celia"), { teleCredit: "lucia", origen: "tm" }));
  await assertFails(updateDoc(doc(lucia, "appts/celia"), { teleCredit: null, origen: "dir" }));
});

test("la tele del programa puede crear la ficha si todavía no existe", async () => {
  const lucia = ctx("lucia");
  await assertSucceeds(setDoc(doc(lucia, "apptp/c2"), {
    client: "Nueva", phone: "6195550102", city: "SD", address: "3", notes: "",
    socioId: "otra", teleId: "francely", dir: false, up: "jho", tv: false, createdAt: 1
  }));
});
