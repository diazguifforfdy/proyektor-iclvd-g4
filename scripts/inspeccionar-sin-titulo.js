// Diagnostica y corrige mensajes con título o código vacío/nulo en data/mensajes.db.
//   - Título: se intenta recuperar del catálogo DOVE (cruzando por fecha) o se usa
//     el primer párrafo como encabezado de respaldo.
//   - Código: se asigna el código DOVE exacto (incluyendo sufijo A/B/C/E…) para los
//     servicios del mismo día, evitando duplicar códigos ya existentes.

const path = require('path');
const https = require('https');
const Database = require('better-sqlite3');

const DB_PATH = path.join(__dirname, '..', 'data', 'mensajes.db');
const LIST_URL = 'https://tabernaculozoe.org/dove/controller/list_by_date.php';

function httpPost(url) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': 0, 'User-Agent': 'proyector-iclvd/1.0' },
    }, (res) => {
      let chunks = '';
      res.on('data', (c) => { chunks += c; });
      res.on('end', () => resolve(chunks));
    });
    req.on('error', reject);
    req.end();
  });
}

// "1958-06-13" -> "58-0613"
function fechaACodigo(fecha) {
  const m = String(fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return m[1].slice(2) + '-' + m[2] + m[3];
}

async function main() {
  const db = new Database(DB_PATH);

  const problematicos = db.prepare(
    "SELECT id, codigo, titulo, fecha, lugar, fuente FROM mensajes WHERE titulo IS NULL OR trim(titulo) = '' OR codigo IS NULL OR trim(codigo) = '' ORDER BY fecha, id"
  ).all();

  console.log('=== DIAGNÓSTICO ===');
  console.log('Mensajes con título o código vacío/nulo:', problematicos.length);
  if (problematicos.length === 0) {
    console.log('Nada que corregir.');
    db.close();
    return;
  }

  // Catálogo DOVE
  console.log('\nDescargando catálogo DOVE...');
  const list = JSON.parse(String(await httpPost(LIST_URL)).replace(/^\uFEFF/, ''));
  const dovePorFecha = new Map(); // base "YY-MMDD" -> [{ code, titulo }]
  for (const m of list.resultado || []) {
    const code = String(m.Date || '').trim();
    if (!code) continue;
    const base = code.slice(0, 7);
    if (!dovePorFecha.has(base)) dovePorFecha.set(base, []);
    dovePorFecha.get(base).push({ code, titulo: String(m.Title || '').trim() });
  }
  console.log('Catálogo DOVE:', list.resultado?.length || 0, 'mensajes |', dovePorFecha.size, 'fechas');

  // Códigos ya existentes en la DB (para no duplicar)
  const codigosExistentes = new Set(
    db.prepare("SELECT codigo FROM mensajes WHERE codigo IS NOT NULL AND trim(codigo) != ''").all().map((r) => r.codigo)
  );

  const updTitulo = db.prepare('UPDATE mensajes SET titulo = ? WHERE id = ?');
  const updCodigo = db.prepare('UPDATE mensajes SET codigo = ? WHERE id = ?');
  let titulos = 0;
  let codigos = 0;

  const asignadosEsteRun = new Set();

  const aplicar = db.transaction(() => {
    for (const m of problematicos) {
      const base = fechaACodigo(m.fecha);
      const candidatos = dovePorFecha.get(base) || [];

      let nuevoTitulo = (m.titulo || '').trim() || null;
      let nuevoCodigo = (m.codigo || '').trim() || null;

      // Título: del catálogo DOVE (si hay candidatos), priorizando títulos repetidos
      if (!nuevoTitulo && candidatos.length > 0) {
        const titulosUnicos = [...new Set(candidatos.map((c) => c.titulo).filter(Boolean))];
        if (titulosUnicos.length === 1) nuevoTitulo = titulosUnicos[0];
        else if (titulosUnicos.length > 1) nuevoTitulo = titulosUnicos[0];
      }

      // Código: el primer código DOVE de esa fecha que esté libre
      if (!nuevoCodigo && candidatos.length > 0) {
        const libre = candidatos.find((c) => !codigosExistentes.has(c.code) && !asignadosEsteRun.has(c.code));
        if (libre) nuevoCodigo = libre.code;
      }

      // Respaldo de título: primer párrafo (encabezado disponible)
      if (!nuevoTitulo) {
        const p = db.prepare('SELECT texto FROM parrafos WHERE mensaje_id = ? ORDER BY numero LIMIT 1').get(m.id);
        nuevoTitulo = (p?.texto || '').trim().slice(0, 80) || null;
      }

      // Respaldo de código: base desde fecha + sufijo alfabético si hay duplicados del día
      if (!nuevoCodigo && base) {
        const mismosDia = db.prepare("SELECT id FROM mensajes WHERE fecha = ? ORDER BY id").all(m.fecha);
        if (mismosDia.length > 1) {
          let suf = '';
          for (let i = 0; i < 26; i++) {
            const cand = base + String.fromCharCode(65 + i);
            if (!codigosExistentes.has(cand) && !asignadosEsteRun.has(cand)) { suf = cand; break; }
          }
          nuevoCodigo = suf || base;
        } else {
          nuevoCodigo = base;
        }
      }

      if (nuevoTitulo && nuevoTitulo !== (m.titulo || '').trim()) { updTitulo.run(nuevoTitulo, m.id); titulos++; }
      if (nuevoCodigo && nuevoCodigo !== (m.codigo || '').trim()) {
        updCodigo.run(nuevoCodigo, m.id);
        codigosExistentes.add(nuevoCodigo);
        asignadosEsteRun.add(nuevoCodigo);
        codigos++;
      }

      console.log(`id=${m.id} fecha=${m.fecha} lugar="${m.lugar}" → código=${nuevoCodigo || '(?)'} | título="${(nuevoTitulo || '').slice(0, 60)}"`);
    }
  });

  aplicar();

  console.log('\n=== RESULTADO ===');
  console.log('Títulos recuperados:', titulos);
  console.log('Códigos asignados:', codigos);

  const quedan = db.prepare("SELECT COUNT(*) AS c FROM mensajes WHERE titulo IS NULL OR trim(titulo) = '' OR codigo IS NULL OR trim(codigo) = ''").get().c;
  console.log('Quedan con título/código vacío:', quedan);

  db.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
