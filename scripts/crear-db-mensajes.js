// Crea la base de datos SQLite (data/mensajes.db) a partir de data/mensajes.json,
// con índice FTS5 de búsqueda de texto completo sobre los párrafos.
// Usa @sqlite.org/sqlite-wasm (WebAssembly puro): 100% multiplataforma y sin binarios
// nativos (evita segfault 0xC0000005 de better-sqlite3 en Windows/GitHub Actions).

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const MENSAJES_JSON = path.join(DATA_DIR, 'mensajes.json');
const DB_PATH = path.join(DATA_DIR, 'mensajes.db');
const SIN_CODIGO_JSON = path.join(DATA_DIR, 'sin_codigo.json');

async function main() {
  const inicio = Date.now();

  if (!fs.existsSync(MENSAJES_JSON)) {
    console.error('No se encontró', MENSAJES_JSON);
    console.error('Ejecuta primero: npm run importar-mensajes');
    process.exit(1);
  }

  const mensajes = JSON.parse(fs.readFileSync(MENSAJES_JSON, 'utf8'));

  // Limpia archivos previos
  for (const p of [DB_PATH, DB_PATH + '-wal', DB_PATH + '-shm']) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const mod = await import('@sqlite.org/sqlite-wasm');
  const sqlite3 = await mod.default();
  const db = new sqlite3.oo1.DB(':memory:', 'c');

  try {
    db.exec(`
      PRAGMA synchronous = OFF;
      PRAGMA journal_mode = OFF;
      PRAGMA foreign_keys = ON;

      CREATE TABLE mensajes (
        id     INTEGER PRIMARY KEY,
        codigo TEXT,
        parte  TEXT,
        titulo TEXT,
        anio   INTEGER,
        fecha  TEXT,
        lugar  TEXT,
        fuente TEXT
      );

      CREATE TABLE parrafos (
        id         INTEGER PRIMARY KEY,
        mensaje_id INTEGER NOT NULL REFERENCES mensajes(id),
        numero     INTEGER NOT NULL,
        texto      TEXT NOT NULL
      );

      CREATE INDEX idx_parrafos_mensaje ON parrafos(mensaje_id);

      -- Índice de búsqueda de texto completo sobre los párrafos.
      -- remove_diacritics 2 permite que "unicamente" encuentre "únicamente" y viceversa.
      CREATE VIRTUAL TABLE parrafos_fts USING fts5(
        texto,
        titulo     UNINDEXED,
        fecha      UNINDEXED,
        codigo     UNINDEXED,
        numero     UNINDEXED,
        mensaje_id UNINDEXED,
        tokenize = 'unicode61 remove_diacritics 2'
      );
    `);

    const insertMensaje = db.prepare(
      'INSERT INTO mensajes (codigo, parte, titulo, anio, fecha, lugar, fuente) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const insertParrafo = db.prepare(
      'INSERT INTO parrafos (mensaje_id, numero, texto) VALUES (?, ?, ?)'
    );
    const insertFts = db.prepare(
      'INSERT INTO parrafos_fts (texto, titulo, fecha, codigo, numero, mensaje_id) VALUES (?, ?, ?, ?, ?, ?)'
    );

    let totalParrafos = 0;
    const sinCodigo = [];

    db.transaction(() => {
      for (const m of mensajes) {
        insertMensaje.bind([
          m.codigo ?? null,
          m.parte ?? null,
          m.titulo ?? null,
          m.anio ?? null,
          m.fecha ?? null,
          m.lugar ?? null,
          m.fuente ?? 'Messagehub',
        ]);
        insertMensaje.step();
        insertMensaje.reset();

        const mensajeId = Number(db.selectValue('SELECT last_insert_rowid()'));
        const parrafos = Array.isArray(m.parrafos) ? m.parrafos : [];
        for (let i = 0; i < parrafos.length; i += 1) {
          const numero = i + 1;
          const texto = parrafos[i];

          insertParrafo.bind([mensajeId, numero, texto]);
          insertParrafo.step();
          insertParrafo.reset();

          insertFts.bind([texto, m.titulo ?? null, m.fecha ?? null, m.codigo ?? null, numero, mensajeId]);
          insertFts.step();
          insertFts.reset();
          totalParrafos += 1;
        }

        if (!m.codigo) {
          const entry = {};
          if (m.titulo != null) entry.titulo = m.titulo;
          if (m.fecha != null) entry.fecha = m.fecha;
          if (m.lugar != null) entry.lugar = m.lugar;
          sinCodigo.push(entry);
        }
      }
    });

    insertMensaje.finalize();
    insertParrafo.finalize();
    insertFts.finalize();

    // Exporta la base SQLite en memoria a un Uint8Array y la guarda en disco
    const bytes = sqlite3.capi.sqlite3_js_db_export(db.pointer);
    fs.writeFileSync(DB_PATH, Buffer.from(bytes));

    fs.writeFileSync(SIN_CODIGO_JSON, JSON.stringify(sinCodigo, null, 2), 'utf8');

    const tamanoMB = (fs.statSync(DB_PATH).size / (1024 * 1024)).toFixed(2);
    const segundos = ((Date.now() - inicio) / 1000).toFixed(2);
    console.log('Base de datos creada (WASM):', DB_PATH);
    console.log('Tamaño del .db:', tamanoMB, 'MB');
    console.log('Mensajes insertados:', mensajes.length);
    console.log('Párrafos insertados:', totalParrafos);
    console.log('Mensajes sin código:', sinCodigo.length);
    console.log('Tiempo total:', segundos, 's');
  } finally {
    db.close();
  }
}

main().catch((err) => {
  console.error('Error creando mensajes.db:', err);
  process.exit(1);
});
