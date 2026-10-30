// Importa los mensajes exportados desde Folio Views (raw/900mensaje.TXT)
// y genera data/mensajes.json con estructura normalizada.
//
// Estructura del archivo de entrada:
//   - Prólogo (descartado, antes del primer año).
//   - Años solos en línea: 1947, 1948...
//   - Código del mensaje: 47-0412 (a) Fe Es La Sustancia  (patrón ##-####, parte opcional)
//   - Fecha y lugar: 12 de Abril de 1947 en Oakland, California
//   - Cuerpo en párrafos separados por líneas en blanco.
//   - Línea duplicada del código+título con puntos (descargada).

const fs = require('fs');
const path = require('path');
const iconv = require('iconv-lite');

const INPUT = path.join(__dirname, '..', 'raw', '900mensaje.TXT');
const OUTPUT = path.join(__dirname, '..', 'data', 'mensajes.json');

const MESES = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, agusto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  april: 4, deciembre: 12,
};

const YEAR_RE = /^(19\d{2}|20\d{2})$/;
const HEADER_RE = /^(\d{2})-(\d{4})/;
// Permite "de marzo de 1948" y "de marzo 1948" (sin "de" antes del año)
const DATE_RE = /^(\d{1,2})\s+de\s+([a-záéíóúñü]+)\s+(?:de\s+)?(\d{4})\b(.*)$/i;
// Línea de crédito de traducción: "Traducido por/en ... <codigo> <titulo>"
const TRAD_RE = /^Traducido\b.*?(\d{2})-(\d{4})\s*(.*)$/i;

const pad = (n, w = 2) => String(n).padStart(w, '0');

// Parsea una cabecera "##-#### [ (parte) ] título"
function parseHeader(t) {
  const m = t.match(/^(\d{2})-(\d{4})\s*(.*)$/);
  if (!m) return null;
  let rest = (m[3] || '').trim();
  let parte = null;
  const pm = rest.match(/^\(([a-z])\)\s*(.*)$/i);
  if (pm) {
    parte = pm[1].toLowerCase();
    rest = (pm[2] || '').trim();
  }
  return { codigo: `${m[1]}-${m[2]}`, parte, titulo: rest };
}

// Parsea una línea de fecha/lugar: "12 de Abril de 1947 en Oakland, California"
function parseDate(t) {
  const m = t.match(DATE_RE);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const month = MESES[(m[2] || '').toLowerCase()];
  const year = parseInt(m[3], 10);
  if (!month) return null;

  let lugar = (m[4] || '')
    .trim()                        // quita espacios iniciales/finales
    .replace(/^en\s+/i, '')        // quita "en "
    .replace(/^[\s,;:.-]+/, '')     // quita coma/puntos iniciales
    .trim();

  // Quita un punto final suelto, pero preserva abreviaturas tipo "E.U.A."
  if (lugar.endsWith('.')) {
    const prev = lugar[lugar.length - 2];
    if (prev && !/[A-Z]/.test(prev)) lugar = lugar.slice(0, -1);
  }

  return {
    year,
    lugar,
    fecha: `${year}-${pad(month)}-${pad(day)}`,
  };
}

function main() {
  const buf = fs.readFileSync(INPUT);
  const text = iconv.decode(buf, 'win1252');
  const lines = text.split(/\r?\n/);

  const messages = [];
  let currentYear = null;
  let current = null;          // mensaje en construcción
  let pending = null;          // cabecera pendiente (código/título) hasta confirmar con fecha
  let paragraphLines = [];     // líneas acumuladas del párrafo actual
  const sinClasificar = [];
  let totalParrafos = 0;

  const finalizeParagraph = () => {
    if (paragraphLines.length === 0) return;
    const texto = paragraphLines.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (texto && current) {
      current.parrafos.push(texto);
      totalParrafos += 1;
    }
    paragraphLines = [];
  };

  const finalizeMessage = () => {
    finalizeParagraph();
    if (current) messages.push(current);
    current = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const t = lines[i].trim();

    if (!t) {
      // Las líneas en blanco internas de un párrafo no lo cierran
      continue;
    }

    // Año solo en la línea
    if (YEAR_RE.test(t)) {
      currentYear = parseInt(t, 10);
      continue;
    }

    // Línea "Traducido ... <código> <título>" → fuente fiable de código/título
    const trad = t.match(TRAD_RE);
    if (trad) {
      let titulo = (trad[3] || '').trim();
      let parte = null;
      const pm = titulo.match(/^\(([a-z])\)\s*(.*)$/i);
      if (pm) { parte = pm[1].toLowerCase(); titulo = (pm[2] || '').trim(); }
      pending = { codigo: `${trad[1]}-${trad[2]}`, parte, titulo };
      continue;
    }

    // Cabecera (real o de página): se guarda como pendiente
    if (HEADER_RE.test(t)) {
      const h = parseHeader(t);
      if (h) pending = { codigo: h.codigo, parte: h.parte, titulo: h.titulo };
      continue;
    }

    // Fecha y lugar → inicia un nuevo mensaje con la cabecera pendiente
    const d = parseDate(t);
    if (d) {
      finalizeMessage();
      current = {
        codigo: pending ? pending.codigo : null,
        parte: pending ? pending.parte : null,
        titulo: pending ? pending.titulo : null,
        anio: d.year,
        fecha: d.fecha,
        lugar: d.lugar,
        fuente: 'Messagehub',
        parrafos: [],
      };
      pending = null;
      continue;
    }

    // Inicio de párrafo numerado ("243   " o "1…  ")
    if (/^\d+[\s…]/.test(t)) {
      finalizeParagraph();
      paragraphLines = [t.replace(/^\d+[\s…]+/, '').trim()];
      continue;
    }

    // Línea de continuación del párrafo actual
    if (current) {
      paragraphLines.push(t);
      continue;
    }

    // Fuera de cualquier mensaje → sin clasificar
    sinClasificar.push({ linea: i + 1, texto: t.slice(0, 80) });
  }

  finalizeMessage();

  // Rellena el año desde el código si la fecha no lo proveyó
  for (const m of messages) {
    if (m.anio == null) {
      const two = m.codigo ? parseInt(m.codigo.slice(0, 2), 10) : NaN;
      m.anio = Number.isFinite(two) ? (two < 30 ? 2000 : 1900) + two : currentYear;
    }
  }

  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, JSON.stringify(messages, null, 2), 'utf8');

  const sinCodigo = messages.filter(m => !m.codigo).length;

  console.log('Mensajes procesados:', messages.length);
  console.log('  - con código:', messages.length - sinCodigo);
  console.log('  - sin código:', sinCodigo);
  console.log('Párrafos totales:', totalParrafos);
  console.log('Líneas sin clasificar:', sinClasificar.length);
  if (sinClasificar.length > 0) {
    console.log('\nPrimeras líneas sin clasificar:');
    for (const s of sinClasificar.slice(0, 12)) {
      console.log(`  línea ${s.linea}: ${s.texto}`);
    }
  }
  console.log('\nArchivo generado:', OUTPUT);
}

main();
