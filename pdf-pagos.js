/* PDF de los reportes de pago. No calcula montos: solo pinta lo que ya armó Pagos. */
(function (root) {
  const CDN_JSPDF = "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js";
  const CDN_AUTO = "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js";
  const VINO = [122, 40, 64];
  const CREMA = [251, 246, 240];
  const TOT = [244, 233, 236];

  function loadScript(src) {
    if (typeof document === "undefined") return Promise.reject(new Error("sin documento"));
    return new Promise((ok, no) => {
      const ya = [...document.scripts].find(s => s.src === src);
      if (ya) {
        if (ya.dataset.ok === "1") return ok();
        ya.addEventListener("load", () => ok());
        ya.addEventListener("error", no);
        return;
      }
      const sc = document.createElement("script");
      sc.src = src;
      sc.onload = () => { sc.dataset.ok = "1"; ok(); };
      sc.onerror = no;
      document.head.appendChild(sc);
    });
  }

  function jsPDFCtor() {
    if (root.jspdf && root.jspdf.jsPDF) return root.jspdf.jsPDF;
    if (typeof require === "function") {
      try { return require("jspdf").jsPDF || require("jspdf"); } catch (e) {}
    }
    return null;
  }

  function autoTableFn(doc) {
    if (doc && typeof doc.autoTable === "function") return (d, o) => d.autoTable(o);
    if (typeof require === "function") {
      try {
        const m = require("jspdf-autotable");
        const fn = m.default || m;
        if (typeof fn === "function") return fn;
      } catch (e) {}
    }
    return null;
  }

  async function cargar() {
    if (typeof document === "undefined") return;
    if (!(root.jspdf && root.jspdf.jsPDF)) await loadScript(CDN_JSPDF);
    const Doc = jsPDFCtor();
    const probe = Doc ? new Doc() : null;
    if (!probe || typeof probe.autoTable !== "function") await loadScript(CDN_AUTO);
  }

  function appBase() {
    if (typeof location === "undefined") return "";
    try {
      const u = new URL(location.href);
      u.hash = "";
      u.search = "";
      if (!u.pathname.endsWith("/")) u.pathname = u.pathname.replace(/[^/]+$/, "");
      return u.href;
    } catch (e) { return ""; }
  }

  function slugPeriodo(txt) {
    const s = String(txt || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const meses = { ene: "ene", feb: "feb", mar: "mar", abr: "abr", may: "may", jun: "jun", jul: "jul", ago: "ago", sept: "sep", sep: "sep", oct: "oct", nov: "nov", dic: "dic" };
    const hits = [...s.matchAll(/(\d{1,2})\s*([a-z]{3,4})/g)];
    if (hits.length >= 2) {
      const a = hits[0], b = hits[hits.length - 1];
      return (meses[a[2]] || a[2]) + a[1] + "-" + (meses[b[2]] || b[2]) + b[1];
    }
    return s.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "periodo";
  }

  function nombreArchivo(prefijo, periodoTxt) {
    return String(prefijo || "Reporte") + "-" + slugPeriodo(periodoTxt) + ".pdf";
  }

  function texto(v) {
    return String(v == null ? "" : v)
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/→/g, " a ")
      .replace(/—/g, "-")
      .replace(/–/g, "-")
      .replace(/\s+/g, " ")
      .trim();
  }

  async function entregar(blob, filename) {
    const name = filename || "reporte.pdf";
    const file = typeof File === "function" ? new File([blob], name, { type: "application/pdf" }) : null;
    if (file && navigator.canShare && navigator.share) {
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: name });
          return "share";
        }
      } catch (e) {
        if (e && (e.name === "AbortError" || e.name === "NotAllowedError")) {
          if (e.name === "AbortError") return "cancel";
        }
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "download";
  }

  function pie(doc, page, total) {
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text("Lunaya · Lunatikat Group · Página " + page + " de " + total, w / 2, h - 16, { align: "center" });
  }

  function encabezado(doc, d) {
    const w = doc.internal.pageSize.getWidth();
    doc.setFillColor(VINO[0], VINO[1], VINO[2]);
    doc.rect(0, 0, w, 8, "F");
    doc.setTextColor(VINO[0], VINO[1], VINO[2]);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("LUNAYA", 28, 26);
    doc.setFontSize(16);
    doc.text(texto(d.titulo || "Reporte de pago"), 28, 44);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(texto(d.subtitulo || "Distribución de Katerine Luna · Lunatikat Group"), 28, 58);
    doc.text(texto((d.periodo || "") + (d.generado ? " · Generado el " + d.generado : "")), 28, 70);
    return 82;
  }

  function tiles(doc, y, items) {
    if (!items || !items.length) return y;
    const w = doc.internal.pageSize.getWidth();
    const gap = 8;
    const n = items.length;
    const boxW = (w - 56 - gap * (n - 1)) / n;
    items.forEach((t, i) => {
      const x = 28 + i * (boxW + gap);
      doc.setFillColor(CREMA[0], CREMA[1], CREMA[2]);
      doc.setDrawColor(232, 214, 220);
      doc.roundedRect(x, y, boxW, 36, 4, 4, "FD");
      doc.setTextColor(VINO[0], VINO[1], VINO[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(texto(t.v), x + 8, y + 16);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(122, 90, 48);
      doc.text(texto(t.l).toUpperCase(), x + 8, y + 28);
    });
    return y + 46;
  }

  function tabla(doc, y, head, body, opts) {
    const fn = autoTableFn(doc);
    if (!fn) throw new Error("No se pudo cargar la tabla del PDF");
    const cols = (head && head[0] ? head[0].length : (body[0] || []).length) || 1;
    const font = cols >= 11 ? 6.4 : cols >= 8 ? 7.2 : 8.2;
    fn(doc, {
      startY: y,
      head: head,
      body: body,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: font,
        cellPadding: cols >= 11 ? 2.2 : 3,
        overflow: "linebreak",
        valign: "middle",
        textColor: [34, 34, 34],
        lineColor: [230, 220, 220],
        lineWidth: 0.3,
        minCellHeight: 12
      },
      headStyles: {
        fillColor: VINO,
        textColor: 255,
        fontStyle: "bold",
        halign: "center",
        valign: "middle"
      },
      alternateRowStyles: { fillColor: [251, 248, 244] },
      columnStyles: (opts && opts.columnStyles) || {},
      margin: { left: 22, right: 22, bottom: 28 },
      tableWidth: doc.internal.pageSize.getWidth() - 44,
      rowPageBreak: "avoid",
      showHead: "everyPage",
      didParseCell: data => {
        if (data.section === "body" && data.row && data.row.raw && data.row.raw._tot) {
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.fillColor = TOT;
          data.cell.styles.textColor = VINO;
        }
        if (data.section === "body" && data.column.index > 0) data.cell.styles.halign = "right";
        if (data.section === "head" && data.column.index > 0) data.cell.styles.halign = "right";
        if (data.column.index === 0) data.cell.styles.halign = "left";
      }
    });
    return doc.lastAutoTable.finalY + 14;
  }

  function seccion(doc, y, titulo) {
    const h = doc.internal.pageSize.getHeight();
    if (y > h - 70) { doc.addPage(); y = 36; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(VINO[0], VINO[1], VINO[2]);
    doc.text(texto(titulo), 28, y);
    return y + 8;
  }

  function filasTxt(rows) {
    return (rows || []).map(r => {
      const tot = r && r._tot;
      const cells = (Array.isArray(r) ? r : r.cells || []).map(texto);
      cells._tot = !!tot;
      return cells;
    });
  }

  function armar(d) {
    const Doc = jsPDFCtor();
    if (!Doc) throw new Error("No se pudo cargar el PDF");
    const doc = new Doc({ orientation: "landscape", unit: "pt", format: "letter" });
    let y = encabezado(doc, d);
    y = tiles(doc, y, d.tiles || []);
    (d.secciones || []).forEach(sec => {
      y = seccion(doc, y, sec.titulo);
      if (sec.nota) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(90);
        const lines = doc.splitTextToSize(texto(sec.nota), doc.internal.pageSize.getWidth() - 56);
        doc.text(lines, 28, y + 8);
        y += 10 + lines.length * 10;
      }
      if (sec.head && sec.body) y = tabla(doc, y, [sec.head.map(texto)], filasTxt(sec.body));
    });
    if (d.cierre) {
      const w = doc.internal.pageSize.getWidth();
      if (y > doc.internal.pageSize.getHeight() - 70) { doc.addPage(); y = 36; }
      doc.setFillColor(VINO[0], VINO[1], VINO[2]);
      doc.roundedRect(28, y, w - 56, 32, 4, 4, "F");
      doc.setTextColor(255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(texto(d.cierre.l), 40, y + 20);
      doc.text(texto(d.cierre.v), w - 40, y + 20, { align: "right" });
      y += 42;
    }
    if (d.pie) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(120);
      const lines = doc.splitTextToSize(texto(d.pie), doc.internal.pageSize.getWidth() - 56);
      doc.text(lines, 28, Math.min(y, doc.internal.pageSize.getHeight() - 36));
    }
    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) { doc.setPage(i); pie(doc, i, total); }
    return doc;
  }

  function blobDe(d) {
    const doc = armar(d);
    if (typeof doc.output === "function") {
      const out = doc.output("blob");
      if (out) return out;
      const buf = doc.output("arraybuffer");
      return new Blob([buf], { type: "application/pdf" });
    }
    throw new Error("No se pudo crear el PDF");
  }

  async function descargar(datos, btn) {
    if (btn) { btn.disabled = true; btn.dataset.prev = btn.textContent; btn.textContent = "Preparando PDF…"; }
    try {
      await cargar();
      const blob = blobDe(datos);
      const modo = await entregar(blob, datos.archivo);
      return { blob, modo, archivo: datos.archivo };
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = btn.dataset.prev || "📄 Descargar PDF"; }
    }
  }

  function cssPrint() {
    return "@page{size:letter landscape;margin:8mm}" +
      "*{box-sizing:border-box}" +
      "html,body{width:100%;max-width:100%;overflow-x:visible}" +
      "table{width:100%!important;max-width:100%;table-layout:fixed;border-collapse:collapse}" +
      "th,td{overflow-wrap:anywhere;word-break:break-word}" +
      "tr,h2,.big,.t,.tm,thead{break-inside:avoid;page-break-inside:avoid}" +
      "@media print{" +
      ".btn,.hint,.noprint{display:none!important}" +
      "html,body{width:100%;margin:0;padding:0;background:#fff}" +
      "table{width:100%!important;font-size:8px}" +
      "th,td{padding:3px 3px}" +
      "td.n,th.n{white-space:nowrap}" +
      "}";
  }

  const api = { cargar, descargar, blobDe, armar, entregar, nombreArchivo, slugPeriodo, appBase, cssPrint, texto };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PdfPagos = api;

  if (typeof document !== "undefined") {
    document.addEventListener("click", ev => {
      const b = ev.target && ev.target.closest && ev.target.closest("[data-pdfpago]");
      if (!b || !root.PDF_PAGO) return;
      ev.preventDefault();
      api.descargar(root.PDF_PAGO, b).catch(err => {
        console.log(err);
        alert("No se pudo crear el PDF. Intenta de nuevo.");
      });
    });
  }
})(typeof window !== "undefined" ? window : global);
