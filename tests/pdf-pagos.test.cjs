const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const pdf = fs.readFileSync(path.join(root, "pdf-pagos.js"), "utf8");

test("el PDF de pagos se arma en el cliente, en horizontal y sin tocar el cálculo", () => {
  assert.match(html, /data-compdf=/);
  assert.match(html, /📄 Descargar PDF/);
  assert.match(html, /function comReporteDatos/);
  assert.match(html, /function nominaPdfDatos/);
  assert.match(html, /function cuadrePdfDatos/);
  assert.match(html, /cargarPdfPagos/);
  assert.match(html, /pdf-pagos\.js\?v=/);
  assert.match(html, /size:letter landscape/);
  assert.match(html, /@page\{size:letter landscape/);
  const com = html.slice(html.indexOf("function comReporte("), html.indexOf("/* ===== RANKING"));
  const nom = html.slice(html.indexOf("function nominaDoc("), html.indexOf("document.addEventListener(\"click\", e => { const b = e.target.closest && e.target.closest(\"[data-minom]\")"));
  assert.doesNotMatch(com, /Imprimir \/ Guardar PDF/);
  assert.doesNotMatch(nom, /Imprimir \/ Guardar PDF/);
  assert.match(com, /data-pdfpago/);
  assert.match(nom, /data-pdfpago/);
  assert.match(pdf, /orientation: "landscape"/);
  assert.match(pdf, /rowPageBreak: "avoid"/);
  assert.match(pdf, /navigator\.share/);
  assert.match(pdf, /cdn\.jsdelivr\.net\/npm\/jspdf@2\.5\.2/);
  assert.match(pdf, /jspdf-autotable@3\.8\.4/);
  const a = html.indexOf("function addDays"), b = html.indexOf("/* ===== /PERIODO ===== */");
  assert.ok(a > 0 && b > a);
  const h = require("crypto").createHash("sha256").update(html.slice(a, b)).digest("hex");
  assert.equal(h, "6335c8d3da0de244f9fa1e3d0801cc528ef2d81b16e1f9ea9e6cee0291e6d958");
});

test("cada persona sigue viendo solo su reporte: el PDF reusa los mismos permisos", () => {
  const nom = html.slice(html.indexOf("function nominaPdfDatos"), html.indexOf("function cuadrePdfDatos"));
  assert.match(nom, /if \(isDist\(\)\) return null/);
  assert.match(nom, /veNominaPrograma\(personaVista\(\)\)/);
  const cuadre = html.slice(html.indexOf("function cuadrePdfDatos"), html.indexOf("function nominaDoc"));
  assert.match(cuadre, /if \(role\(\)!=="admin"\) return null/);
  const card = html.slice(html.indexOf("function cuadreCard"), html.indexOf("function recibidosCard"));
  assert.match(card, /if \(role\(\)!=="admin"\) return ""/);
  assert.match(html, /\{id:"2026-12-29-pdf-pagos", para:\["admin"\]/);
  assert.doesNotMatch(html, /id:"2026-12-29-pdf-pagos", para:\["todos"\]/);
});

test("el nombre del archivo lleva el periodo de la quincena", () => {
  const P = require("../pdf-pagos.js");
  assert.equal(P.slugPeriodo("16 dic al 31 dic"), "dic16-dic31");
  assert.equal(P.nombreArchivo("Comision-telemarketing", "16 dic al 31 dic"), "Comision-telemarketing-dic16-dic31.pdf");
});
