/* Los leads no se pueden dejar de ver (ni de guardar) en silencio */
const test = require("node:test"); const assert = require("node:assert"); const fs = require("fs"); const path = require("path"); const vm = require("vm");
const js = fs.readFileSync(path.join(__dirname, "..", "juego.js"), "utf8"); const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const trozo = (a, b) => { const i = js.indexOf(a), f = js.indexOf(b, i); assert.ok(i >= 0 && f > i, a); return js.slice(i, f); };
function mundo(){ const T = []; const c = {S:{}, console:{log(){}}, renders:0, setTimeout:(fn, ms) => { T.push({fn, ms}); return T.length; }, clearTimeout(){}, Date,
    esCuota:e => e.code==="resource-exhausted", fmt:() => "mié 5:00 p. m.", esc:String, grupoLead:l => l.g || "meta",
    laDate:ms => new Date(ms).toISOString().slice(0,10), today:() => "2026-12-17", addDays:() => "2026-12-16"};
  c.render = () => c.renders++; vm.createContext(c);
  vm.runInContext(trozo("const esperaEscucha", "/* Suscribe links y prospectos") + ";this.esperaEscucha=esperaEscucha;", c); return {c, T}; }

test("si la escucha de leads se cae, avisa, se vuelve a abrir sola y el aviso se quita al volver", () => {
  const {c, T} = mundo(); let abiertas = 0, H; const off = c.escuchaViva("leads|x", (bien, mal) => { abiertas++; H = {bien, mal}; return () => {}; });
  H.bien(); assert.equal(c.leadsCaidos(), "");
  H.mal({code:"unavailable"}); assert.match(c.leadsCaidos(), /no se está actualizando/); assert.equal(T[0].ms, 3000);
  T[0].fn(); assert.equal(abiertas, 2); H.bien(); assert.equal(c.leadsCaidos(), "");
  H.mal({code:"unavailable"}); off(); T[T.length-1].fn(); assert.equal(abiertas, 2, "cerrada no se reabre"); assert.equal(c.leadsCaidos(), "");
});
test("límite diario: espera 15 minutos y lo dice; sin permiso: se rinde tras 3 reintentos", () => {
  const {c, T} = mundo(); let H; c.escuchaViva("a", (b, m) => { H = {m}; return () => {}; });
  H.m({code:"resource-exhausted"}); assert.equal(T[0].ms, 15*60e3); assert.match(c.leadsCaidos(), /límite diario/);
  const o = mundo(); let n = 0, G; o.c.escuchaViva("b", (b, m) => { n++; G = m; return () => {}; });
  for (let i = 0; i < 6; i++){ const q = o.T.length; G({code:"permission-denied"}); if (o.T.length > q) o.T[o.T.length-1].fn(); }
  assert.equal(n, 4); assert.equal(o.c.leadsCaidos(), ""); assert.ok(o.c.esperaEscucha(20, false) <= 5*60e3);
});
test("último lead: cuenta también los ya llamados, solo Meta y solo de ese distribuidor", () => {
  const {c} = mundo(); const at = d => Date.parse(d); const l = (name, d, x) => ({name, at:at(d), kind:"jugador", socioId:"k", status:"nuevo", ...x});
  c.S.leads = {a:l("Ana","2026-12-16T20:00Z",{status:"llamado"}), b:l("Bea","2026-12-17T17:00Z",{status:"cita"}), x:l("Otro","2026-12-17T18:00Z",{socioId:"z"}), r:l("Ref","2026-12-17T19:00Z",{g:"ref"})};
  const h = c.llegadasMeta("k"); assert.match(h, /Bea/); assert.match(h, /Hoy <b>1<\/b> · Ayer <b>1<\/b>/);
});
test("una falla de conexión nunca dice «ya participó», y se pone al día si cambió el link", () => {
  const c = {}; vm.createContext(c); vm.runInContext(trozo("const yaEstaba", "async function startJuego") + ";this.y=yaEstaba;", c);
  assert.equal(c.y({code:"unavailable"}), false); assert.equal(c.y({code:"resource-exhausted"}), false); assert.equal(c.y({code:"permission-denied", message:"429 quota"}), false); assert.equal(c.y({code:"permission-denied"}), true);
  const J = {n:5, ref:"A"}; assert.equal(c.ponerAlDia(J, {n:5, ref:"A"}), false); assert.equal(c.ponerAlDia(J, {n:5, ref:"B"}), true); assert.equal(J.ref, "B");
  assert.equal((js.match(/yaEstaba\(e\)/g)||[]).length, 3);
});
test("el aviso sale en todas las pantallas y las dos escuchas lo usan", () => {
  assert.match(html, /leadsCaidos\(\)/); assert.match(js, /escuchaViva\("juegos\|"/); assert.match(js, /escuchaViva\("leads\|"/);
});
