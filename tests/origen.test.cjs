const test = require("node:test");
const assert = require("node:assert/strict");
const O = require("../origen.js");

const J = {
  AD1: { kind: "cliente", anuncio: true, ref: "Ruleta 4/14 Anuncio Meta nov 14" },
  SO1: { kind: "cliente", anuncio: true, sorteo: { premio: "olla" }, ref: "Sorteo nov" },
  ALT: { kind: "cliente", ref: "Altagracia Pérez", cita: "appt1" },
  CLI: { kind: "cliente", ref: "Rosa López" },
  AMI: { kind: "amiga", ref: "María Farias", padre: "AD1" },
  AMI2: { kind: "amiga", ref: "Lupe Díaz", padre: "CLI" },
  CAM: { kind: "campana", ref: "Katerine Luna" }
};

test("solo quien jugó directo en un anuncio es Meta", () => {
  assert.equal(O.tipo({ kind: "jugador", code: "AD1" }, J), "meta");
  assert.equal(O.tipo({ kind: "jugador", code: "SO1", prize: "Sorteo: olla" }, J), "meta");
});

test("la amiga de Altagracia (link de cliente desde una cita) es 4 en 14, no Meta", () => {
  assert.equal(O.tipo({ kind: "jugador", code: "ALT", ref: "Altagracia Pérez" }, J), "cliente");
  assert.equal(O.grupo(O.tipo({ kind: "jugador", code: "ALT" }, J)), "ref");
});

test("la amiga de alguien que llegó por un anuncio es referida, no Meta", () => {
  assert.equal(O.tipo({ kind: "jugador", code: "AMI" }, J), "amiga");
  assert.equal(O.grupo("amiga"), "ref");
  assert.equal(O.raizRef("AMI", J), "AMI");
  assert.equal(O.raizRef("AMI2", J), "CLI");
});

test("hoja, campaña y el nombre con «4/14» no se confunden", () => {
  assert.equal(O.tipo({ kind: "hoja", code: "AD1" }, J), "hoja");
  assert.equal(O.tipo({ kind: "jugador", code: "CAM" }, J), "campana");
  assert.equal(O.tipo({ kind: "jugador", code: "XX", ref: "Rosa 4/14" }, J), "cliente");
  assert.equal(O.tipo({ kind: "jugador", code: "XX", ref: "Anuncio Meta 14 nov" }, J), "meta");
});

test("etiquetas y conteo por socio", () => {
  assert.equal(O.etiqueta("meta"), "📣 Facebook · Anuncio Meta");
  assert.equal(O.etiqueta("cliente", "Altagracia Pérez", true), "👥 4 en 14 de Altagracia Pérez · de una cita");
  const c = O.contar([
    { kind: "jugador", code: "AD1", socioId: "k", status: "nuevo" },
    { kind: "jugador", code: "ALT", socioId: "k", status: "nuevo" },
    { kind: "jugador", code: "AD1", socioId: "s", status: "cita" }
  ], J);
  assert.deepEqual(c.k, { meta: { n: 1, nuevos: 1 }, ref: { n: 1, nuevos: 1 } });
  assert.deepEqual(c.s.meta, { n: 1, nuevos: 0 });
  assert.equal(O.colorSocio("abc"), O.colorSocio("abc"));
});

test("la sección de referidos tiene su propia dirección dentro de Leads", () => {
  const H = require("../historia.js");
  assert.equal(H.lugar("juego", "ref"), "juego/ref");
  assert.equal(H.padre("juego/ref"), "juego");
});

test("4 en 14: todos los links de clientes, no anuncios, campañas ni amigas", () => {
  assert.equal(O.es4en14({ kind: "cliente", ref: "Rosa" }), true);
  assert.equal(O.es4en14({ kind: "cliente", cita: "a1" }), true);
  assert.equal(O.es4en14({ kind: "cliente", anuncio: true }), false);
  assert.equal(O.es4en14({ kind: "campana" }), false);
  assert.equal(O.es4en14({ kind: "amiga" }), false);
});

