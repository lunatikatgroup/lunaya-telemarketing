const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const O = require("../origen.js");
const { fusionar, diaPT } = require("../scripts/gasto-historial.cjs");

const root = path.join(__dirname, "..");
const hist = {
  "2026-12-06": { R: 294.67, S: 57.07, T: 18.92 },
  "2026-12-07": { R: 308.01, S: 57.07, T: 18.92 },
  "2026-12-13": { R: 452.52, S: 57.07, T: 18.92 }
};
const cur = { R: 452.52, S: 57.07, T: 18.92, Q: 15.37 };
const fijo = c => c === "Q"; /* Tiro al regalo: monto puesto a mano que no cambia */
const codes = ["R", "S", "T", "Q"];

/* Misma hora del Pacífico que usa el reporte (index.html). */
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const tzStart = html.indexOf("function partsLA");
const tzEnd = html.indexOf("function sumaMonto");
assert.ok(tzStart > 0 && tzEnd > tzStart, "no están las fechas del Pacífico en index.html");
const { laToMs, laDate, periodBounds } = new Function(
  'const TZ = "America/Los_Angeles";\n' + html.slice(tzStart, tzEnd) + "\nreturn { laToMs, laDate, periodBounds };"
)();
const enPeriodo = (p, hoy, ms) => {
  const [a, b] = periodBounds(p, hoy);
  return ms >= laToMs(a, "00:00") && ms < laToMs(b, "00:00");
};

test("semana (empieza lunes 7 dic): hay corte exacto, el fijo suma 0", () => {
  const r = O.gastoPeriodo({ hist, cur, codes, ini: "2026-12-07", fin: "2026-12-14", hoy: "2026-12-13", fijo });
  assert.equal(r.modo, "exacto");
  assert.equal(r.desde, "2026-12-07");
  assert.equal(r.total, 144.51);
  assert.equal(r.per.R, 144.51);
  assert.equal(r.per.S, 0);
  assert.equal(r.per.Q, 0);
});

test("diciembre: no hay corte del 1 dic → desde el 6, y ese número no es el acumulado", () => {
  const r = O.gastoPeriodo({ hist, cur, codes, ini: "2026-12-01", fin: "2027-01-01", hoy: "2026-12-13", fijo });
  assert.equal(r.modo, "parcial");
  assert.equal(r.desde, "2026-12-06");
  assert.equal(r.total, 157.85);
  assert.equal(r.per.R, 157.85);
  const acumulado = Math.round(Object.values(cur).reduce((t, n) => t + n, 0) * 100) / 100;
  assert.equal(acumulado, 543.88);
  assert.notEqual(r.total, acumulado);
});

test("un anuncio sin corte no esconde lo que sí se conoce ni mete su acumulado en el periodo", () => {
  const r = O.gastoPeriodo({ hist, cur, codes, ini: "2026-12-01", fin: "2027-01-01", hoy: "2026-12-13", fijo: () => false });
  assert.equal(r.modo, "parcial");
  assert.equal(r.desde, "2026-12-06");
  assert.equal(r.total, 157.85);
  assert.equal(r.per.R, 157.85);
  assert.equal(r.per.Q, null);
});

test("mes anterior sin cortes → sin dato", () => {
  const r = O.gastoPeriodo({ hist, cur, codes: ["R"], ini: "2026-11-01", fin: "2026-12-01", hoy: "2026-12-13", fijo: () => false });
  assert.equal(r.modo, "sin");
  assert.equal(r.total, null);
});

test("periodo cerrado con corte al inicio y al final", () => {
  const h = { "2026-11-01": { R: 100 }, "2026-12-01": { R: 250.5 } };
  const r = O.gastoPeriodo({ hist: h, cur: { R: 300 }, codes: ["R"], ini: "2026-11-01", fin: "2026-12-01", hoy: "2026-12-13" });
  assert.equal(r.modo, "exacto");
  assert.equal(r.total, 150.5);
});

test("diciembre ya cerrado, sin corte del día 1 pero con corte del 6 y del 1 ene", () => {
  const h = Object.assign({}, hist, { "2027-01-01": { R: 480, S: 57.07, T: 18.92 } });
  const r = O.gastoPeriodo({ hist: h, cur: { R: 500, S: 57.07, T: 18.92 }, codes: ["R", "S", "T"], ini: "2026-12-01", fin: "2027-01-01", hoy: "2027-01-15" });
  assert.equal(r.modo, "parcial");
  assert.equal(r.desde, "2026-12-06");
  assert.equal(r.total, 185.33);
});

