const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const src = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const addStart = src.indexOf("function addDays");
const addEnd = src.indexOf("const fmt =");
const blockStart = src.indexOf("/* ===== CITAS EQUIPO");
const blockEnd = src.indexOf("/* ===== /CITAS EQUIPO ===== */");
assert.ok(addStart > 0 && addEnd > addStart, "no están addDays/addMonths");
assert.ok(blockStart > 0 && blockEnd > blockStart, "no está el bloque CITAS EQUIPO");
const ctx = {};
vm.runInNewContext(src.slice(addStart, addEnd) + "\n" + src.slice(blockStart, blockEnd), ctx);
const { addDays, ceBounds, ceEsVenta, ceEnVentana, ceResumen, ceRolVe, ceLeeFirestore, ceMesDe, ceEtMes } = ctx;
const idsDe = r => Array.from(r.lista, x => x[0]);

const esProg = id => id === "luisa" || id === "mary" || id === "lider";
const par = (id, a) => [id, a];

test("por defecto son los últimos 7 días y próximas, sin día final", () => {
  const b = ceBounds({ modo: "7d", hoy: "2026-12-17" });
  assert.equal(b.modo, "7d");
  assert.equal(b.abierto, true);
  assert.equal(b.hastaDia, null);
  assert.equal(b.desdeDia, "2026-12-10");
  assert.equal(b.sub, "últimos 7 días y próximas");
  assert.equal(ceBounds({ hoy: "2026-12-17" }).modo, "7d");
});

test("1 al 15 del mes actual: si hoy es 16 o después, es la quincena que acaba de cerrar", () => {
  const b = ceBounds({ modo: "q1", hoy: "2026-12-17" });
  assert.deepEqual([b.desdeDia, b.hastaDia], ["2026-12-01", "2026-12-16"]);
  assert.equal(b.sub, "1 al 15 de dic 2026");
  assert.equal(b.abierto, false);
});

test("1 al 15 a mitad de quincena sigue siendo la del mes en curso", () => {
  const b = ceBounds({ modo: "q1", hoy: "2026-12-10" });
  assert.deepEqual([b.desdeDia, b.hastaDia], ["2026-12-01", "2026-12-16"]);
});

test("16 al fin del mes actual, y febrero corto o bisiesto", () => {
  const dic = ceBounds({ modo: "q2", hoy: "2026-12-17" });
  assert.deepEqual([dic.desdeDia, dic.hastaDia], ["2026-12-16", "2027-01-01"]);
  assert.equal(dic.sub, "16 al 31 de dic 2026");
  const feb = ceBounds({ modo: "q2", hoy: "2026-02-20" });
  assert.deepEqual([feb.desdeDia, feb.hastaDia], ["2026-02-16", "2026-03-01"]);
  assert.equal(feb.sub, "16 al 28 de feb 2026");
  const bis = ceBounds({ modo: "q2", hoy: "2028-02-20" });
  assert.equal(bis.sub, "16 al 29 de feb 2028");
  assert.equal(bis.hastaDia, "2028-03-01");
});

test("se puede consultar la quincena anterior eligiendo el mes (16 al fin de noviembre)", () => {
  const b = ceBounds({ modo: "q2", hoy: "2026-12-17", mes: "2026-11" });
  assert.equal(b.mes, "2026-11");
  assert.deepEqual([b.desdeDia, b.hastaDia], ["2026-11-16", "2026-12-01"]);
  assert.equal(b.sub, "16 al 30 de nov 2026");
});

test("un mes futuro se recorta al mes de hoy", () => {
  const b = ceBounds({ modo: "q1", hoy: "2026-12-17", mes: "2027-03" });
  assert.equal(b.mes, "2026-12");
  assert.equal(b.desdeDia, "2026-12-01");
});

test("rango personalizado Desde–Hasta, invertido o vacío", () => {
  const ok = ceBounds({ modo: "rng", hoy: "2026-12-17", desde: "2026-12-01", hasta: "2026-12-15" });
  assert.deepEqual([ok.desdeDia, ok.hastaDia], ["2026-12-01", "2026-12-16"]);
  assert.equal(ok.sub, "1 dic – 15 dic");
  const inv = ceBounds({ modo: "rng", hoy: "2026-12-17", desde: "2026-12-20", hasta: "2026-12-01" });
  assert.deepEqual([inv.desdeDia, inv.hastaDia], ["2026-12-01", "2026-12-21"]);
  const vacio = ceBounds({ modo: "rng", hoy: "2026-12-17" });
  assert.deepEqual([vacio.desdeDia, vacio.hastaDia], ["2026-12-01", "2026-12-18"]);
  const anios = ceBounds({ modo: "rng", hoy: "2026-12-17", desde: "2025-12-16", hasta: "2026-01-15" });
  assert.equal(anios.sub, "16 dic 2025 – 15 ene 2026");
});

