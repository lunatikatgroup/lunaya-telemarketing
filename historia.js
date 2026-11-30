/* A dónde está parada Lunaya (pestaña y, si aplica, área de Leads) y cómo se vuelve atrás.
   No habla con el navegador: index.html empuja el historial con estas mismas reglas. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Historia = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const AREAS = ["meta", "ref", "cartucho", "credito", "cumple", "cancel", "mios"];
  function lugar(view, area) {
    const v = String(view || "hoy").split("/")[0] || "hoy";
    if (v === "juego" && AREAS.indexOf(area) >= 0) return "juego/" + area;
    return v;
  }
  function partes(lugarStr) {
    const raw = String(lugarStr || "hoy").split("/");
    const view = raw[0] || "hoy";
    const area = view === "juego" && AREAS.indexOf(raw[1]) >= 0 ? raw[1] : "";
    return { view: view, area: area };
  }
  function desdeHash(hash) {
    const h = String(hash || "").replace(/^#/, "");
    if (!h || h.indexOf("unirme-") === 0) return null;
    let dec = h;
    try { dec = decodeURIComponent(h); } catch (e) { dec = h; }
    return partes(dec);
  }
  function padre(lugarStr) {
    const p = partes(lugarStr);
    if (p.view === "juego" && p.area) return "juego";
    if (p.view !== "hoy") return "hoy";
    return "";
  }
  function puedeAtras(lugarStr, n) {
    return (n || 0) > 0 || !!padre(lugarStr);
  }
  /* Al recargar, la pantalla actual queda arriba y la anterior queda debajo,
     para que el gesto de atrás no salga de Lunaya. */
  function semilla(lugarStr) {
    const ly = lugar(partes(lugarStr).view, partes(lugarStr).area);
    const p = padre(ly);
    if (p) return [{ ly: p, n: 0 }, { ly: ly, n: 1 }];
    return [{ ly: ly, n: 0 }];
  }
  function tocar(pila, lugarStr, modo) {
    const ly = lugar(partes(lugarStr).view, partes(lugarStr).area);
    const top = pila.length ? pila[pila.length - 1] : { ly: "hoy", n: 0 };
    if (modo === "push") {
      if (top.ly === ly) return pila.slice();
      return pila.concat([{ ly: ly, n: (top.n || 0) + 1 }]);
    }
    return pila.slice(0, -1).concat([{ ly: ly, n: top.n || 0 }]);
  }
  /* El botón Atrás y el gesto: si hay pasos, se deshace el último.
     Si ya no hay, se sube a la sección padre. Nunca se deja la pila vacía. */
  function retroceder(pila) {
    if (!pila.length) return [{ ly: "hoy", n: 0 }];
    const top = pila[pila.length - 1];
    if ((top.n || 0) > 0 && pila.length > 1) return pila.slice(0, -1);
    const p = padre(top.ly);
    if (!p || p === top.ly) return pila.slice();
    return pila.slice(0, -1).concat([{ ly: p, n: 0 }]);
  }
  return { AREAS: AREAS, lugar: lugar, partes: partes, desdeHash: desdeHash, padre: padre, puedeAtras: puedeAtras, semilla: semilla, tocar: tocar, retroceder: retroceder };
});
