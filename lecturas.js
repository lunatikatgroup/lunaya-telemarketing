/* Lecturas perezosas de Lunaya.
   Firestore cobra una lectura por cada documento que un listener recibe, y otra más cada vez que ese documento cambia.
   Lo que solo se usa en una pantalla se escucha únicamente mientras esa pantalla está abierta
   (Presencia: Registrar y Citas; Inventario: Inventario). No cambia ninguna cifra ni lo que ve cada rol. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Lecturas = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  /* "En vivo" solo muestra a quien escribió hace menos de 60 min (PRES_MS en index.html).
     Al cambiar de base se escribe al instante; el latido solo renueva la hora. Cada latido cuesta una lectura a cada pantalla abierta. */
  const LATIDO_MS = 5 * 60e3;
  const VISTAS_PRESENCIA = ["registrar", "citas"];

  /* ¿Qué escuchas perezosas hacen falta ahora? ctx = { view, role, isOwner, bot, veInventario } */
  function quiere(ctx) {
    const c = ctx || {};
    const out = [];
    const ve = c.role === "tele" || c.role === "admin" || !!c.isOwner || !!c.bot;
    if (ve && VISTAS_PRESENCIA.indexOf(c.view) >= 0) out.push("presencia");
    if (c.view === "inv" && c.veInventario) out.push("inventario");
    return out;
  }

  /* Abre lo que falta y cierra lo que ya no se usa. Llamarlo en cada render es seguro: no abre nada dos veces. */
  function crear() {
    const abiertos = {};
    return {
      abiertos: abiertos,
      sync: function (quieren, abridores, alCerrar) {
        const set = {};
        (quieren || []).forEach(function (k) { set[k] = true; });
        Object.keys(abiertos).forEach(function (k) {
          if (set[k]) return;
          try { abiertos[k](); } catch (e) {}
          delete abiertos[k];
          if (alCerrar) { try { alCerrar(k); } catch (e) {} }
        });
        Object.keys(set).forEach(function (k) {
          if (abiertos[k] || !abridores[k]) return;
          abiertos[k] = abridores[k]() || function () {};
        });
      },
      cerrarTodo: function (alCerrar) { this.sync([], {}, alCerrar); }
    };
  }
  return { LATIDO_MS: LATIDO_MS, VISTAS_PRESENCIA: VISTAS_PRESENCIA, quiere: quiere, crear: crear };
});
