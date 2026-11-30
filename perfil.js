/* Perfil de cada distribuidor o emprendedor.
   Katerine (la dueña) conserva sus listas de siempre (cartucho, crédito, cumpleaños, canceladas, leads de Meta).
   Todos los demás empiezan con su perfil vacío: sus listas viven dentro de su propio perfil
   (members/{su uid}/...) y nadie más las ve ni las edita.
   Opcional: cada quien puede guardar sus documentos, enlaces (Drive, Dropbox…) y contactos. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.Perfil = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  /* ¿Usa listas propias (perfil vacío al inicio)? Todos menos la dueña, la cuenta de bots y las telemarketers. */
  function usaListasPropias(p) {
    p = p || {};
    if (p.isOwner || p.bot) return false;
    return p.role === "socio" || p.role === "admin";
  }
  function texto(v, max) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max); }
  /* Enlace de una carpeta o documento: Drive, Dropbox, OneDrive o cualquier página https */
  function enlaceOk(url) {
    const u = String(url || "").trim();
    return u.length > 10 && u.length <= 500 && /^https:\/\/[^\s/]+\.[^\s/]+(\/\S*)?$/i.test(u);
  }
  function fuenteEnlace(url) {
    const h = (String(url || "").match(/^https:\/\/([^/]+)/i) || [, ""])[1].toLowerCase();
    if (/(^|\.)(drive|docs)\.google\.com$/.test(h)) return "Google Drive";
    if (/(^|\.)dropbox\.com$/.test(h) || h === "db.tt") return "Dropbox";
    if (/(^|\.)onedrive\.live\.com$/.test(h) || h === "1drv.ms" || /\.sharepoint\.com$/.test(h)) return "OneDrive";
    if (/(^|\.)box\.com$/.test(h)) return "Box";
    if (/(^|\.)icloud\.com$/.test(h)) return "iCloud";
    return "Enlace";
  }
  function enlace(d) {
    const url = String((d || {}).url || "").trim();
    if (!enlaceOk(url)) return null;
    return { tipo: "enlace", titulo: texto(d.titulo, 80) || fuenteEnlace(url), url: url };
  }
  function contacto(d) {
    d = d || {};
    const nombre = texto(d.nombre, 80);
    const tel = String(d.tel || "").replace(/\D/g, "").slice(0, 15);
    const correo = texto(d.correo, 120).toLowerCase();
    if (!nombre && !tel) return null;
    if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return null;
    return { tipo: "contacto", nombre: nombre || tel, tel: tel, correo: correo, nota: texto(d.nota, 300) };
  }
  /* Documento chico guardado dentro del perfil (PDF, foto, Word, Excel). Si pesa más, que use un enlace. */
  const DOC_MAX = 650 * 1024;
  const DOC_TIPOS = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif)|application\/(msword|vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet)|vnd\.ms-excel)|text\/(plain|csv))$/i;
  function docOk(f) {
    f = f || {};
    if (!f.size || f.size > DOC_MAX) return "grande";
    if (!DOC_TIPOS.test(String(f.type || ""))) return "tipo";
    return "";
  }
  return { usaListasPropias, enlaceOk, fuenteEnlace, enlace, contacto, docOk, DOC_MAX };
});