function muestra(){
  return [
    par("a", { agendo: "luisa", teleId: "luisa", when: 1500, createdAt: 100, sale: false }),
    par("b", { agendo: "luisa", teleId: "luisa", when: 5000, createdAt: 1200, sale: true, saleStatus: "aprobada" }),
    par("c", { agendo: "mary", teleId: "mary", when: 1600, createdAt: 100, sale: true, saleStatus: "pendiente" }),
    par("d", { agendo: "luisa", teleId: "luisa", when: 1400, createdAt: 100, sale: true, saleStatus: "cancelada" }),
    par("e", { agendo: "luisa", teleId: "luisa", when: 1450, createdAt: 100, sale: true, tipoVisita: "servicio", saleStatus: "aprobada" }),
    par("f", { agendo: "externa", teleId: "externa", when: 1500, createdAt: 100, sale: true, saleStatus: "aprobada" }),
    par("g", { agendo: "mary", teleId: "luisa", when: 2500, createdAt: 100, sale: true, saleStatus: "aprobada" }),
    par("h", { agendo: "lider", teleId: "lider", when: 800, createdAt: 800, rehechoAt: 1800, rehechoPor: "luisa" }),
    par("i", { agendo: "luisa", teleId: "luisa", when: 2200, createdAt: 2100, segWhen: 1500 })
  ];
}

test("últimos 7 días incluye lo reciente, lo próximo y un reagendo, y deja fuera lo viejo", () => {
  const ahora = Date.UTC(2026, 11, 17, 15);
  const desde = ahora - 7 * 864e5;
  const items = [
    par("near", { agendo: "luisa", teleId: "luisa", when: ahora - 864e5, createdAt: ahora - 20 * 864e5 }),
    par("fut", { agendo: "luisa", teleId: "luisa", when: ahora + 10 * 864e5, createdAt: ahora - 40 * 864e5 }),
    par("old", { agendo: "luisa", teleId: "luisa", when: ahora - 30 * 864e5, createdAt: ahora - 30 * 864e5 }),
    par("reh", { agendo: "mary", teleId: "mary", when: ahora - 40 * 864e5, createdAt: ahora - 40 * 864e5, rehechoAt: ahora - 864e5, rehechoPor: "luisa" }),
    par("seg", { agendo: "luisa", teleId: "luisa", when: ahora - 40 * 864e5, createdAt: ahora - 40 * 864e5, segWhen: ahora - 2 * 864e5 })
  ];
  const r = ceResumen(items, { esProg, desdeMs: desde, hastaMs: null });
  assert.deepEqual(idsDe(r).slice().sort(), ["fut", "near", "reh", "seg"]);
  assert.equal(ceEnVentana(items[2][1], desde, null), false);
  assert.equal(r.lista[0][0], "reh");
});

test("filtro 1 al 15: por fecha de la cita, por el día en que se sacó o se reagendó", () => {
  const r = ceResumen(muestra(), { esProg, desdeMs: 1000, hastaMs: 2000, porCita: true });
  assert.deepEqual(idsDe(r).slice().sort(), ["a", "b", "c", "d", "e", "h", "i"]);
  assert.equal(r.citas, 7);
  assert.equal(r.ventas, 2);
  assert.equal(r.por.luisa.citas, 6);
  assert.equal(r.por.luisa.ventas, 1);
  assert.equal(r.por.mary.citas, 1);
  assert.equal(r.por.mary.ventas, 1);
  assert.equal(idsDe(r)[0], "b");
});

test("16 al fin cuenta la venta de esa segunda quincena", () => {
  const r = ceResumen(muestra(), { esProg, desdeMs: 2000, hastaMs: 3000 });
  assert.deepEqual(idsDe(r).slice().sort(), ["g", "i"]);
  assert.equal(r.ventas, 1);
  assert.equal(r.por.luisa.ventas, 1);
  assert.equal(r.por.mary.ventas, 1);
});

test("solo ventas de una telemarketer: luisa en la quincena, sin canceladas ni servicios", () => {
  assert.equal(ceEsVenta({ sale: true, saleStatus: "aprobada" }), true);
  assert.equal(ceEsVenta({ sale: true, saleStatus: "pendiente" }), true);
  assert.equal(ceEsVenta({ sale: true, saleStatus: "cancelada" }), false);
  assert.equal(ceEsVenta({ sale: true, tipoVisita: "servicio", saleStatus: "aprobada" }), false);
  assert.equal(ceEsVenta({ sale: false }), false);
  const r = ceResumen(muestra(), { esProg, teleId: "luisa", soloVentas: true, desdeMs: 1000, hastaMs: 2000 });
  assert.deepEqual(idsDe(r), ["b"]);
  assert.equal(r.ventas, 2);
  assert.equal(r.por.luisa.ventas, 1);
});

