/* Perfil de cada distribuidor: Katerine conserva sus listas; los demás solo ven y cambian lo suyo. */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc, updateDoc, deleteDoc } = require("firebase/firestore");

let env;
const OWNER = "lunatikatgroup@gmail.com";
const ctx = (uid, email) => env.authenticatedContext(uid, { email }).firestore();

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
    await setDoc(doc(d, "members/kat"), { role: "admin", name: "Katerine" });
    await setDoc(doc(d, "members/seb"), { role: "socio", tipo: "Socio distribuidor", name: "Sebastián", verDe: "kat" });
    await setDoc(doc(d, "members/dir2"), { role: "admin", name: "Otro director" });
    await setDoc(doc(d, "members/emp"), { role: "socio", name: "Emprendedora", upline: "seb" });
    await setDoc(doc(d, "members/tele1"), { role: "tele", name: "Tele" });
    await setDoc(doc(d, "portallists/p1"), { lista: "cumple", nombre: "Cliente de Katerine" });
    await setDoc(doc(d, "ventascanceladas/o1"), { cliente: "X", mal_credito: false });
    await setDoc(doc(d, "hcredito/123456"), { nombre: "X" });
    await setDoc(doc(d, "leads/abc_6195550101"), { socioId: "kat", by: "kat", up: "", tv: true, name: "Lead Meta" });
    await setDoc(doc(d, "anuncios/a1"), { owner: "kat" });
    await setDoc(doc(d, "members/seb/ventascanceladas/o2"), { cliente: "Y", mal_credito: false, dist: "seb" });
    await setDoc(doc(d, "members/seb/perfil/c1"), { tipo: "contacto", nombre: "Ana", tel: "", correo: "", nota: "", at: 1 });
  });
});

test("Katerine y las telemarketers siguen viendo las listas de Katerine", async () => {
  await assertSucceeds(getDoc(doc(ctx("kat", OWNER), "portallists/p1")));
  await assertSucceeds(getDoc(doc(ctx("kat", OWNER), "ventascanceladas/o1")));
  await assertSucceeds(getDoc(doc(ctx("tele1", "t@x.com"), "portallists/p1")));
  await assertSucceeds(getDoc(doc(ctx("tele1", "t@x.com"), "leads/abc_6195550101")));
});

test("un distribuidor u otro director no ve los datos de Katerine", async () => {
  for (const [u, e] of [["seb", "s@x.com"], ["dir2", "d@x.com"], ["emp", "e@x.com"]]) {
    await assertFails(getDoc(doc(ctx(u, e), "portallists/p1")));
    await assertFails(getDoc(doc(ctx(u, e), "ventascanceladas/o1")));
    await assertFails(getDoc(doc(ctx(u, e), "hcredito/123456")));
    await assertFails(getDoc(doc(ctx(u, e), "leads/abc_6195550101")));
    await assertFails(getDoc(doc(ctx(u, e), "anuncios/a1")));
  }
});

test("mi perfil: solo el dueño lo ve y lo cambia", async () => {
  const seb = ctx("seb", "s@x.com");
  await assertSucceeds(getDoc(doc(seb, "members/seb/perfil/c1")));
  await assertSucceeds(setDoc(doc(seb, "members/seb/perfil/l1"), { tipo: "enlace", titulo: "Dropbox", url: "https://www.dropbox.com/s/x", at: 2 }));
  await assertFails(setDoc(doc(seb, "members/seb/perfil/l2"), { tipo: "enlace", titulo: "x", url: "javascript:alert(1)", at: 2 }));
  await assertSucceeds(deleteDoc(doc(seb, "members/seb/perfil/c1")));
  for (const [u, e] of [["kat", OWNER], ["tele1", "t@x.com"], ["emp", "e@x.com"], ["dir2", "d@x.com"]]) {
    await assertFails(getDoc(doc(ctx(u, e), "members/seb/perfil/l1")));
    await assertFails(setDoc(doc(ctx(u, e), "members/seb/perfil/z"), { tipo: "contacto", nombre: "x", tel: "", correo: "", nota: "", at: 1 }));
  }
});

test("la tele guarda Volver a llamar en un lead y no puede cambiar de quién es", async () => {
  const tele = ctx("tele1", "t@x.com");
  const ref = doc(tele, "leads/abc_6195550101");
  await assertSucceeds(updateDoc(ref, { status: "llamado", statusAt: 20, notes: "viernes", volver: "2026-12-19" }));
  await assertSucceeds(updateDoc(ref, { volver: "" }));
  await assertFails(updateDoc(ref, { volver: "2026-12-19", socioId: "tele1" }));
  await assertFails(updateDoc(ref, { volver: "esto-no-es-una-fecha-valida-demasiado-larga" }));
});

test("listas propias: cada quien las suyas, empiezan vacías", async () => {
  const seb = ctx("seb", "s@x.com");
  await assertSucceeds(setDoc(doc(seb, "members/seb/portallists/x"), { lista: "cumple" }));
  await assertFails(getDoc(doc(ctx("emp", "e@x.com"), "members/seb/portallists/x")));
  await assertFails(getDoc(doc(ctx("kat", OWNER), "members/seb/portallists/x")));
  await assertSucceeds(getDoc(doc(seb, "members/seb/ventascanceladas/o2")));
  await assertFails(getDoc(doc(ctx("dir2", "d@x.com"), "members/seb/ventascanceladas/o2")));
});