test("mes ya cerrado sin corte del día final → sin dato, no un cero", () => {
  const r = O.gastoPeriodo({ hist, cur, codes: ["R"], ini: "2026-12-01", fin: "2027-01-01", hoy: "2027-01-15", fijo: () => false });
  assert.equal(r.modo, "sin");
  assert.equal(r.total, null);
});

test("si el acumulado baja, el periodo no queda negativo", () => {
  const h = { "2026-12-07": { R: 100 } };
  const r = O.gastoPeriodo({ hist: h, cur: { R: 80 }, codes: ["R"], ini: "2026-12-07", fin: "2026-12-14", hoy: "2026-12-13" });
  assert.equal(r.modo, "exacto");
  assert.equal(r.total, 0);
});

test("fecha de la venta: el día que se registró; cita: el día de la cita", () => {
  const a = { when: 100, createdAt: 50, resultAt: 300, saleStatusAt: 400 };
  assert.equal(O.fechaVenta(a), 300);
  assert.equal(O.fechaCita(a), 100);
  assert.equal(O.fechaVenta({ when: 100, createdAt: 50, saleStatusAt: 400 }), 400);
  assert.equal(O.fechaVenta({ createdAt: 50 }), 50);
  assert.equal(O.fechaCita({ createdAt: 50 }), 50);
  assert.equal(O.fechaVenta(null), 0);
  assert.equal(O.fechaCita(null), 0);
});

test("una venta registrada a las 23:30 del Pacífico sigue en ese día, aunque en UTC ya sea el día siguiente", () => {
  const finDeAno = laToMs("2026-12-31", "23:30");
  const anoNuevo = laToMs("2027-01-01", "00:30");
  assert.equal(laDate(finDeAno), "2026-12-31");
  assert.equal(new Date(finDeAno).toISOString().slice(0, 10), "2027-01-01");
  assert.equal(enPeriodo("mes", "2026-12-13", finDeAno), true);
  assert.equal(enPeriodo("mes", "2026-12-13", anoNuevo), false);
  assert.equal(enPeriodo("mes", "2026-12-13", laToMs("2026-12-01", "00:00")), true);
  assert.equal(enPeriodo("mes", "2026-12-13", laToMs("2026-11-30", "23:30")), false);
  const cita = { when: laToMs("2026-11-02", "10:00"), resultAt: finDeAno };
  assert.equal(O.fechaVenta(cita), finDeAno);
  assert.equal(enPeriodo("mes", "2026-12-20", O.fechaVenta(cita)), true);
  assert.equal(enPeriodo("mes", "2026-12-20", O.fechaCita(cita)), false);
  assert.equal(enPeriodo("mesant", "2026-12-20", O.fechaCita(cita)), true);
});

test("en verano (PDT) la medianoche del Pacífico tampoco se confunde con UTC", () => {
  const noche = laToMs("2026-07-15", "23:30");
  assert.equal(laDate(noche), "2026-07-15");
  assert.equal(new Date(noche).toISOString().slice(0, 10), "2026-07-16");
  assert.equal(enPeriodo("mes", "2026-07-20", noche), true);
  assert.equal(enPeriodo("mes", "2026-07-20", laToMs("2026-08-01", "00:00")), false);
});

test("esta semana y este mes, el 13 dic 2026, cortan en lunes y el día 1", () => {
  assert.deepEqual(Array.from(periodBounds("semana", "2026-12-13")), ["2026-12-07", "2026-12-14"]);
  assert.deepEqual(Array.from(periodBounds("mes", "2026-12-13")), ["2026-12-01", "2027-01-01"]);
  assert.deepEqual(Array.from(periodBounds("mesant", "2026-12-13")), ["2026-11-01", "2026-12-01"]);
});

