const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/* Extrae teleEval y el criterio real de aprobación (enCorte) de index.html.
   Datos de prueba (no son lecturas de Firebase). */
const src = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");

function take(needle, after) {
  const start = src.indexOf(needle);
  assert.ok(start >= 0, "no se encontró: " + needle.slice(0, 60));
  const end = src.indexOf(after, start);
  assert.ok(end > start, "no se encontró el cierre de " + needle.slice(0, 40));
  return src.slice(start, end);
}

const fechaSrc = take("function fechaCitaTele", "\nfunction teleEval");
const teleSrc = take("function teleEval", "\nconst SALE_ST");
const aprobAtSrc = (src.match(/^const aprobAt = .+$/m) || [])[0];
const enCorteSrc = (src.match(/const NOM_DESFASE = .+; const enCorte = .+;/m) || [])[0];
const helperStart = src.indexOf("function primeraAprobLog");
const helperEnd = src.indexOf("function payloadEstadoVenta");
assert.ok(aprobAtSrc, "no se encontró aprobAt");
assert.ok(enCorteSrc, "no se encontró NOM_DESFASE/enCorte");
assert.ok(helperStart > 0 && helperEnd > helperStart, "no se encontró fechaAprobacion");
const helperSrc = src.slice(helperStart, helperEnd);

function sandbox(appts) {
  const ctx = {
    S: { appts },
    CONTACT: new Set(["volver", "no_interesa", "no_califica", "ingles", "colgo", "cita"]),
    allCalls() { return []; },
    allRefs() { return []; },
    window: {},
    inR(ms, [a, b]) { return ms >= a && ms < b; },
    partirCitasLista() { return { nueva: 0, vieja: 0, sin: 0 }; }
  };
  vm.runInNewContext([helperSrc, aprobAtSrc, enCorteSrc, fechaSrc, teleSrc, "; this.teleEval = teleEval; this.fechaCitaTele = fechaCitaTele; this.enCorte = enCorte; this.aprobAt = aprobAt;"].join("\n"), ctx);
  return ctx;
}

/* Periodo de prueba: 1–16 nov 2026 (fin exclusivo), en ms. Todo el rango ya pasó, para que when <= Date.now(). */
const R0 = Date.UTC(2026, 10, 1, 8, 0, 0);
const R1 = Date.UTC(2026, 10, 16, 8, 0, 0);
const RG = [R0, R1];
const MARY = "mary";
const LUISA = "luisa";

/* Cita de un mes anterior (cuando no entra al periodo). */
function citaAntes(id, teleId, amount, status, whenMs, aprobMs, extra) {
  return [id, Object.assign({
    teleId,
    tipoVisita: "venta",
    status: "hecha",
    sale: true,
    saleStatus: status,
    amount,
    when: whenMs,
    saleStatusAt: aprobMs,
    createdAt: whenMs - 864e5
  }, extra || {})];
}

/* Aprobación que SÍ cae en el periodo según enCorte: saleStatusAt + 1 día está dentro de RG. */
const APROB_EN_PERIODO = R0 + 2 * 864e5; // 3 nov 08:00 UTC; +1 día = 4 nov, dentro del periodo
const CITA_ANTES = R0 - 20 * 864e5;      // 12 oct
const CITA_EN_PERIODO = R0 + 5 * 864e5;  // 6 nov 08:00 UTC

test("mary: 4 aprobadas de otro periodo y 0 ventas del periodo → ventas hechas 4 y vendido = suma aprobadas", () => {
  // Montos de prueba inspirados en el ejemplo de pantalla (4 aprobadas = 5,516). No son una lectura en vivo.
  const montos = [2000, 1500, 1200, 816];
  assert.equal(montos.reduce((s, n) => s + n, 0), 5516);
  const appts = Object.fromEntries(montos.map((m, i) =>
    citaAntes("m" + (i + 1), MARY, m, "aprobada", CITA_ANTES - i * 864e5, APROB_EN_PERIODO)
  ));
  // Una de servicio aprobada en el periodo no debe contar (igual que teleEval).
  appts.svc = citaAntes("svc", MARY, 9999, "aprobada", CITA_ANTES, APROB_EN_PERIODO, { tipoVisita: "servicio" })[1];
  const e = sandbox(appts).teleEval(MARY, RG);
  assert.equal(e.ventas, 0);
  assert.equal(e.monto, 0);
  assert.equal(e.aprob, 4);
  assert.equal(e.montoAprob, 5516);
  assert.equal(e.ventasU, 4);
  assert.equal(e.montoU, 5516);
  assert.ok(e.ventasU >= e.aprob, "aprobadas deben quedar dentro de ventas hechas");
  assert.equal(e.cancel, 0);
});