test("anuncio activo: no terminado, no pausado y con movimiento reciente", () => {
  const now = 100 * 864e5, ad = { anuncio: true, createdAt: now - 30 * 864e5 };
  assert.equal(O.adActivo("A", ad, now - 2 * 864e5, {}, now, 14), true);
  assert.equal(O.adActivo("A", ad, now - 20 * 864e5, {}, now, 14), false);
  assert.equal(O.adActivo("A", { ...ad, createdAt: now - 864e5 }, 0, {}, now, 14), true);
  assert.equal(O.adActivo("A", { ...ad, until: now - 1 }, now, {}, now, 14), false);
  assert.equal(O.adActivo("A", ad, now, { x: { code: "A", estado: "PAUSED" } }, now, 14), false);
  assert.equal(O.adActivo("A", ad, 0, { x: { code: "A", estado: "ACTIVE" } }, now, 14), true);
  assert.equal(O.adActivo("A", { kind: "cliente" }, now, {}, now, 14), false);
});

test("adsDe: el reporte de un patrocinador no mezcla los anuncios de su emprendedor", () => {
  const J = {
    B1: { anuncio: true, socioId: "byron", ref: "Meta Byron", createdAt: 2 },
    B2: { sorteo: { premio: "olla" }, socioId: "byron", ref: "Sorteo Byron", createdAt: 1 },
    S1: { anuncio: true, socioId: "sebas", ref: "Meta Sebastián", createdAt: 9 },
    S2: { anuncio: true, socioId: "sebas", ref: "Otra de Sebastián", createdAt: 8 },
    C1: { kind: "cliente", socioId: "byron", ref: "4 en 14 de Byron" },
    U1: { anuncio: true, up: "byron", socioId: "sebas", ref: "Anuncio con up de Byron" }
  };
  const deByron = O.adsDe(J, "byron").map(([c]) => c);
  const deSebas = O.adsDe(J, "sebas").map(([c]) => c);
  assert.deepEqual(deByron, ["B1", "B2"]);
  assert.deepEqual(deSebas, ["S1", "S2", "U1"]);
  assert.equal(deByron.includes("S1") || deByron.includes("U1"), false);
  assert.equal(O.adsDe(J, "nadie").length, 0);
});

test("adResumen solo se aplica al reporte de Katerine, no al de un distribuidor ni al de un emprendedor", () => {
  assert.equal(O.usarResumenAd(true, false), true);
  assert.equal(O.usarResumenAd(true, true), false);
  assert.equal(O.usarResumenAd(false, false), false);
  assert.equal(O.usarResumenAd(false, true), false);
  const T = { leads: 3, citas: 1, demos: 0, ventas: 0, monto: 0, aprob: 0, montoAp: 0, refs: 0 };
  const RS = { leads: 60, citas: 32, demos: 11, ventas: 6, monto: 13426, aprob: 2, montoAp: 1656, refs: 63, gasto: 256.03 };
  const k = O.aplicarResumenAd(T, 10, RS, true);
  assert.equal(k.TS.leads, 60);
  assert.equal(k.TS.citas, 32);
  assert.equal(k.GS, 256.03);
  const b = O.aplicarResumenAd(T, 10, RS, false);
  assert.equal(b.TS.leads, 3);
  assert.equal(b.TS.citas, 1);
  assert.equal(b.GS, 10);
  /* con base: lo escrito a mano + lo que Lunaya contó después; nunca menos que Lunaya */
  const RS2 = { demos: 11, aprob: 4, base: { demos: 2, aprob: 1 } };
  const g = O.aplicarResumenAd({ demos: 5, aprob: 3 }, 0, RS2, true);
  assert.equal(g.TS.demos, 14);
  assert.equal(g.TS.aprob, 6);
  const h = O.aplicarResumenAd({ aprob: 5 }, 0, { aprob: 4 }, true);
  assert.equal(h.TS.aprob, 5);
});
