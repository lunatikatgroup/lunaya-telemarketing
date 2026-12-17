const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const V = require("../ventas.js");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const mod = fs.readFileSync(path.join(root, "ventas.js"), "utf8");

function ms(d) {
  const p = d.split("-").map(Number);
  return Date.UTC(p[0], p[1] - 1, p[2]);
}

test("1 al 15 y 16 al fin cubren el mes sin pisarse, incluido el 30, el 31 y febrero", () => {
  const q1 = V.corte("2026-12", "q1");
  const q2 = V.corte("2026-12", "q2");
  assert.equal(q1.desde, "2026-12-01");
  assert.equal(q1.hasta, "2026-12-16");
  assert.equal(q1.hastaDia, 15);
  assert.equal(q1.etiqueta, "1 al 15 de diciembre 2026");
  assert.equal(q2.desde, "2026-12-16");
  assert.equal(q2.hasta, "2027-01-01");
  assert.equal(q2.hastaDia, 31);
  assert.equal(q1.hasta, q2.desde);
  assert.equal(q2.etiqueta, "16 al 31 de diciembre 2026");

  const nov = V.corte("2026-11", "q2");
  assert.equal(nov.hastaDia, 30);
  assert.equal(nov.hasta, "2026-12-01");
  assert.equal(nov.etiqueta, "16 al 30 de noviembre 2026");

  const feb = V.corte("2026-02", "q2");
  assert.equal(feb.hastaDia, 28);
  assert.equal(feb.hasta, "2026-03-01");
  const bis = V.corte("2028-02", "q2");
  assert.equal(bis.hastaDia, 29);
  assert.equal(bis.hasta, "2028-03-01");
  assert.equal(bis.etiqueta, "16 al 29 de febrero 2028");

  assert.equal(V.corte("2026-12", "otra").mitad, "q1");
  assert.equal(V.corte("no-es", "q1"), null);
});

test("el día 15 cae en la primera quincena y el 16 en la segunda", () => {
  const q1 = V.corte("2026-12", "q1");
  const q2 = V.corte("2026-12", "q2");
  const teles = [{ id: "ana", name: "Ana" }];
  const appts = {
    d15: { teleId: "ana", sale: true, when: ms("2026-12-15") + 20 * 3600e3, saleStatus: "aprobada", amount: 10 },
    d16: { teleId: "ana", sale: true, when: ms("2026-12-16") + 3600e3, saleStatus: "pendiente", amount: 20 },
    fin: { teleId: "ana", sale: true, when: ms("2026-12-31") + 18 * 3600e3, saleStatus: "cancelada", amount: 30 },
    ene: { teleId: "ana", sale: true, when: ms("2027-01-01"), saleStatus: "aprobada", amount: 40 }
  };
  const a = V.resumen(teles, appts, ms(q1.desde), ms(q1.hasta))[0];
  const b = V.resumen(teles, appts, ms(q2.desde), ms(q2.hasta))[0];
  assert.equal(a.aprobadas, 1);
  assert.equal(a.total, 1);
  assert.equal(b.pendientes, 1);
  assert.equal(b.canceladas, 1);
  assert.equal(b.aprobadas, 0);
  assert.equal(b.total, 2);
});

test("la lista trae a todas las telemarketers del programa, también las de 0, y no a las externas", () => {
  const members = {
    zoe: { role: "tele", name: "Zoe", upline: "" },
    ana: { role: "tele", name: "Ana", upline: "" },
    carly: { role: "tele", name: "Carly", upline: "", lider: true },
    ext: { role: "tele", name: "Externa", upline: "dist" },
    baja: { role: "baja", prevRole: "tele", name: "Ya no", upline: "" },
    dist: { role: "socio", tipo: "Socio distribuidor", name: "Daniel" }
  };
  const teles = V.telesPrograma(members);
  assert.deepEqual(teles.map(t => t.id), ["ana", "carly", "zoe"]);
  const q1 = V.corte("2026-12", "q1");
  const appts = {
    a1: { teleId: "ana", sale: true, when: ms("2026-12-04"), saleStatus: "aprobada", amount: 100, tipoVisita: "venta" },
    a2: { teleId: "ana", sale: true, when: ms("2026-12-05"), amount: 50 },
    a3: { teleId: "ana", sale: true, when: ms("2026-12-06"), saleStatus: "cancelada", amount: 20 },
    fuera: { teleId: "ana", sale: true, when: ms("2026-11-20"), saleStatus: "aprobada", amount: 999 },
    serv: { teleId: "ana", sale: true, tipoVisita: "servicio", when: ms("2026-12-07"), saleStatus: "aprobada", amount: 80 },
    no: { teleId: "ana", sale: false, when: ms("2026-12-08") },
    deExt: { teleId: "ext", sale: true, when: ms("2026-12-03"), saleStatus: "aprobada", amount: 70 },
    deZoe: { teleId: "zoe", agendo: "ana", sale: true, when: ms("2026-12-09"), saleStatus: "aprobada", amount: 15 }
  };
  const rows = V.resumen(teles, appts, ms(q1.desde), ms(q1.hasta));
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map(r => r.id), ["ana", "carly", "zoe"]);
  const ana = rows[0];
  assert.equal(ana.aprobadas, 1);
  assert.equal(ana.pendientes, 1);
  assert.equal(ana.canceladas, 1);
  assert.equal(ana.total, 3);
  assert.equal(rows[1].name, "Carly");
  assert.equal(rows[1].total, 0);
  assert.equal(rows[1].aprobadas, 0);
  assert.equal(rows[2].total, 1);
  assert.equal(rows.some(r => r.id === "ext"), false);
});