test("luisa: 1 venta del periodo pendiente $2,000 + 2 aprobadas (una de antes) sin duplicar", () => {
  const appts = Object.fromEntries([
    citaAntes("pend", LUISA, 2000, "pendiente", CITA_EN_PERIODO, 0),
    citaAntes("ahora", LUISA, 1800, "aprobada", CITA_EN_PERIODO + 864e5, APROB_EN_PERIODO),
    citaAntes("antes", LUISA, 2200, "aprobada", CITA_ANTES, APROB_EN_PERIODO)
  ]);
  const e = sandbox(appts).teleEval(LUISA, RG);
  // Campos viejos: ventas del periodo = pendiente + la aprobada cuya cita es del periodo (2); aprobadas = 2.
  assert.equal(e.ventas, 2);
  assert.equal(e.monto, 3800);
  assert.equal(e.aprob, 2);
  assert.equal(e.montoAprob, 4000);
  assert.equal(e.pend, 0); // 2 ventas del periodo - 2 aprobadas (el pend actual no mezcla periodos)
  // Unión: las tres citas, una sola vez.
  assert.equal(e.ventasU, 3);
  assert.equal(e.montoU, 6000);
  assert.ok(e.ventasU >= e.aprob);
});

test("la misma venta es del periodo y aprobada: cuenta una sola vez", () => {
  const appts = Object.fromEntries([
    citaAntes("misma", MARY, 3000, "aprobada", CITA_EN_PERIODO, APROB_EN_PERIODO)
  ]);
  const e = sandbox(appts).teleEval(MARY, RG);
  assert.equal(e.ventas, 1);
  assert.equal(e.monto, 3000);
  assert.equal(e.aprob, 1);
  assert.equal(e.montoAprob, 3000);
  assert.equal(e.ventasU, 1);
  assert.equal(e.montoU, 3000);
});

test("los campos viejos de teleEval no cambian (ventas, monto, aprob, montoAprob, pend, cancel)", () => {
  const appts = Object.fromEntries([
    citaAntes("a", MARY, 1000, "aprobada", CITA_ANTES, APROB_EN_PERIODO),
    citaAntes("b", MARY, 500, "pendiente", CITA_EN_PERIODO, 0),
    citaAntes("c", MARY, 200, "cancelada", CITA_EN_PERIODO + 864e5, 0)
  ]);
  const e = sandbox(appts).teleEval(MARY, RG);
  assert.equal(e.ventas, 1);       // solo la pendiente del periodo (la cancelada no; la aprobada es de antes)
  assert.equal(e.monto, 500);
  assert.equal(e.aprob, 1);
  assert.equal(e.montoAprob, 1000);
  assert.equal(e.pend, 0);         // 1 - 1, igual que antes
  assert.equal(e.cancel, 1);
  assert.equal(e.ventasU, 2);      // pendiente del periodo + aprobada de antes
  assert.equal(e.montoU, 1500);
});

test("una telemarketer no recibe las ventas de otra", () => {
  const appts = Object.fromEntries([
    citaAntes("m1", MARY, 1000, "aprobada", CITA_ANTES, APROB_EN_PERIODO),
    citaAntes("l1", LUISA, 2000, "aprobada", CITA_ANTES, APROB_EN_PERIODO)
  ]);
  const e = sandbox(appts).teleEval(MARY, RG);
  assert.equal(e.aprob, 1);
  assert.equal(e.montoAprob, 1000);
  assert.equal(e.ventasU, 1);
  assert.equal(e.montoU, 1000);
});

/* Después de mergeAppts, teleId ya es teleCredit || teleId. La cita rehecha cuenta
   en la semana del rehacer solo si el crédito quedó en quien la rehizo. */
test("si el crédito pasó a quien rehizo, la cita cuenta en esa semana; si no, sigue en createdAt", () => {
  const tomada = {
    t1: {
      teleId: MARY, teleCredit: MARY, rehechoPor: MARY, rehechoAt: CITA_EN_PERIODO,
      createdAt: CITA_ANTES, tipoVisita: "venta", status: "agendada", when: CITA_EN_PERIODO, sale: false
    }
  };
  assert.equal(sandbox(tomada).teleEval(MARY, RG).citas, 1);
  assert.equal(sandbox(tomada).teleEval(LUISA, RG).citas, 0);

  const seQueda = {
    k1: {
      teleId: MARY, teleCredit: MARY, rehechoPor: LUISA, rehechoAt: CITA_EN_PERIODO,
      createdAt: CITA_ANTES, tipoVisita: "venta", status: "agendada", when: CITA_EN_PERIODO, sale: false
    }
  };
  assert.equal(sandbox(seQueda).teleEval(MARY, RG).citas, 0);
  assert.equal(sandbox(seQueda).fechaCitaTele(seQueda.k1), CITA_ANTES);
});
