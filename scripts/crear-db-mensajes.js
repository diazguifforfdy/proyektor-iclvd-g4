// Crea la base de datos SQLite (data/mensajes.db) a partir de data/mensajes.json,
// con índice FTS5 de búsqueda de texto completo sobre los párrafos.
// También genera data/sin_codigo.json con los mensajes que no tienen código.

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DATA_DIR = path.join(__dirname, '..', 'data');
const MENSAJES_JSON = path.join(DATA_DIR, 'mensajes.json');
const DB_PATH = path.join(DATA_DIR, 'mensajes.db');
const SIN_CODIGO_JSON = path.join(DATA_DIR, 'sin_codigo.json');

const inicio = Date.now();

// 1. Leer la fuente
if (!fs.existsSync(MENSAJES_JSON)) {
  console.error('No se encontró', MENSAJES_JSON);
  console.error('Ejecuta primero: npm run importar-mensajes');
  process.exit(1);
}
const mensajes = JSON.parse(fs.readFileSync(MENSAJES_JSON, 'utf8'));

// 2. Borrar la base de datos anterior (y sus archivos WAL/SHM)
for (const p of [DB_PATH, DB_PATH + '-wal', DB_PATH + '-shm']) {
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

// 3. Abrir la base y crear el esquema
const db = new Database(DB_PATH);
db.pragma('synchronous = OFF'); // velocidad en carga masiva
db.pragma('foreign_keys = ON');

db.exec(`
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

// 4. Preparar sentencias (inserción por lotes dentro de una única transacción)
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

const insertarTodo = db.transaction(() => {
  for (const m of mensajes) {
    const res = insertMensaje.run(
      m.codigo ?? null,
      m.parte ?? null,
      m.titulo ?? null,
      m.anio ?? null,
      m.fecha ?? null,
      m.lugar ?? null,
      m.fuente ?? null
    );
    const mensajeId = Number(res.lastInsertRowid);

    const parrafos = Array.isArray(m.parrafos) ? m.parrafos : [];
    for (let i = 0; i < parrafos.length; i += 1) {
      const numero = i + 1;
      const texto = parrafos[i];
      insertParrafo.run(mensajeId, numero, texto);
      insertFts.run(texto, m.titulo ?? null, m.fecha ?? null, m.codigo ?? null, numero, mensajeId);
      totalParrafos += 1;
    }

    if (!m.codigo) {
      // Listado de mensajes sin código para revisión posterior
      const entry = {};
      if (m.titulo != null) entry.titulo = m.titulo;
      if (m.fecha != null) entry.fecha = m.fecha;
      if (m.lugar != null) entry.lugar = m.lugar;
      sinCodigo.push(entry);
    }
  }
});

insertarTodo();
db.close();

// 5. Generar data/sin_codigo.json
fs.writeFileSync(SIN_CODIGO_JSON, JSON.stringify(sinCodigo, null, 2), 'utf8');

// 6. Reporte
const tamanoMB = (fs.statSync(DB_PATH).size / (1024 * 1024)).toFixed(2);
const segundos = ((Date.now() - inicio) / 1000).toFixed(2);

console.log('Base de datos creada:', DB_PATH);
console.log('Tamaño del .db:', tamanoMB, 'MB');
console.log('Mensajes insertados:', mensajes.length);
console.log('Párrafos insertados:', totalParrafos);
console.log('Mensajes sin código:', sinCodigo.length);
console.log('data/sin_codigo.json generado:', SIN_CODIGO_JSON, '(' + sinCodigo.length + ' mensajes)');
console.log('Tiempo total:', segundos, 's');
