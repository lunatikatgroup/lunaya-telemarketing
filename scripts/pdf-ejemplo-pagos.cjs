/* PDF de ejemplo del reporte de comisión, con datos de prueba. No usa Firebase. */
const fs = require("fs");
const path = require("path");
const P = require("../pdf-pagos.js");

const datos = {
  archivo: "Comision-telemarketing-dic16-dic31.pdf",
  titulo: "Comisión de telemarketing",
  subtitulo: "Distribución de Katerine Luna · Lunatikat Group",
  periodo: "Esta quincena · 16 dic al 31 dic",
  generado: "martes, 29 de diciembre de 2026",
  tiles: [
    { v: "$1,240", l: "Total a pagar" },
    { v: "$860", l: "Comisiones" },
    { v: "$380", l: "Sueldos" },
    { v: "9", l: "Ventas aprobadas" },
    { v: "$28,400", l: "Volumen aprobado" }
  ],
  secciones: [
    {
      titulo: "Pago de cada telemarketer",
      head: ["Telemarketer", "Días", "Ventas aprobadas", "Volumen aprobado", "Pendientes", "Canceladas", "Comisión propia", "1% líder", "Total comisión", "Sueldo garantizado", "Total a pagar"],
      body: [
        ["Ana Pérez · líder · 12/14 días · 22/20 citas", "12/14", 4, "$12,000", 1, 0, "$240 (2%)", "$44", "$284", "$180", "$464"],
        ["Luis Gómez · 11/14 días · 18/20 citas", "11/14", 3, "$9,400", 0, 1, "$188 (2%)", "—", "$188", "$120", "$308"],
        ["Marta Ruiz · 10/14 días · 16/20 citas", "10/14", 2, "$7,000", 2, 0, "$140 (2%)", "—", "$140", "$80", "$220"],
        Object.assign(["Totales", "", 9, "$28,400", 3, 1, "$568", "$44", "$860", "$380", "$1,240"], { _tot: true })
      ]
    },
    {
      titulo: "Actividad y efectividades",
      head: ["Telemarketer", "Llamadas", "Contactos", "Citas", "Demos", "Ventas", "Aprobadas", "Canceladas", "Contacto a cita", "Cita a demo", "Demo a venta", "% aprobadas"],
      body: [
        ["Ana Pérez", 210, 96, 28, 18, 5, 4, 0, "29%", "64%", "28%", "80%"],
        ["Luis Gómez", 180, 80, 22, 14, 4, 3, 1, "28%", "64%", "29%", "75%"],
        ["Marta Ruiz", 160, 70, 18, 11, 4, 2, 0, "26%", "61%", "36%", "50%"],
        Object.assign(["Total", 550, 246, 68, 43, 13, 9, 1, "28%", "63%", "30%", "69%"], { _tot: true })
      ]
    }
  ],
  cierre: { l: "TOTAL A PAGAR · ESTA QUINCENA", v: "$1,240" },
  pie: "Datos de prueba. El sueldo y las comisiones se muestran para el periodo elegido; la fórmula de cálculo no cambia."
};

const outDir = process.argv[2] || "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });
const dest = path.join(outDir, datos.archivo);
const doc = P.armar(datos);
fs.writeFileSync(dest, Buffer.from(doc.output("arraybuffer")));
console.log(dest);
