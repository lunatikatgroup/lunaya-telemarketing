/* Lecturas perezosas de Lunaya.
   Firestore cobra una lectura por cada documento que un listener recibe, y otra más cada vez que ese documento cambia.
   Lo que solo se usa en una pantalla se escucha únicamente mientras esa pantalla está abierta
   (Presencia: Registrar y Citas; Inventario: Inventario; listas de Leads y canceladas: Leads; invitaciones: Equipo, Mi grupo y Mi equipo).
   Las listas grandes se abren la primera vez que se entra a su pantalla y se quedan abiertas (no se releen al volver). No cambia ninguna cifra ni lo que ve cada rol. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Lecturas = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  /* "En vivo" solo muestra a quien escribió hace menos de 60 min (PRES_MS en index.html).
     Al cambiar de base se escribe al instante; el latido solo renueva la hora. Cada latido cuesta una lectura a cada pantalla abierta. */
  const LATIDO_MS = 5 * 60e3;
  const VISTAS_PRESENCIA = ["registrar", "citas"];

  /* Familias que, una vez abiertas, se quedan abiertas mientras sigan permitidas: son listas grandes que casi no cambian.
     Cerrarlas al salir de la pantalla obligaría a releerlas completas al volver (pasada la media hora). Presencia NO es pegajosa: cambia cada minuto. */
  const PEGAJOSAS = { inventario: 1, listas: 1, canceladas: 1, invites: 1 };
  const VISTAS_INVITES = ["equipo", "grupo", "lider"];
  const fam = function (k) { const i = k.indexOf(":"); return i < 0 ? k : k.slice(0, i); };

  /* Lo que SE PUEDE escuchar según el rol (sin mirar la pantalla). ctx = { role, isOwner, bot, veInventario, listas, canceladas, invites }
     listas: "" | "propio" | "compartido"; canceladas: "" | "todas" | "dist|<uid>"; invites: "" | "todas" | "propias" */
  function disponibles(ctx) {
    const c = ctx || {};
    const out = [];
    if (c.veInventario) out.push("inventario");
    if (c.listas) out.push("listas:" + c.listas);
    if (c.canceladas) out.push("canceladas:" + c.canceladas);
    if (c.invites) out.push("invites:" + c.invites);
    return out;
  }

  /* ¿Qué hace falta escuchar ahora, según la pantalla? ctx = lo de arriba + view */
  function quiere(ctx) {
    const c = ctx || {};
    const out = [];
    const ve = c.role === "tele" || c.role === "admin" || !!c.isOwner || !!c.bot;
    if (ve && VISTAS_PRESENCIA.indexOf(c.view) >= 0) out.push("presencia");
    if (c.view === "inv" && c.veInventario) out.push("inventario");
    if (c.view === "juego" && c.listas) out.push("listas:" + c.listas);
    if ((c.view === "juego" || c.view === "cancel") && c.canceladas) out.push("canceladas:" + c.canceladas);
    if (VISTAS_INVITES.indexOf(c.view) >= 0 && c.invites) out.push("invites:" + c.invites);
    return out;
  }

  /* Abre lo que falta y cierra lo que ya no se usa. Llamarlo en cada render es seguro: no abre nada dos veces.
     abridores: objeto { clave: () => cerrar } o función clave => cerrar. */
  function crear() {
    const abiertos = {};
    const cerrar = function (k, alCerrar) {
      try { abiertos[k](); } catch (e) {}
      delete abiertos[k];
      if (alCerrar) { try { alCerrar(k); } catch (e) {} }
    };
    return {
      abiertos: abiertos,
      sync: function (quieren, abridores, alCerrar, permitidas) {
        const set = {}, famQuiere = {}, perm = {};
        (quieren || []).forEach(function (k) { set[k] = true; famQuiere[fam(k)] = true; });
        (permitidas || []).forEach(function (k) { perm[k] = true; });
        Object.keys(abiertos).forEach(function (k) {
          if (set[k]) return;
          /* Pegajosa: se queda abierta mientras siga permitida y no haya otra clave de su familia que la reemplace */
          if (PEGAJOSAS[fam(k)] && perm[k] && !famQuiere[fam(k)]) return;
          cerrar(k, alCerrar);
        });
        Object.keys(set).forEach(function (k) {
          if (abiertos[k]) return;
          const ab = typeof abridores === "function" ? abridores(k) : abridores && abridores[k];
          if (!ab) return;
          abiertos[k] = ab() || function () {};
        });
      },
      cerrarTodo: function (alCerrar) { const self = this; Object.keys(abiertos).forEach(function (k) { cerrar(k, alCerrar); }); }
    };
  }
  return { LATIDO_MS: LATIDO_MS, VISTAS_PRESENCIA: VISTAS_PRESENCIA, VISTAS_INVITES: VISTAS_INVITES, PEGAJOSAS: PEGAJOSAS, quiere: quiere, disponibles: disponibles, crear: crear };
});