test("un monto a mano puesto durante el día no cuenta como corte de esa medianoche", () => {
  const puesto = laToMs("2026-12-06", "10:00");
  const manual = { Q: { at: puesto, m: 15.37 } };
  const fijoDia = (c, d) => {
    if (c !== "Q") return false;
    return manual.Q.at < laToMs(d, "00:00");
  };
  assert.equal(fijoDia("Q", "2026-12-06"), false);
  assert.equal(fijoDia("Q", "2026-12-07"), true);
  const r = O.gastoPeriodo({ hist, cur, codes, ini: "2026-12-01", fin: "2027-01-01", hoy: "2026-12-13", fijo: fijoDia });
  assert.equal(r.modo, "parcial");
  assert.equal(r.per.Q, null);
  assert.equal(r.total, 157.85);
});

test("historial: guarda el corte con la fecha del Pacífico y recupera el anterior si la tarea lo borró", () => {
  const ant = { at: 1, por: { R: 1 }, otros: [{ k: "viejo", gasto: 1 }], historial: { "2026-12-12": { R: 429.95 } } };
  const nuevo = { at: 1797169098682, fuente: "Meta", por: { R: 452.52, S: 57.07 }, otros: [{ k: "bambu", gasto: 28.98 }] };
  assert.equal(diaPT(nuevo.at), "2026-12-13");
  assert.equal(diaPT(Date.parse("2026-12-14T07:30:00Z")), "2026-12-13");
  assert.equal(diaPT(Date.parse("2026-12-14T08:30:00Z")), "2026-12-14");
  const r = fusionar(nuevo, ant);
  assert.deepEqual(Object.keys(r.historial), ["2026-12-12", "2026-12-13"]);
  assert.equal(r.historial["2026-12-12"].R, 429.95);
  assert.equal(r.historial["2026-12-13"].R, 452.52);
  assert.equal(r.historial["2026-12-13"].S, 57.07);
  assert.deepEqual(r.otros, nuevo.otros);
  assert.equal(r.fuente, "Meta");
  const sinHist = Object.assign({}, r); delete sinHist.historial;
  assert.deepEqual(fusionar(sinHist, r).historial, r.historial);
  assert.deepEqual(fusionar(r, r), r);
});

test("gasto-meta.json trae el historial desde el 6 dic, con los cortes de git, y el script no lo reescribiría", () => {
  const file = path.join(root, "gasto-meta.json");
  const raw = fs.readFileSync(file, "utf8");
  const g = JSON.parse(raw);
  assert.deepEqual(Object.keys(g.historial), [
    "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09",
    "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13",
    "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"
  ]);
  assert.equal(g.historial["2026-12-06"].RNHUPUPL, 294.67);
  assert.equal(g.historial["2026-12-07"].RNHUPUPL, 308.01);
  assert.equal(g.historial["2026-12-10"].RNHUPUPL, 382.41);
  assert.equal(g.historial["2026-12-12"].RNHUPUPL, 429.95);
  assert.equal(g.historial["2026-12-13"].RNHUPUPL, 452.52);
  assert.equal(g.historial["2026-12-13"].C3GQ45AX, 57.07);
  assert.equal(g.historial["2026-12-13"].BGNX4KSF, 18.92);
  assert.equal(g.por.RNHUPUPL, 543.49);
  assert.equal(g.at, 1797514697561);
  assert.equal(JSON.stringify(fusionar(g, g), null, 1) + "\n", raw);
});

test("la pantalla dice cómo cuenta cada dato y no esconde un anuncio que solo tiene citas o ventas", () => {
  const js = fs.readFileSync(path.join(root, "juego.js"), "utf8");
  assert.match(js, /el día en que jugaron/);
  assert.match(js, /el día de la cita/);
  assert.match(js, /el día en que se registró la venta/);
  assert.match(js, /hora del Pacífico/);
  assert.match(js, /x\.leads \|\| x\.vis \|\| x\.citas \|\| x\.demos \|\| x\.ventas/);
  assert.match(js, /enR\(l\.at\|\|0\)/);
  assert.match(js, /enR\(citaAdT\(a\)\)/);
  assert.match(js, /enR\(ventaAdT\(a\)\)/);
  assert.match(js, /acumulado nunca es el gasto del periodo/);
  const wf = fs.readFileSync(path.join(root, ".github/workflows/gasto-historial.yml"), "utf8");
  assert.match(wf, /gasto-meta\.json/);
  assert.match(wf, /scripts\/gasto-historial\.cjs/);
  assert.match(wf, /github-actions\[bot\]/);
});