test("el detalle de una telemarketer trae cliente, producto, monto, quién vendió, distribución y estado", () => {
  const q2 = V.corte("2026-12", "q2");
  const appts = {
    uno: {
      teleId: "ana", sale: true, when: ms("2026-12-20"), saleStatus: "pendiente", amount: 1500,
      client: "Celia", producto: "Olla", socioId: "rebe", pasoPor: "kat"
    },
    dos: {
      teleId: "ana", sale: true, when: ms("2026-12-18"), saleStatus: "aprobada", amount: 800,
      nomVenta: "Dora", socioId: "jorge"
    },
    otra: { teleId: "zoe", sale: true, when: ms("2026-12-19"), saleStatus: "cancelada", client: "No" }
  };
  const rows = V.detalle(appts, "ana", ms(q2.desde), ms(q2.hasta), {
    dist: a => a.pasoPor || "kat"
  });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].cliente, "Celia");
  assert.equal(rows[0].producto, "Olla");
  assert.equal(rows[0].monto, 1500);
  assert.equal(rows[0].socioId, "rebe");
  assert.equal(rows[0].distId, "kat");
  assert.equal(rows[0].estado, "pendiente");
  assert.equal(rows[1].cliente, "Dora");
  assert.equal(rows[1].estado, "aprobada");
  assert.equal(rows[1].distId, "kat");
});

test("solo la líder del programa entra; Dirección, el distribuidor y una telemarketer normal no", () => {
  assert.equal(V.puedeVer({ role: "tele", lider: true, upline: "" }), true);
  assert.equal(V.puedeVer({ role: "tele", lider: true }), true);
  assert.equal(V.puedeVer({ role: "admin", isOwner: true }), false);
  assert.equal(V.puedeVer({ role: "admin" }), false);
  assert.equal(V.puedeVer({ role: "admin", lider: true, upline: "", isOwner: true }), false);
  assert.equal(V.puedeVer({ role: "tele", upline: "" }), false);
  assert.equal(V.puedeVer({ role: "tele", lider: false, upline: "" }), false);
  assert.equal(V.puedeVer({ role: "tele", lider: true, upline: "dist" }), false);
  assert.equal(V.puedeVer({ role: "socio", tipo: "Socio distribuidor", lider: true, isOwner: true }), false);
  assert.equal(V.puedeVer({ role: "socio", tipo: "Socio distribuidor" }), false);
  assert.equal(V.puedeVer({ role: "socio", tipo: "Emprendedor" }), false);
  assert.equal(V.puedeVer(null), false);
});

