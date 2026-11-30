/* «Jugó su propio 4 en 14»: la clienta dueña del link no puede ser su propia referida.
   Pedido de Katerine (30 nov 2026): si la clienta juega su mismo link se repite y no suma.
   Se reconoce por el teléfono (el del cliente guardado en leads/{code}_ref, o el de la amiga en refLead)
   o por el nombre (mismo nombre y apellido que el dueño del link). No borra nada: solo deja de contarlo. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Propio = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const ETIQUETA = "Jugó su propio 4 en 14 (no suma)";
  /* Teléfono a 10 dígitos (quita el 1 de EE. UU.) */
  function tel(t) { const d = String(t || "").replace(/\D/g, ""); const x = d.length === 11 && d[0] === "1" ? d.slice(1) : d; return x.length === 10 ? x : ""; }
  /* Nombre sin acentos, sin signos, en minúsculas, palabras separadas por un espacio */
  function nombre(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-zñ\s]/g, " ").replace(/\s+/g, " ").trim();
  }
  const VACIAS = new Set(["de", "del", "la", "las", "los", "y", "mi", "sra", "sr", "dona", "don"]);
  const palabras = s => nombre(s).split(" ").filter(w => w.length > 1 && !VACIAS.has(w));
  /* Mismo nombre: iguales, o el mismo primer nombre y todas las palabras del más corto están en el otro
     (Nancy Maldonado = Nancy Maldonado Pérez). Si uno trae solo el primer nombre, no basta (hay muchas Nancy). */
  function mismoNombre(a, b) {
    const A = palabras(a), B = palabras(b); if (!A.length || !B.length) return false;
    if (A.join(" ") === B.join(" ")) return true;
    if (A.length < 2 || B.length < 2 || A[0] !== B[0]) return false;
    const [c, l] = A.length <= B.length ? [A, B] : [B, A]; const L = new Set(l);
    return c.every(w => L.has(w));
  }
  /* Teléfono del dueño del link: el del cliente (leads/{code}_ref) o, si es el link de una amiga, el de su registro (refLead = padre_tel) */
  function telDueno(juego, refDoc) {
    const t = tel(refDoc && refDoc.tel); if (t) return t;
    const m = String((juego && juego.refLead) || "").match(/_(\d{10})$/); return m ? m[1] : "";
  }
  /* Links donde aplica: los de clientes (4 en 14) y los de amigas. No anuncios, sorteos ni campañas. */
  const aplica = j => !!j && !j.anuncio && !j.sorteo && j.kind !== "campana";
  /* En el juego (antes de guardar): quien llena el formulario es la dueña del link */
  function esDuena(juego, nombreJugador, telJugador, refDoc) {
    if (!aplica(juego)) return false;
    const td = telDueno(juego, refDoc), tj = tel(telJugador);
    if (td && tj && td === tj) return true;
    return [juego.ref, juego.alias, refDoc && refDoc.name].some(n => n && mismoNombre(n, nombreJugador));
  }
  /* En Lunaya: el prospecto (jugador u hoja) es la misma dueña del link */
  function esPropio(lead, juegos, leads) {
    if (!lead || (lead.kind !== "jugador" && lead.kind !== "hoja")) return false;
    const j = (juegos || {})[lead.code]; if (!aplica(j)) return false;
    return esDuena(j, lead.name, lead.tel, (leads || {})[lead.code + "_ref"]);
  }
  return { ETIQUETA, tel, nombre, mismoNombre, telDueno, aplica, esDuena, esPropio };
});
