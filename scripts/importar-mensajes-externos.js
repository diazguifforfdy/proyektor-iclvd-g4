// Importa mensajes en español desde el catálogo web de DOVE
// (https://tabernaculozoe.org/dove) e inserta los NUEVOS en data/mensajes.db.
//
// Fuente de datos:
//   - POST controller/list_by_date.php  -> lista de mensajes (MessageId, Title, Date, ...)
//   - POST controller/show_message.php?id=X -> párrafos (Number, Content) + Lugar/Origen
//
// Uso:
//   node scripts/importar-mensajes-externos.js            # importa todos los nuevos
//   node scripts/importar-mensajes-externos.js --limit=5  # solo los 5 primeros nuevos

const path = require('path');
const https = require('https');
const Database = require('better-sqlite3');

const BASE = 'https://tabernaculozoe.org/dove';
const LIST_URL = `${BASE}/controller/list_by_date.php`;
const SHOW_URL = `${BASE}/controller/show_message.php`;
const DB_PATH = path.join(__dirname, '..', 'data', 'mensajes.db');

const arg = process.argv.find((a) => a.startsWith('--limit='));
const LIMIT = arg ? Number(arg.split('=')[1]) : Infinity;

function httpPost(url, data) {
  return new Promise((resolve, reject) => {
    const body = new URLSearchParams(data || {}).toString();
    const req = https.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'proyector-iclvd/1.0',
      },
    }, (res) => {
      let chunks = '';
      res.on('data', (c) => { chunks += c; });
      res.on('end', () => resolve(chunks));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function parseJson(raw) {
  return JSON.parse(String(raw || '').replace(/^\uFEFF/, ''));
}

// "47-0412" -> { anio: 1947, fecha: "1947-04-12" }
function codigoToFecha(codigo) {
  const m = String(codigo || '').match(/^(\d{2})-(\d{2})(\d{2})$/);
  if (!m) return { anio: null, fecha: null };
  const anio = (Number(m[1]) < 30 ? 2000 : 1900) + Number(m[1]);
  return { anio, fecha: `${anio}-${m[2]}-${m[3]}` };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  if (!require('fs').existsSync(DB_PATH)) {
    console.error('No se encontró', DB_PATH, '- ejecuta primero "npm run crear-db".');
    process.exit(1);
  }

  const db = new Database(DB_PATH);
  db.pragma('foreign_keys = ON');

  const insertMensaje = db.prepare(
    'INSERT INTO mensajes (codigo, parte, titulo, anio, fecha, lugar, fuente) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insertParrafo = db.prepare('INSERT INTO parrafos (mensaje_id, numero, texto) VALUES (?, ?, ?)');
  const insertFts = db.prepare(
    'INSERT INTO parrafos_fts (texto, titulo, fecha, codigo, numero, mensaje_id) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const existeCodigo = db.prepare('SELECT id FROM mensajes WHERE codigo = ?');

  console.log('Descargando catálogo desde DOVE...');
  const listRaw = await httpPost(LIST_URL);
  const list = parseJson(listRaw);
  const resultado = Array.isArray(list.resultado) ? list.resultado : [];

  // Deduplicar por código (Date)
  const catalogo = new Map();
  for (const m of resultado) {
    const codigo = String(m.Date || '').trim();
    if (codigo && !catalogo.has(codigo)) catalogo.set(codigo, m);
  }
  console.log('Mensajes únicos en el catálogo:', catalogo.size);

  let importados = 0;
  let omitidos = 0;
  let fallidos = 0;
  const pendientes = [];

  for (const [codigo, m] of catalogo) {
    // INSERT OR IGNORE: omitir si el código ya existe
    if (existeCodigo.get(codigo)) {
      omitidos++;
      continue;
    }
    if (importados >= LIMIT) break;

    try {
      const showRaw = await httpPost(SHOW_URL, { id: m.MessageId });
      const show = parseJson(showRaw);
      const rows = Array.isArray(show.resultado) ? show.resultado : [];

      const parrafos = rows
        .map((r) => String(r.Content || '').trim())
        .filter(Boolean);

      if (parrafos.length === 0) {
        omitidos++;
        continue;
      }

      const { anio, fecha } = codigoToFecha(codigo);
      const titulo = String(rows[0].Title || m.Title || '').trim();
      const lugar = String(rows[0].Lugar || m.Place || '').trim();
      const fuente = String(rows[0].Origen || rows[0].Origin || m.Origin || '').trim();

      pendientes.push({ codigo, titulo, anio, fecha, lugar, fuente, parrafos });
      importados++;

      if (importados % 10 === 0) {
        console.log(`  descargados ${importados}... (${codigo} ${titulo} | fuente: ${fuente || '?'})`);
      }
      await sleep(120); // no saturar el servidor
    } catch (err) {
      console.warn(`  fallo en ${codigo}:`, err.message);
      fallidos++;
    }
  }

  // Inserción por lotes en una única transacción
  const insertar = db.transaction((items) => {
    for (const it of items) {
      const r = insertMensaje.run(it.codigo, null, it.titulo, it.anio, it.fecha, it.lugar, it.fuente);
      const id = Number(r.lastInsertRowid);
      for (let i = 0; i < it.parrafos.length; i++) {
        const numero = i + 1;
        const texto = it.parrafos[i];
        insertParrafo.run(id, numero, texto);
        insertFts.run(texto, it.titulo, it.fecha, it.codigo, numero, id);
      }
    }
  });
  insertar(pendientes);

  const totalEnDb = db.prepare('SELECT COUNT(1) AS c FROM mensajes').get().c;
  db.close();

  console.log('\n=== RESUMEN ===');
  console.log('Mensajes importados:', importados);
  console.log('Mensajes omitidos (ya existían):', omitidos);
  console.log('Fallos:', fallidos);
  console.log('Total de mensajes en la base:', totalEnDb);
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
