const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../perfil.js");

test("Katerine, el bot y las telemarketers no usan listas propias; los demás sí", () => {
  assert.equal(P.usaListasPropias({ isOwner: true, role: "admin" }), false);
  assert.equal(P.usaListasPropias({ bot: true, role: "bot" }), false);
  assert.equal(P.usaListasPropias({ role: "tele" }), false);
  assert.equal(P.usaListasPropias({ role: "socio" }), true);
  assert.equal(P.usaListasPropias({ role: "admin" }), true);
  assert.equal(P.usaListasPropias({ role: "pendiente" }), false);
});

test("enlaces de Drive, Dropbox y OneDrive", () => {
  assert.equal(P.fuenteEnlace("https://drive.google.com/drive/folders/abc"), "Google Drive");
  assert.equal(P.fuenteEnlace("https://www.dropbox.com/scl/fo/x"), "Dropbox");
  assert.equal(P.fuenteEnlace("https://1drv.ms/f/s!x"), "OneDrive");
  assert.equal(P.fuenteEnlace("https://ejemplo.com/a"), "Enlace");
  assert.equal(P.enlaceOk("http://drive.google.com/x"), false);
  assert.equal(P.enlaceOk("javascript:alert(1)"), false);
  assert.deepEqual(P.enlace({ url: "https://www.dropbox.com/s/x", titulo: "" }), { tipo: "enlace", titulo: "Dropbox", url: "https://www.dropbox.com/s/x" });
  assert.equal(P.enlace({ url: "nada" }), null);
});

test("contactos: limpia el teléfono y pide nombre o teléfono", () => {
  assert.deepEqual(P.contacto({ nombre: "  Ana  López ", tel: "(619) 555-0101", correo: "ANA@X.COM" }),
    { tipo: "contacto", nombre: "Ana López", tel: "6195550101", correo: "ana@x.com", nota: "" });
  assert.equal(P.contacto({ nombre: "", tel: "" }), null);
  assert.equal(P.contacto({ nombre: "Ana", correo: "malo" }), null);
});

test("documentos: chicos y de tipos comunes", () => {
  assert.equal(P.docOk({ size: 1000, type: "application/pdf" }), "");
  assert.equal(P.docOk({ size: P.DOC_MAX + 1, type: "application/pdf" }), "grande");
  assert.equal(P.docOk({ size: 1000, type: "application/x-msdownload" }), "tipo");
});
