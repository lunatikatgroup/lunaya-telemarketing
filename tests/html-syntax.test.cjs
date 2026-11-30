const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

/* Cada <script> inline se parsea como el navegador (cuerpo de función).
   Un identificador repetido, como el r2 de la nómina contra el de la calculadora, tira SyntaxError y la app no carga. */
function inlineScripts(html) {
  const out = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (/\bsrc\s*=/i.test(m[1] || "")) continue;
    const body = m[2];
    if (!body.trim()) continue;
    out.push(body);
  }
  return out;
}

for (const file of ["index.html", "jugar.html"]) {
  test(`${file}: cada script inline parsea`, () => {
    const html = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
    const scripts = inlineScripts(html);
    const min = file === "index.html" ? 4 : 2;
    assert.ok(scripts.length >= min, `${file} debería tener al menos ${min} scripts inline, hay ${scripts.length}`);
    scripts.forEach((src, i) => {
      try {
        new Function(src);
      } catch (e) {
        assert.fail(`${file} script inline #${i}: ${e.message}`);
      }
    });
  });
}