test("el módulo no lee Firestore ni calcula nómina", () => {
  assert.doesNotMatch(mod, /firestore|S\.db|\.collection\(|onSnapshot|comision|liderPct|sueldo|nomina/);
});

function cuerpo(nombre) {
  const start = html.indexOf("function " + nombre);
  assert.ok(start >= 0, "no está " + nombre);
  const rest = html.slice(start + 1);
  const salto = rest.search(/\nfunction |\nconst /);
  assert.ok(salto > 0, "sin cierre " + nombre);
  return html.slice(start, start + 1 + salto);
}

test("Ventas es una pestaña solo de la líder del programa, y no pide lecturas", () => {
  assert.match(html, /<script src="ventas\.js\?v=/);
  const vista = cuerpo("viewVentas");
  assert.match(vista, /Ventas\.corte\(/);
  assert.match(vista, /Ventas\.resumen\(/);
  assert.match(vista, /Ventas\.telesPrograma\(S\.members\)/);
  assert.match(vista, /data-vq="q1"/);
  assert.match(vista, /data-vq="q2"/);
  assert.match(vista, /1 al 15/);
  assert.match(vista, /16 al fin de mes/);
  assert.match(vista, /data-vtel=/);
  assert.match(vista, /data-ss2=/);
  assert.match(vista, /Pendiente/);
  assert.match(vista, /Aprobada/);
  assert.match(vista, /Cancelada/);
  assert.match(vista, /laToMs\(c\.desde/);
  assert.match(vista, /solo para la líder de telemarketing del programa/);
  assert.doesNotMatch(vista, /Dirección/);
  assert.doesNotMatch(vista, /S\.db|\.collection\(|onSnapshot|comision|liderPct|sueldo|nomina|2%|1%/);
  assert.equal(html.split("function escribirEstadoVenta").length - 1, 1);
  const ver = cuerpo("veVentasEspacio");
  assert.match(ver, /isDist\(\)\) return false/);
  assert.match(ver, /window\.Ventas\.puedeVer/);
  assert.match(ver, /r==="tele" && !!\(S\.me && S\.me\.lider\) && !\(S\.me && S\.me\.upline\)/);
  assert.doesNotMatch(ver, /r==="admin"/);
  const tabs = cuerpo("tabsFor");
  assert.match(tabs, /\["ventas","Ventas"\]/);
  assert.match(tabs, /veVentasEspacio\(r\)/);
  assert.doesNotMatch(tabs, /r==="admin"\) tabs = \[\["ventas"/);
  assert.match(html, /isDist\(\) \? \[\["hoy","Hoy"\],\["citas","Citas"\],\["juego","Leads"\],\["grupo","Mi grupo"\],\["pagos","Pagos"\],\["ranking","Ranking"\]\]/);
  assert.doesNotMatch(cuerpo("viewGrupo"), /viewVentas|data-vtel|data-vq/);
  assert.doesNotMatch(cuerpo("viewPagosDist"), /viewVentas|data-vtel|data-vq/);
});

test("la barra inferior muestra Ventas solo a la líder del programa", () => {
  const src = html.slice(html.indexOf("function veVentasEspacio"), html.indexOf("function syncNavHints"));
  const Ventas = V;
  function barra(me, r) {
    const ctx = {
      isDist: () => !!(me && me.role === "socio" && me.tipo === "Socio distribuidor"),
      sinTele: () => false,
      veCobranza: () => false,
      window: { Ventas: Ventas },
      S: { me: me, isOwner: !!(me && me.isOwner) }
    };
    vm.runInNewContext(src + "\nthis.tabs = tabsFor(" + JSON.stringify(r) + ");\nthis.ve = veVentasEspacio(" + JSON.stringify(r) + ");", ctx);
    return ctx;
  }
  function ids(ctx) { return Array.from(ctx.tabs, t => String(t[0])); }
  const lider = barra({ role: "tele", lider: true, upline: "" }, "tele");
  assert.equal(lider.ve, true);
  assert.equal(ids(lider)[0], "hoy");
  assert.equal(ids(lider)[1], "ventas");
  assert.equal(String(lider.tabs.find(t => String(t[0]) === "ventas")[1]), "Ventas");
  const admin = barra({ role: "admin", isOwner: true, lider: true }, "admin");
  assert.equal(admin.ve, false);
  assert.equal(ids(admin).includes("ventas"), false);
  assert.equal(ids(admin)[0], "hoy");
  assert.equal(ids(admin).includes("pagos"), true);
  const admin2 = barra({ role: "admin" }, "admin");
  assert.equal(admin2.ve, false);
  assert.equal(ids(admin2).includes("ventas"), false);
  const tele = barra({ role: "tele", upline: "" }, "tele");
  assert.equal(tele.ve, false);
  assert.equal(ids(tele).includes("ventas"), false);
  assert.equal(ids(tele).includes("pagos"), true);
  const externa = barra({ role: "tele", lider: true, upline: "dist" }, "tele");
  assert.equal(externa.ve, false);
  assert.equal(ids(externa).includes("ventas"), false);
  const dist = barra({ role: "socio", tipo: "Socio distribuidor", lider: true, isOwner: true }, "socio");
  assert.equal(dist.ve, false);
  assert.equal(ids(dist).includes("ventas"), false);
  assert.equal(ids(dist).includes("grupo"), true);
  const emp = barra({ role: "socio", tipo: "Emprendedor" }, "socio");
  assert.equal(emp.ve, false);
  assert.equal(ids(emp).includes("ventas"), false);

  function veSinModulo(me, r) {
    const ctx = { isDist: () => false, window: {}, S: { me: me, isOwner: !!(me && me.isOwner) } };
    vm.runInNewContext(html.slice(html.indexOf("function veVentasEspacio"), html.indexOf("function tabsFor")) + "\nthis.out = veVentasEspacio(" + JSON.stringify(r) + ");", ctx);
    return ctx.out;
  }
  assert.equal(veSinModulo({ role: "tele", lider: true, upline: "" }, "tele"), true);
  assert.equal(veSinModulo({ role: "admin", isOwner: true }, "admin"), false);
  assert.equal(veSinModulo({ role: "tele", upline: "" }, "tele"), false);
});