test("la líder y Dirección filtran el mismo arreglo: el rol no cambia el resultado", () => {
  const opt = { esProg, teleId: "luisa", soloVentas: true, desdeMs: 1000, hastaMs: 2000 };
  const lider = ceResumen(muestra(), opt);
  const admin = ceResumen(muestra(), opt);
  assert.deepEqual(idsDe(lider), idsDe(admin));
  assert.deepEqual(lider.por.luisa, admin.por.luisa);
  assert.equal(ceRolVe({ role: "admin" }), true);
  assert.equal(ceRolVe({ role: "admin", isOwner: true }), true);
  assert.equal(ceRolVe({ role: "admin", bot: true }), true);
  assert.equal(ceRolVe({ role: "tele", lider: true }), true);
  assert.equal(ceRolVe({ role: "tele", lider: true, upline: "" }), true);
  assert.equal(ceRolVe({ role: "tele" }), false);
  assert.equal(ceRolVe({ role: "socio" }), false);
  assert.equal(ceRolVe({ role: "socio", lider: true }), false);
  assert.equal(ceRolVe(null), false);
});

test("el filtro no pide nada a Firestore", () => {
  assert.equal(ceLeeFirestore(), false);
  const fn = src.slice(src.indexOf("function citasEquipoCard"), src.indexOf("const firstName2"));
  assert.match(fn, /S\.appts/);
  assert.doesNotMatch(fn, /S\.db|\.collection\(|onSnapshot|\.get\(/);
  assert.match(fn, /Últimos 7 días/);
  assert.match(fn, /1 al 15/);
  assert.match(fn, /16 al fin/);
  assert.match(fn, /Solo ventas/);
  assert.match(fn, /Desde/);
  assert.match(fn, /Hasta/);
  assert.match(src.slice(blockStart, blockEnd), /últimos 7 días y próximas/);
  assert.match(src, /metaSemEquipoCard\(\) \+ citasEquipoCard\(\)/);
  const lider = src.slice(src.indexOf("function viewLider"), src.indexOf("function horasTele"));
  assert.match(lider, /citasEquipoCard\(\)/);
  assert.doesNotMatch(fn, /liderPct|pct:\s*2|com\(\)/);
});

test("la tarjeta pinta el periodo, el conteo y solo las ventas de la tele elegida", () => {
  const ms = d => { const [y, m, da] = d.split("-").map(Number); return Date.UTC(y, m - 1, da); };
  const appts = {
    v1: { agendo: "luisa", teleId: "luisa", when: ms("2026-12-10"), createdAt: ms("2026-12-02"), sale: true, saleStatus: "aprobada" },
    c2: { agendo: "luisa", teleId: "luisa", when: ms("2026-12-12"), createdAt: ms("2026-12-03"), sale: false },
    m1: { agendo: "mary", teleId: "mary", when: ms("2026-12-08"), createdAt: ms("2026-12-01"), sale: true, saleStatus: "aprobada" },
    vieja: { agendo: "luisa", teleId: "luisa", when: ms("2026-11-02"), createdAt: ms("2026-11-01"), sale: true, saleStatus: "aprobada" }
  };
  const box = {
    addDays, ceBounds, ceMesDe, ceEtMes, ceResumen,
    telesLunaya: () => [{ id: "luisa", name: "Luisa Pérez" }, { id: "mary", name: "Mary Gómez" }],
    S: { f: {}, appts },
    today: () => "2026-12-17",
    esTeleProg: esProg,
    esc: s => String(s ?? ""),
    firstName2: n => String(n || "").trim().split(/\s+/)[0],
    memberName: id => ({ luisa: "Luisa Pérez", mary: "Mary Gómez" }[id] || id),
    fmt: () => "10 dic, 6:00 p.m.",
    apptItem: id => `<button data-appt="${id}">cita</button>`,
    laToMs: d => ms(d),
    Date
  };
  const fn = src.slice(src.indexOf("function citasEquipoCard"), src.indexOf("const firstName2"));
  vm.runInNewContext(fn, box);
  const def = box.citasEquipoCard();
  assert.match(def, /chip on" data-ceq="7d"|chip  on" data-ceq="7d"|class="chip on" data-ceq="7d"/);
  assert.match(def, /últimos 7 días y próximas/);
  assert.match(def, /Últimos 7 días/);
  assert.match(def, /Todas las citas \(/);
  assert.match(def, /Solo ventas \(/);
  assert.doesNotMatch(def, /id="ceq-a"/);
  assert.match(def, />Luisa</);
  assert.doesNotMatch(def, />Luisa \(/);

  box.S.f = { ceq: "q1", ceqM: "2026-12", lt: "luisa", ceqV: "v" };
  const q = box.citasEquipoCard();
  assert.match(q, /1 al 15 de dic 2026 · solo ventas/);
  assert.match(q, /class="chip on" data-ceq="q1"/);
  assert.match(q, /class="chip on" data-ceqv="v"/);
  assert.match(q, /Solo ventas \(1\)/);
  assert.match(q, /Todas las citas \(2\)/);
  assert.match(q, /data-lt="luisa"[^>]*>Luisa \(1\)/);
  assert.match(q, /data-appt="v1"/);
  assert.doesNotMatch(q, /data-appt="c2"|data-appt="m1"|data-appt="vieja"/);
  assert.match(q, /dic 2026/);
  assert.doesNotMatch(q, /2%|1%|comisión/i);
});

test("addDays sigue alineado con el calendario que usa el filtro", () => {
  assert.equal(addDays("2026-12-01", -1), "2026-11-30");
  assert.equal(addDays("2026-12-16", 0), "2026-12-16");
});
