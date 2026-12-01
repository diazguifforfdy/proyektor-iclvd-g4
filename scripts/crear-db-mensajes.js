// Crea la base de datos SQLite (data/mensajes.db) a partir de data/mensajes.json,
// deduplicando folletos repetidos (con código truncado o duplicados entre fuentes)
// y construyendo un índice FTS5 compacto de búsqueda de texto completo sobre los párrafos.
// Usa @sqlite.org/sqlite-wasm (WebAssembly puro): 100% multiplataforma y sin binarios nativos.

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const MENSAJES_JSON = path.join(DATA_DIR, 'mensajes.json');
const DB_PATH = path.join(DATA_DIR, 'mensajes.db');
const SIN_CODIGO_JSON = path.join(DATA_DIR, 'sin_codigo.json');

function normText(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleWords(t) {
  return new Set(normText(t).split(' ').filter((w) => w.length > 2));
}

function titlesSimilar(a, b) {
  const na = normText(a);
  const nb = normText(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 10 && nb.length >= 10 && (na.startsWith(nb) || nb.startsWith(na))) return true;
  const wa = titleWords(a);
  const wb = titleWords(b);
  if (!wa.size || !wb.size) return false;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter += 1;
  const minSize = Math.min(wa.size, wb.size);
  const union = wa.size + wb.size - inter;
  return inter / union >= 0.65 || (minSize >= 2 && inter / minSize >= 0.85);
}

function contentFingerprint(m) {
  const pars = Array.isArray(m.parrafos) ? m.parrafos : [];
  const sample = pars.slice(0, 3).join(' ');
  return normText(sample).slice(0, 180);
}

function sameContent(a, b) {
  const fa = contentFingerprint(a);
  const fb = contentFingerprint(b);
  if (fa.length < 40 || fb.length < 40) return false;
  if (fa.slice(0, 90) === fb.slice(0, 90)) return true;
  const wa = new Set(fa.split(' ').filter((w) => w.length > 3));
  const wb = new Set(fb.split(' ').filter((w) => w.length > 3));
  if (!wa.size || !wb.size) return false;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter += 1;
  return inter / Math.min(wa.size, wb.size) >= 0.72;
}

function scoreMensaje(m) {
  let score = 0;
  const fuente = String(m.fuente || '');
  if (fuente === 'La Voz de Dios') score += 45;
  else if (fuente === 'Voice of Truth Tabernacle') score += 22;
  else score += 10;

  const cod = String(m.codigo || '').trim();
  if (cod) score += 15;
  if (/^\d{2}-\d{4}[A-Z]$/i.test(cod)) score += 25; // Código completo con sufijo M/A/E/S/X

  const titulo = String(m.titulo || '').trim();
  score += Math.min(25, titulo.length * 0.6);

  const lugar = String(m.lugar || '').trim();
  if (lugar && lugar !== '-' && lugar.length > 3) score += 10;

  const pars = Array.isArray(m.parrafos) ? m.parrafos.length : 0;
  score += Math.min(30, pars * 0.08);
  return score;
}

function baseDateKey(m) {
  const f = String(m.fecha || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(f)) return f.slice(0, 10);
  const cod = String(m.codigo || '').trim();
  const match = cod.match(/^(\d{2})-(\d{4})/);
  if (match) return `19${match[1]}-${match[2].slice(0, 2)}-${match[2].slice(2, 4)}`;
  return `nodate-${normText(m.titulo).slice(0, 40)}`;
}

function deduplicarMensajes(rawMensajes) {
  const groupsByDate = new Map();
  for (const m of rawMensajes) {
    const key = baseDateKey(m);
    if (!groupsByDate.has(key)) groupsByDate.set(key, []);
    groupsByDate.get(key).push(m);
  }

  const unicos = [];
  let eliminados = 0;

  for (const [, bucket] of groupsByDate.entries()) {
    // Ordena por calidad descendente para conservar siempre la versión más completa y oficial
    const sorted = [...bucket].sort((a, b) => scoreMensaje(b) - scoreMensaje(a));
    const kept = [];

    for (const cand of sorted) {
      const candCode = String(cand.codigo || '').trim().toUpperCase();
      const isDup = kept.some((existing) => {
        const exCode = String(existing.codigo || '').trim().toUpperCase();
        // Caso 1: mismo código exacto (ej. dos copias del mismo 57-0811E)
        if (candCode && exCode && candCode === exCode && (titlesSimilar(cand.titulo, existing.titulo) || sameContent(cand, existing))) {
          return true;
        }
        // Caso 2: misma fecha y título similar o mismo contenido inicial (ej. 57-0811 truncado vs 57-0811E completo)
        if (titlesSimilar(cand.titulo, existing.titulo)) {
          const pA = (cand.parrafos || []).length;
          const pB = (existing.parrafos || []).length;
          const ratio = Math.min(pA, pB) / Math.max(1, Math.max(pA, pB));
          // Si tienen párrafos similares o mismo contenido o uno es versión sin sufijo del otro
          const sameBaseCode = candCode.replace(/[A-Z]+$/, '') === exCode.replace(/[A-Z]+$/, '');
          if (sameContent(cand, existing) || ratio >= 0.7 || sameBaseCode) {
            return true;
          }
        }
        // Caso 3: mismo contenido textual exacto aunque el título haya sido traducido distinto
        if (sameContent(cand, existing)) {
          return true;
        }
        return false;
      });

      if (isDup) {
        eliminados += 1;
      } else {
        kept.push(cand);
      }
    }

    unicos.push(...kept);
  }

  // Orden cronológico limpio por fecha y código
  unicos.sort((a, b) => {
    const fa = String(a.fecha || '');
    const fb = String(b.fecha || '');
    if (fa !== fb) return fa.localeCompare(fb);
    return String(a.codigo || '').localeCompare(String(b.codigo || ''));
  });

  return { unicos, eliminados };
}

async function main() {
  const inicio = Date.now();

  if (!fs.existsSync(MENSAJES_JSON)) {
    console.error('No se encontró', MENSAJES_JSON);
    console.error('Ejecuta primero: npm run importar-mensajes');
    process.exit(1);
  }

  const rawMensajes = JSON.parse(fs.readFileSync(MENSAJES_JSON, 'utf8'));
  const { unicos: mensajes, eliminados } = deduplicarMensajes(rawMensajes);
  console.log(`Deduplicación completada: ${rawMensajes.length} originales -> ${mensajes.length} únicos (${eliminados} duplicados eliminados).`);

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

      -- Índice FTS5 compacto de contenido externo: evita duplicar los textos de los párrafos
      CREATE VIRTUAL TABLE parrafos_fts USING fts5(
        texto,
        content = 'parrafos',
        content_rowid = 'id',
        tokenize = 'unicode61 remove_diacritics 2'
      );
    `);

    const insertMensaje = db.prepare(
      'INSERT INTO mensajes (codigo, parte, titulo, anio, fecha, lugar, fuente) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const insertParrafo = db.prepare(
      'INSERT INTO parrafos (mensaje_id, numero, texto) VALUES (?, ?, ?)'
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

    // Construye y optimiza el índice FTS5 directamente desde la tabla parrafos
    console.log('Construyendo índice FTS5 compacto...');
    db.exec("INSERT INTO parrafos_fts(parrafos_fts) VALUES('rebuild');");
    db.exec("INSERT INTO parrafos_fts(parrafos_fts) VALUES('optimize');");

    // Exporta la base SQLite en memoria a un Uint8Array y la guarda en disco
    const bytes = sqlite3.capi.sqlite3_js_db_export(db.pointer);
    fs.writeFileSync(DB_PATH, Buffer.from(bytes));

    fs.writeFileSync(SIN_CODIGO_JSON, JSON.stringify(sinCodigo, null, 2), 'utf8');

    const tamanoMB = (fs.statSync(DB_PATH).size / (1024 * 1024)).toFixed(2);
    const segundos = ((Date.now() - inicio) / 1000).toFixed(2);
    console.log('Base de datos creada (WASM):', DB_PATH);
    console.log('Tamaño del .db:', tamanoMB, 'MB');
    console.log('Mensajes únicos insertados:', mensajes.length);
    console.log('Duplicados eliminados:', eliminados);
    console.log('Párrafos insertados:', totalParrafos);
    console.log('Mensajes sin código:', sinCodigo.length);
    console.log('Tiempo total:', segundos, 's');
  } finally {
    db.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Error creando mensajes.db:', err);
    process.exit(1);
  });
}

module.exports = { deduplicarMensajes, titlesSimilar, sameContent };
