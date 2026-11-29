/* Listas del portal de Hy Cite (cumpleaños y filtros CARP).
   Recibe la hoja ya leída (filas y columnas). No guarda datos de clientes. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PortalListas = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const MESES = {
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
    enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12
  };
  const NOMBRE_MES = ["", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  function norm(v) {
    return String(v == null ? "" : v).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
  }
  function text(v) {
    if (v == null || v === "") return "";
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    return String(v).replace(/\s+/g, " ").trim();
  }
  function serialToISO(n) {
    if (typeof n !== "number" || !Number.isFinite(n) || n < 20000 || n > 80000) return "";
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }
  function parseFecha(v) {
    if (typeof v === "number") return serialToISO(v);
    const s = text(v);
    let m = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (m) return m[3] + "-" + String(+m[1]).padStart(2, "0") + "-" + String(+m[2]).padStart(2, "0");
    m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[0] : "";
  }
  function parseCumple(v) {
    const s = text(v);
    const m = s.match(/^([a-zA-Záéíóúñ]+)\s+(\d{1,2})$/);
    if (!m) return "";
    const mo = MESES[norm(m[1])];
    const d = +m[2];
    if (!mo || d < 1 || d > 31) return "";
    return String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }
  function cumpleTxt(mmdd) {
    const p = String(mmdd || "").split("-");
    if (p.length !== 2) return "";
    return (+p[1]) + " de " + (NOMBRE_MES[+p[0]] || p[0]);
  }
  function telDigits(v) {
    const d = text(v).replace(/\D/g, "");
    if (d.length === 11 && d[0] === "1") return d.slice(1);
    return d.length >= 10 ? d.slice(-10) : "";
  }
  function col(row, names) {
    for (let i = 0; i < row.length; i++) {
      const t = norm(row[i]);
      if (!t) continue;
      if (names.some(function (n) { return t === n || t.indexOf(n) >= 0; })) return i;
    }
    return -1;
  }
  function findRow(aoa, pred) {
    for (let r = 0; r < aoa.length; r++) if (pred(aoa[r] || [], r)) return r;
    return -1;
  }
  function docId(lista, mes, cuenta) {
    return lista + "_" + mes + "_" + String(cuenta || "").replace(/\D/g, "");
  }

  function parseCumples(aoa) {
    const warnings = [];
    const h = findRow(aoa, function (row) { return col(row, ["customer name", "nombre"]) >= 0 && col(row, ["birth", "cumple"]) >= 0; });
    if (h < 0) return { mes: "", rows: [], warnings: ["No reconocí el reporte de cumpleaños. Usa el Excel de Customer Birthdays."] };
    const head = aoa[h];
    const iN = col(head, ["customer name", "nombre"]);
    const iC = col(head, ["customer no", "customer #", "cuenta"]);
    const iH = col(head, ["home phone", "telefono", "tel"]);
    const iW = col(head, ["work phone", "telefono trabajo"]);
    const iCell = col(head, ["cell phone", "celular", "mobile", "cell"]);
    const iAny = col(head, ["phone"]);
    const iB = col(head, ["balance", "saldo"]);
    const iD = col(head, ["birth", "cumple"]);
    const iDir = col(head, ["address", "direccion", "address1", "street"]);
    const iCity = col(head, ["city", "ciudad"]);
    const iSt = col(head, ["state", "estado"]);
    const iZip = col(head, ["zip", "zip code", "postal"]);
    let serial = 0;
    aoa.slice(0, h).forEach(function (row) {
      (row || []).forEach(function (c) { if (typeof c === "number" && c > 40000 && c < 60000) serial = c; });
    });
    const anio = serialToISO(serial).slice(0, 4) || String(new Date().getFullYear());
    const rows = [];
    for (let r = h + 1; r < aoa.length; r++) {
      const row = aoa[r] || [];
      const nombre = text(row[iN]);
      const cuenta = text(row[iC]).replace(/\D/g, "");
      if (!nombre && !cuenta) continue;
      if (!cuenta) { warnings.push("Fila sin número de cliente: " + nombre); continue; }
      const cumple = parseCumple(row[iD]);
      const casa = telDigits(iH >= 0 ? row[iH] : "");
      const trabajo = telDigits(iW >= 0 && iW !== iH ? row[iW] : "");
      const cel = telDigits(iCell >= 0 && iCell !== iH && iCell !== iW ? row[iCell] : "");
      const otro = telDigits(iAny >= 0 && iAny !== iH && iAny !== iW && iAny !== iCell ? row[iAny] : "");
      const tels = [casa, trabajo, cel, otro].filter(function (t, i, arr) { return t && arr.indexOf(t) === i; });
      rows.push({
        cuenta: cuenta, nombre: nombre.slice(0, 120),
        tel: tels[0] || "",
        tel2: tels[1] || "",
        saldo: typeof row[iB] === "number" ? Math.round(row[iB] * 100) / 100 : 0,
        cumple: cumple, promo: "", detalle: "", estado: "", accion: "",
        direccion: armarDireccion(iDir >= 0 ? row[iDir] : "", iCity >= 0 ? row[iCity] : "", iSt >= 0 ? row[iSt] : "", iZip >= 0 ? row[iZip] : "")
      });
    }
    const mm = (rows.find(function (x) { return x.cumple; }) || {}).cumple || "";
    const mes = mm ? anio + "-" + mm.slice(0, 2) : (serialToISO(serial).slice(0, 7) || "");
    if (!rows.length) warnings.push("El archivo no trae clientes.");
    return { mes: mes, rows: rows, warnings: warnings };
  }

  function parseFiltros(aoa) {
    const warnings = [];
    const h = findRow(aoa, function (row) {
      return col(row, ["customer#", "customer #", "customer no"]) >= 0 && col(row, ["description", "descripcion"]) >= 0;
    });
    if (h < 0) return { mes: "", rows: [], warnings: ["No reconocí el reporte de filtros. Usa el Excel de CARP Activity."] };
    const head = aoa[h];
    const iC = col(head, ["customer#", "customer #", "customer no"]);
    const iN = col(head, ["name", "nombre"]);
    const iP = col(head, ["phone", "telefono"]);
    const iD = col(head, ["description", "descripcion"]);
    const iA = col(head, ["action date", "fecha"]);
    const iM = col(head, ["promo month"]);
    const iS = col(head, ["customer status", "status"]);
    const iDir = col(head, ["address", "direccion"]);
    const iCity = col(head, ["city", "ciudad"]);
    const iSt = col(head, ["state"]);
    const iZip = col(head, ["zip", "zip code"]);
    let serial = 0;
    let promo = "";
    aoa.slice(0, h).forEach(function (row) {
      (row || []).forEach(function (c, i) {
        if (typeof c === "number" && c > 40000 && c < 60000 && serial === 0) serial = c;
        const t = text(c);
        if (t && t.length > 8 && !/customer marketing|from:|to/i.test(t) && i <= 3) promo = t.slice(0, 120);
      });
    });
    const byCuenta = new Map();
    let cur = null;
    for (let r = h + 1; r < aoa.length; r++) {
      const row = aoa[r] || [];
      const cuenta = text(row[iC]).replace(/\D/g, "");
      const nombre = text(row[iN]);
      const desc = text(row[iD]);
      const titulo = text(row[iC] || row[0] || row[1]);
      if (!cuenta && !nombre && !desc && titulo.length > 8 && !/^\d/.test(titulo)) { promo = titulo.slice(0, 120); cur = null; continue; }
      if (cuenta && cuenta.length >= 5) {
        cur = byCuenta.get(cuenta) || {
          cuenta: cuenta, nombre: nombre.slice(0, 120), tel: telDigits(row[iP]), tel2: "",
          saldo: 0, cumple: "", promo: promo, detalle: "", estado: text(row[iS]).slice(0, 40), accion: "",
          direccion: armarDireccion(iDir >= 0 ? row[iDir] : "", iCity >= 0 ? row[iCity] : "", iSt >= 0 ? row[iSt] : "", iZip >= 0 ? row[iZip] : "")
        };
        byCuenta.set(cuenta, cur);
      }
      if (!cur) continue;
      if (nombre && !cur.nombre) cur.nombre = nombre.slice(0, 120);
      const tel = telDigits(row[iP]);
      if (tel && !cur.tel) cur.tel = tel;
      if (desc) {
        const bits = cur.detalle ? cur.detalle.split(", ") : [];
        if (bits.indexOf(desc) < 0 && bits.length < 8) cur.detalle = bits.concat(desc).join(", ").slice(0, 200);
      }
      const fecha = parseFecha(row[iA]);
      if (fecha && fecha > cur.accion) cur.accion = fecha;
      const st = text(row[iS]);
      if (st) cur.estado = st.slice(0, 40);
      if (typeof row[iM] === "number" && !cur.promoMes) cur.promoMes = String(row[iM]);
    }
    const rows = [...byCuenta.values()];
    const mes = serialToISO(serial).slice(0, 7) || (rows.find(function (x) { return x.accion; }) || {}).accion.slice(0, 7) || "";
    if (!rows.length) warnings.push("El archivo no trae clientes.");
    return { mes: mes, rows: rows, warnings: warnings };
  }

  function detect(aoa) {
    const flat = (aoa || []).slice(0, 20).map(function (row) { return (row || []).map(norm).join(" "); }).join(" ");
    if (flat.indexOf("birth") >= 0 || flat.indexOf("cumple") >= 0) return "cumple";
    if (flat.indexOf("customer marketing") >= 0 || flat.indexOf("description") >= 0 || flat.indexOf("carp") >= 0) return "filtros";
    return "";
  }
  function addMonthsISO(iso, n) {
    const p = String(iso || "").split("-").map(Number);
    if (p.length < 3 || !p[0]) return "";
    const y = p[0], m = p[1] - 1 + n, d = p[2];
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const out = new Date(Date.UTC(y, m, Math.min(d, last)));
    return out.toISOString().slice(0, 10);
  }
  function pick(obj, names) {
    const keys = Object.keys(obj || {});
    for (let i = 0; i < names.length; i++) {
      const want = norm(names[i]).replace(/[^a-z0-9]/g, "");
      const hit = keys.find(function (k) { return norm(k).replace(/[^a-z0-9]/g, "") === want; });
      if (hit != null && obj[hit] !== "" && obj[hit] != null) return obj[hit];
    }
    return "";
  }
  function parseMantRows(rows) {
    const warnings = [];
    const by = new Map();
    (rows || []).forEach(function (src, i) {
      const cuenta = text(pick(src, ["cuenta", "customer no", "customer#", "numero", "customer number"])).replace(/\D/g, "");
      const nombre = text(pick(src, ["nombre", "name", "customer name"])).slice(0, 120);
      const fecha = parseFecha(pick(src, ["fecha", "fecha compra", "order date", "purchase date", "fecha orden"]));
      if (!cuenta || !fecha) { warnings.push("Fila " + (i + 1) + ": falta el número de cliente o la fecha de compra."); return; }
      const vence = addMonthsISO(fecha, 6);
      const prev = by.get(cuenta) || {
        cuenta: cuenta, nombre: nombre, tel: "", tel2: "", direccion: "", producto: "",
        saldo: 0, cumple: "", promo: "", detalle: "", estado: "", accion: fecha, vence: vence
      };
      if (nombre) prev.nombre = nombre;
      const tel = telDigits(pick(src, ["tel", "telefono", "home phone", "phone"]));
      const tel2 = telDigits(pick(src, ["tel2", "trabajo", "work phone", "telefono trabajo"]));
      if (tel) prev.tel = tel;
      if (tel2 && tel2 !== prev.tel) prev.tel2 = tel2;
      const dir = armarDireccion(
        pick(src, ["direccion", "address", "domicilio"]),
        pick(src, ["ciudad", "city"]),
        pick(src, ["estado", "state"]),
        pick(src, ["zip", "zip code", "cp"])
      );
      if (dir) prev.direccion = dir;
      const prod = text(pick(src, ["producto", "productos", "product", "producto comprado"])).slice(0, 200);
      if (prod && prev.producto.indexOf(prod) < 0) prev.producto = (prev.producto ? prev.producto + ", " : "") + prod;
      if (vence && (!prev.vence || vence < prev.vence)) { prev.vence = vence; prev.accion = fecha; }
      by.set(cuenta, prev);
    });
    const rowsOut = [...by.values()].map(function (r) { r.producto = r.producto.slice(0, 200); return r; });
    return { rows: rowsOut, warnings: warnings };
  }
  function tabla() {
    return (typeof module === "object" && module.exports) ? require("./tabla.js") : (typeof globalThis !== "undefined" ? globalThis.Tabla : null);
  }
  function parseTabla(text) {
    const T = tabla();
    return T ? T.parseTabla(text) : [];
  }
  function parseAoa(text) {
    const T = tabla();
    return T ? T.parseAoa(text) : [];
  }

  /* El mes que se abre primero. Si el mes actual tiene filas, ese.
     Si no, el más cercano hacia atrás. Nunca el mes más lejano del futuro:
     los mantenimientos se guardan en el mes en que cumplen 6 meses. */
  function mesParaVer(meses, hoy, elegido) {
    const list = [...new Set((meses || []).filter(Boolean))].sort();
    const actual = String(hoy || "").slice(0, 7);
    if (elegido && (list.indexOf(elegido) >= 0 || elegido === actual)) return elegido;
    if (!list.length || list.indexOf(actual) >= 0) return actual;
    const antes = list.filter(function (m) { return m <= actual; });
    return antes.length ? antes[antes.length - 1] : list[0];
  }
  function normNombre(s) {
    return String(s == null ? "" : s).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  }
  var NOMBRE_ESTADO = {
    AL:"Alabama", AK:"Alaska", AZ:"Arizona", AR:"Arkansas", CA:"California", CO:"Colorado",
    CT:"Connecticut", DE:"Delaware", FL:"Florida", GA:"Georgia", HI:"Hawái", ID:"Idaho",
    IL:"Illinois", IN:"Indiana", IA:"Iowa", KS:"Kansas", KY:"Kentucky", LA:"Luisiana",
    ME:"Maine", MD:"Maryland", MA:"Massachusetts", MI:"Míchigan", MN:"Minnesota",
    MS:"Misisipi", MO:"Misuri", MT:"Montana", NE:"Nebraska", NV:"Nevada", NH:"Nuevo Hampshire",
    NJ:"Nueva Jersey", NM:"Nuevo México", NY:"Nueva York", NC:"Carolina del Norte",
    ND:"Dakota del Norte", OH:"Ohio", OK:"Oklahoma", OR:"Oregón", PA:"Pensilvania",
    RI:"Rhode Island", SC:"Carolina del Sur", SD:"Dakota del Sur", TN:"Tennessee",
    TX:"Texas", UT:"Utah", VT:"Vermont", VA:"Virginia", WA:"Washington", WV:"Virginia Occidental",
    WI:"Wisconsin", WY:"Wyoming", DC:"Washington D. C."
  };
  var NOMBRE_A_CODIGO = {
    alabama:"AL", alaska:"AK", arizona:"AZ", arkansas:"AR", california:"CA", calif:"CA",
    colorado:"CO", connecticut:"CT", delaware:"DE", florida:"FL", georgia:"GA", hawaii:"HI", hawai:"HI",
    idaho:"ID", illinois:"IL", indiana:"IN", iowa:"IA", kansas:"KS", kentucky:"KY",
    louisiana:"LA", luisiana:"LA", maine:"ME", maryland:"MD", massachusetts:"MA",
    michigan:"MI", minnesota:"MN", mississippi:"MS", misisipi:"MS", missouri:"MO", misuri:"MO",
    montana:"MT", nebraska:"NE", nevada:"NV", "new hampshire":"NH", "nuevo hampshire":"NH",
    "new jersey":"NJ", "nueva jersey":"NJ", "new mexico":"NM", "nuevo mexico":"NM",
    "new york":"NY", "nueva york":"NY", "n y":"NY", "north carolina":"NC", "carolina del norte":"NC",
    "north dakota":"ND", "dakota del norte":"ND", ohio:"OH", oklahoma:"OK", oregon:"OR",
    pennsylvania:"PA", pensilvania:"PA", "rhode island":"RI", "south carolina":"SC", "carolina del sur":"SC",
    "south dakota":"SD", "dakota del sur":"SD", tennessee:"TN", texas:"TX", utah:"UT", vermont:"VT",
    virginia:"VA", washington:"WA", "west virginia":"WV", "virginia occidental":"WV",
    wisconsin:"WI", wyoming:"WY", "district of columbia":"DC", "washington dc":"DC", "washington d c":"DC"
  };
  var AREA_ESTADO = {};
  function cargarAreas(codigo, lista) {
    lista.split(" ").forEach(function (n) { if (n) AREA_ESTADO[n] = codigo; });
  }
  cargarAreas("CA", "209 213 279 310 323 341 408 415 424 442 510 530 559 562 619 626 628 650 657 661 669 707 714 747 760 805 818 831 858 909 916 925 949 951");
  cargarAreas("NY", "212 315 332 347 363 516 518 585 607 631 646 680 716 718 838 845 914 917 929 934");
  cargarAreas("FL", "239 305 321 324 352 386 407 448 561 645 656 689 727 754 772 786 813 850 863 904 941 954");
  cargarAreas("TX", "210 214 254 281 325 346 361 409 430 432 469 512 682 713 726 737 806 817 830 832 903 915 936 940 945 956 972 979");
  cargarAreas("NJ", "201 551 609 640 732 848 856 862 908 973");
  cargarAreas("AZ", "480 520 602 623 928");
  cargarAreas("NV", "702 725 775");
  cargarAreas("IL", "217 224 309 312 331 447 464 618 630 708 773 779 815 847 872");
  cargarAreas("PA", "215 223 267 272 412 445 484 570 610 717 724 814 878");
  cargarAreas("GA", "229 404 470 478 678 706 762 770 912 943");
  cargarAreas("NC", "252 336 472 704 743 828 910 919 980 984");
  cargarAreas("OH", "216 220 234 326 330 380 419 436 440 513 567 614 740 937");
  cargarAreas("WA", "206 253 360 425 509 564");
  cargarAreas("CO", "303 719 720 970 983");
  cargarAreas("MA", "339 351 413 508 617 774 781 857 978");
  cargarAreas("VA", "276 434 540 571 703 757 804 826 948");
  cargarAreas("OR", "458 503 541 971");
  cargarAreas("TN", "423 615 629 731 865 901 931");
  cargarAreas("MI", "231 248 269 313 517 586 616 679 734 810 906 947 989");
  cargarAreas("MD", "227 240 301 410 443 667");
  function codigoEstado(v) {
    const s = String(v == null ? "" : v).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\./g, "").replace(/\s+/g, " ");
    if (NOMBRE_A_CODIGO[s]) return NOMBRE_A_CODIGO[s];
    const ab = s.replace(/[^a-z]/g, "").toUpperCase();
    return ab.length === 2 && NOMBRE_ESTADO[ab] ? ab : "";
  }
  function nombreEstado(codigo) {
    return NOMBRE_ESTADO[codigo] || "";
  }
  function estadoPorTelefono(tel) {
    const d = diezTel(tel);
    if (d.length !== 10) return "";
    return AREA_ESTADO[d.slice(0, 3)] || "";
  }
  function estadoEnTexto(s) {
    const raw = " " + String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\./g, " ").replace(/\s+/g, " ") + " ";
    const keys = Object.keys(NOMBRE_A_CODIGO).filter(function (k) { return k.length > 2; }).sort(function (a, b) { return b.length - a.length; });
    for (let i = 0; i < keys.length; i++) {
      if (raw.indexOf(" " + keys[i] + " ") >= 0) return NOMBRE_A_CODIGO[keys[i]];
    }
    return "";
  }
  /* Ciudad y estado salen de la dirección ya guardada. No hace falta un campo nuevo. */
  function lugarDe(direccion) {
    const s = text(direccion);
    if (!s) return { ciudad: "", estado: "", codigo: "" };
    let m = s.match(/([A-Za-z][A-Za-z .'-]{1,40}?),\s*([A-Za-z][A-Za-z .]{1,20}?)\s+(\d{5}(?:-\d{4})?)\s*$/);
    if (m) {
      const codigo = codigoEstado(m[2]);
      return { ciudad: m[1].trim(), estado: codigo || text(m[2]), codigo: codigo };
    }
    m = s.match(/([A-Za-z][A-Za-z .'-]{1,40}?)\s+(CA|NY|California|New York)\b/i);
    if (m) {
      const codigo = codigoEstado(m[2]);
      return { ciudad: m[1].replace(/,$/, "").trim(), estado: codigo, codigo: codigo };
    }
    if (/\bcalifornia\b/i.test(s) || /\bCA\b/.test(s)) return { ciudad: "", estado: "CA", codigo: "CA" };
    if (/\bnew york\b/i.test(s) || /\bNY\b/.test(s)) return { ciudad: "", estado: "NY", codigo: "NY" };
    const extra = estadoEnTexto(s);
    if (extra) return { ciudad: "", estado: extra, codigo: extra };
    return { ciudad: "", estado: "", codigo: "" };
  }
  /* Dirección primero. Si no trae estado, el área del teléfono. */
  function estadoCliente(opts) {
    opts = opts || {};
    let codigo = codigoEstado(opts.codigo || opts.estado || "");
    if (!codigo && opts.direccion) codigo = lugarDe(opts.direccion).codigo;
    if (!codigo) codigo = estadoPorTelefono(opts.tel || opts.telefono || "");
    if (!codigo && opts.tel2) codigo = estadoPorTelefono(opts.tel2);
    return { codigo: codigo, nombre: nombreEstado(codigo) };
  }
  function armarDireccion(calle, ciudad, estado, zip) {
    const c = text(calle), ci = text(ciudad), es = text(estado), z = text(zip);
    const cola = [ci, [es, z].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    if (!c) return cola.slice(0, 300);
    if (cola && c.toLowerCase().indexOf(cola.toLowerCase()) < 0) return (c + ", " + cola).slice(0, 300);
    return c.slice(0, 300);
  }
  function indiceCredito(lista) {
    const porCuenta = {};
    const porNombre = {};
    (lista || []).forEach(function (c) {
      const cuenta = String(c.cuenta || c.id || "").replace(/\D/g, "");
      if (cuenta && !porCuenta[cuenta]) porCuenta[cuenta] = c;
      const n = normNombre(c.nombre);
      if (!n) return;
      if (Object.prototype.hasOwnProperty.call(porNombre, n)) porNombre[n] = null;
      else porNombre[n] = c;
    });
    return { porCuenta: porCuenta, porNombre: porNombre };
  }
  /* Cruce: primero el número de cuenta. El nombre solo si hay una sola ficha con ese nombre. */
  function cruzar(fila, indice) {
    const cuenta = String((fila && fila.cuenta) || "").replace(/\D/g, "");
    let cred = null;
    let como = "";
    if (indice && cuenta && indice.porCuenta[cuenta]) { cred = indice.porCuenta[cuenta]; como = "cuenta"; }
    else if (indice) {
      const n = normNombre(fila && fila.nombre);
      const hit = n && indice.porNombre[n];
      if (hit) { cred = hit; como = "nombre"; }
    }
    const diez = function (v) {
      const d = String(v == null ? "" : v).replace(/\D/g, "");
      if (d.length === 11 && d[0] === "1") return d.slice(1);
      return d.length >= 10 ? d.slice(-10) : "";
    };
    const candidatos = [fila && fila.tel, fila && fila.tel2, fila && fila.celular, cred && cred.tel, cred && cred.tel2].map(diez).filter(function (t, i, arr) { return t && arr.indexOf(t) === i; });
    const tel = candidatos[0] || "";
    const tel2 = candidatos[1] || "";
    const direccion = text(fila && fila.direccion) || text(cred && cred.direccion);
    const lugar = lugarDe(direccion);
    const num = function (v) { if (v == null || v === "") return null; const n = +v; return Number.isFinite(n) ? n : null; };
    const debeCred = cred ? num(cred.debe) : null;
    const saldoCred = cred ? num(cred.saldo) : null;
    const saldoFila = fila ? num(fila.saldo) : null;
    return {
      cuenta: cuenta,
      tel: tel,
      tel2: tel2,
      direccion: direccion,
      ciudad: lugar.ciudad,
      estado: lugar.codigo || lugar.estado,
      codigo: lugar.codigo,
      debe: debeCred != null ? debeCred : (saldoCred != null ? saldoCred : saldoFila),
      cuota: cred ? num(cred.cuota) : null,
      disponible: cred ? num(cred.creditoDisponible) : null,
      como: como
    };
  }
  function parse(kind, aoa) {
    const k = kind || detect(aoa);
    if (k === "filtros") return parseFiltros(aoa || []);
    if (k === "mant") return { mes: "", rows: [], warnings: ["El mantenimiento se importa con CSV o JSON, no con el Excel de cumpleaños."] };
    return parseCumples(aoa || []);
  }

  var MOTIVOS_QUITAR = { recomprado: 1, atrasado: 1, otro: 1 };
  function estaQuitado(x) { return !!(x && x.quitado === true); }
  /* Una carga nueva actualiza teléfono y dirección, pero no devuelve a la lista a quien ya se quitó. */
  function fusionarImport(prev, base) {
    const out = Object.assign({}, base);
    if (!estaQuitado(prev)) return out;
    out.quitado = true;
    out.quitadoMotivo = MOTIVOS_QUITAR[prev.quitadoMotivo] ? prev.quitadoMotivo : "otro";
    out.quitadoPor = text(prev.quitadoPor);
    out.quitadoAt = Number.isFinite(+prev.quitadoAt) ? +prev.quitadoAt : 0;
    return out;
  }
  function mapaUrl(direccion) {
    const s = text(direccion);
    if (!s) return "";
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(s);
  }
  function diezTel(v) {
    const d = String(v == null ? "" : v).replace(/\D/g, "");
    if (d.length === 11 && d[0] === "1") return d.slice(1);
    return d.length >= 10 ? d.slice(-10) : "";
  }
  function cuentaClave(v) {
    const d = String(v == null ? "" : v).replace(/\D/g, "");
    return d.length >= 4 && d.length <= 12 ? d : "";
  }
  function cuentaEnNotas(notes) {
    const m = String(notes || "").match(/cuenta\s*[:#]?\s*(\d{4,12})/i);
    return m ? m[1] : "";
  }
  /* Cuenta, si hay. Si no, teléfono. Si tampoco hay cuenta, el nombre completo. */
  function citaPrevia(citas, cliente) {
    const cuenta = cuentaClave(cliente && cliente.cuenta);
    const tels = [diezTel(cliente && cliente.tel), diezTel(cliente && cliente.tel2)].filter(function (t, i, arr) { return t && arr.indexOf(t) === i; });
    const nombre = normNombre(cliente && cliente.nombre);
    const rows = (citas || []).map(function (c) {
      return {
        id: c && c.id || "",
        cuenta: cuentaClave(c && c.cuenta) || cuentaEnNotas(c && c.notes),
        tel: diezTel(c && (c.tel || c.phone)),
        nombre: normNombre(c && (c.nombre || c.client)),
        when: c && Number.isFinite(+c.when) ? +c.when : 0,
        teleId: c && (c.teleId || "") || "",
        status: c && (c.status || "") || "",
        sale: !!(c && c.sale),
        saleStatus: c && (c.saleStatus || "") || "",
        nota: String(c && c.nota || "").replace(/\s+/g, " ").trim().slice(0, 300)
      };
    });
    let hits = cuenta ? rows.filter(function (c) { return c.cuenta === cuenta; }) : [];
    if (!hits.length) hits = rows.filter(function (c) { return c.tel && tels.indexOf(c.tel) >= 0; });
    if (!hits.length && !cuenta && nombre.length >= 6) hits = rows.filter(function (c) { return c.nombre === nombre; });
    if (!hits.length) return null;
    hits.sort(function (a, b) { return b.when - a.when; });
    return hits[0];
  }
  function textoResultado(c) {
    if (!c) return "";
    let base = "";
    if (c.sale && c.saleStatus === "cancelada") base = "Venta cancelada";
    else if (c.sale && c.saleStatus === "aprobada") base = "Vendida";
    else if (c.sale) base = "Vendida";
    else if (c.status === "no_se_hizo") base = "No se hizo";
    else if (c.status === "cancelada") base = "Cancelada";
    else if (c.status === "hecha") base = "Demostración hecha, sin venta";
    else if (c.status === "agendada") base = "Agendada";
    const nota = String(c.nota || "").replace(/\s+/g, " ").trim();
    if (nota && base && nota.toLowerCase() !== base.toLowerCase()) return base + ". " + nota;
    return nota || base;
  }
  function tonoEstado(codigo) {
    if (codigo === "CA") return "ca";
    if (codigo === "NY") return "ny";
    if (codigo) return "otro";
    return "";
  }
  return { parse: parse, detect: detect, parseMantRows: parseMantRows, parseTabla: parseTabla, parseAoa: parseAoa, addMonthsISO: addMonthsISO, docId: docId, serialToISO: serialToISO, parseCumple: parseCumple, cumpleTxt: cumpleTxt, telDigits: telDigits, mesParaVer: mesParaVer, normNombre: normNombre, lugarDe: lugarDe, armarDireccion: armarDireccion, indiceCredito: indiceCredito, cruzar: cruzar, mapaUrl: mapaUrl, tonoEstado: tonoEstado, estaQuitado: estaQuitado, fusionarImport: fusionarImport, citaPrevia: citaPrevia, textoResultado: textoResultado, nombreEstado: nombreEstado, estadoCliente: estadoCliente };
});
