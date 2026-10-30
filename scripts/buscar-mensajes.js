// Busca en data/mensajes.db usando FTS5 y muestra los 10 primeros resultados.
// Uso: node scripts/buscar-mensajes.js "término de búsqueda"

const path = require('path');
const Database = require('better-sqlite3');

const termino = process.argv.slice(2).join(' ').trim();

if (!termino) {
  console.error('Uso: node scripts/buscar-mensajes.js "término de búsqueda"');
  process.exit(1);
}

const dbPath = path.join(__dirname, '..', 'data', 'mensajes.db');
const db = new Database(dbPath, { readonly: true });

const t0 = Date.now();
const resultados = db.prepare(`
  SELECT titulo, fecha, codigo, snippet(parrafos_fts, 0, '[[', ']]', '...', 20) AS fragmento
  FROM parrafos_fts
  WHERE parrafos_fts MATCH ?
  LIMIT 10
`).all(termino);
const ms = Date.now() - t0;

console.log(`Resultados para "${termino}" (${resultados.length} en ${ms} ms):`);
for (const r of resultados) {
  const titulo = r.titulo || '(sin título)';
  const fecha = r.fecha || '?';
  const codigo = r.codigo ? ` (${r.codigo})` : '';
  const fragmento = (r.fragmento || '').replace(/\s+/g, ' ').trim();
  console.log(`\n• [${fecha}] ${titulo}${codigo}`);
  console.log(`  ${fragmento}`);
}

db.close();
