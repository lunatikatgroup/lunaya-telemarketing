#!/usr/bin/env node
/* Guarda el corte diario de lo invertido en Meta.
   gasto-meta.json lo reescribe cada mañana (~5:38 am, hora del Pacífico) la tarea que lee Meta:
   {at, fuente, por:{código: acumulado}, otros:[…]}. Esa reescritura no trae `historial`.
   Este script lo conserva y le agrega el corte del día: historial["AAAA-MM-DD"] = {código: acumulado},
   con la fecha (hora del Pacífico) de `at`. Si la tarea borró el historial, se recupera del archivo anterior.
   Uso: node scripts/gasto-historial.cjs gasto-meta.json [archivo-anterior.json] */
const fs = require("fs");
const TZ = "America/Los_Angeles";
function diaPT(ms) {
  const o = {};
  new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms)).forEach(p => { o[p.type] = p.value; });
  return `${o.year}-${o.month}-${o.day}`;
}
function corte(por) {
  const c = {};
  Object.keys(por || {}).sort().forEach(k => { const v = +por[k]; if (Number.isFinite(v)) c[k] = Math.round(v * 100) / 100; });
  return c;
}
function fusionar(nuevo, anterior) {
  const out = Object.assign({}, nuevo || {});
  const hist = Object.assign({}, (anterior && anterior.historial) || {}, (nuevo && nuevo.historial) || {});
  if (nuevo && nuevo.at && nuevo.por) hist[diaPT(nuevo.at)] = corte(nuevo.por);
  const orden = {};
  Object.keys(hist).sort().forEach(d => { orden[d] = hist[d]; });
  out.historial = orden;
  return out;
}
module.exports = { fusionar, diaPT, corte };
if (require.main === module) {
  const [f, antes] = process.argv.slice(2);
  if (!f) { console.error("Falta gasto-meta.json"); process.exit(1); }
  const nuevo = JSON.parse(fs.readFileSync(f, "utf8"));
  let anterior = null;
  if (antes && fs.existsSync(antes)) { try { anterior = JSON.parse(fs.readFileSync(antes, "utf8")); } catch { anterior = null; } }
  const r = fusionar(nuevo, anterior);
  const txt = JSON.stringify(r, null, 1) + "\n";
  if (txt !== fs.readFileSync(f, "utf8")) { fs.writeFileSync(f, txt); console.log("historial al", diaPT(nuevo.at || Date.now())); }
  else console.log("sin cambios");
}
