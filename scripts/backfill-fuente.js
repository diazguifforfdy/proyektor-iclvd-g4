// Agrega la columna 'fuente' a la tabla mensajes y la rellena:
//   - Para mensajes presentes en el catálogo DOVE: el valor de origen del catálogo
//     (Origen/NombreCorto/Origin), o "La Voz de Dios" si no viene.
//   - Para el resto (importados desde Folio Views/messagehub.info): "Messagehub".

const path = require('path');
const https = require('https');
const Database = require('better-sqlite3');

const LIST_URL = 'https://tabernaculozoe.org/dove/controller/list_by_date.php';
const DB_PATH = path.join(__dirname, '..', 'data', 'mensajes.db');

function httpPost(url) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': 0,
        'User-Agent': 'proyector-iclvd/1.0',
      },
    }, (res) => {
      let chunks = '';
      res.on('data', (c) => { chunks += c; });
      res.on('end', () => resolve(chunks));
    });
    req.on('error', reject);
    req.end();
  });
}

async function main() {
  const db = new Database(DB_PATH);

  // 1. Agregar columna si no existe
  const cols = db.prepare('PRAGMA table_info(mensajes)').all().map((c) => c.name);
  if (!cols.includes('fuente')) {
    db.exec('ALTER TABLE mensajes ADD COLUMN fuente TEXT');
    console.log('Columna "fuente" agregada.');
  } else {
    console.log('La columna "fuente" ya existe.');
  }

  // 2. Descargar catálogo DOVE para obtener códigos y origen
  const list = JSON.parse(String(await httpPost(LIST_URL)).replace(/^\uFEFF/, ''));
  const dove = new Map();
  for (const m of list.resultado || []) {
    const codigo = String(m.Date || '').trim();
    if (!codigo) continue;
    const fuente = String(m.Origen || m.NombreCorto || m.NombreOrigen || m.Origin || '').trim() || 'La Voz de Dios';
    dove.set(codigo, fuente);
  }
  console.log('Códigos en catálogo DOVE:', dove.size);

  // 3. Rellenar
  const update = db.prepare('UPDATE mensajes SET fuente = ? WHERE id = ?');
  const rows = db.prepare('SELECT id, codigo FROM mensajes').all();
  let enDove = 0;
  let enMsg = 0;
  db.transaction(() => {
    for (const r of rows) {
      const fuente = dove.has(r.codigo) ? dove.get(r.codigo) : 'Messagehub';
      update.run(fuente, r.id);
      if (dove.has(r.codigo)) enDove++;
      else enMsg++;
    }
  })();

  console.log('Mensajes de DOVE:', enDove, '| Mensajes Messagehub:', enMsg);

  const dist = db.prepare('SELECT fuente, COUNT(1) AS c FROM mensajes GROUP BY fuente ORDER BY c DESC').all();
  console.log('\nDistribución de fuentes:');
  for (const d of dist) console.log('  ' + (d.fuente || '(nula)') + ': ' + d.c);

  db.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
