// Sanidad de canciones: lee los himnarios de src/data/himnarios/*.js, elimina duplicados
// (por título normalizado + firma de la letra) y genera una copia de seguridad
// 'canciones.backup.json' antes de escribir la lista única en src/data/canciones.json.

const fs = require('fs');
const path = require('path');

const SRC_DIR = path.join(__dirname, '..', 'src', 'data', 'himnarios');
const BACKUP = path.join(__dirname, '..', 'canciones.backup.json');
const OUTPUT_DIR = path.join(__dirname, '..', 'src', 'data');
const OUTPUT = path.join(OUTPUT_DIR, 'canciones.json');

const SKIP = new Set([
  'search.js', 'searchBible.js', 'store.js', 'songbooks.js', 'songbooksHelper.js',
  'App.jsx', 'main.jsx', 'index.css', 'biblia.json', 'RVR1960 - Spanish.json',
]);

// Extrae el texto del array de canciones (patrón `var jscanciones = [...]` o
// primer array literal `[ {...} ... ]`).
function extraerArray(text) {
  const m = text.match(/var\s+jscanciones\s*=\s*(\[[\s\S]*\])\s*;?/m);
  if (m) return m[1].trim();

  const idx = text.search(/\[\s*\{/m);
  if (idx === -1) return null;
  let depth = 0;
  let inStr = false;
  let strCh = null;
  let esc = false;
  for (let i = idx; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === strCh) { inStr = false; strCh = null; continue; }
      continue;
    }
    if (ch === '"' || ch === "'") { inStr = true; strCh = ch; continue; }
    if (ch === '[') depth++;
    else if (ch === ']') { depth--; if (depth === 0) return text.slice(idx, i + 1).trim(); }
  }
  return null;
}

const UMBRAL_SIMILITUD = 0.85;

// Normalización profunda del título: minúsculas, sin acentos, elimina prefijos
// numéricos ("#30", "30.", "30.-", "30)") y colapsa puntuación a espacios.
function normalizarTitulo(t) {
  return String(t || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^\s*#?\s*\d+\s*[.\-–—:)]*\s*/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Normalización profunda de la letra: minúsculas, sin acentos, elimina signos
// ortográficos y colapsa saltos de línea y espacios dobles.
function normalizarLetra(t) {
  return String(t || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extraerLetra(s) {
  if (typeof s === 'string') return s;
  if (!s || typeof s !== 'object') return '';
  if (Array.isArray(s.estrofas)) {
    return s.estrofas
      .map((e) => (typeof e === 'string' ? e : (e && (e.texto || e.letra || '')) || ''))
      .join('\n');
  }
  if (s.letra) return s.letra;
  if (s.le) return s.le;
  if (s.texto) return s.texto;
  return '';
}

function palabras(t) {
  return new Set(normalizarLetra(t).split(' ').filter(Boolean));
}

// Similitud de Jaccard por palabras (0..1)
function similitud(a, b) {
  const wa = palabras(a);
  const wb = palabras(b);
  if (wa.size === 0 || wb.size === 0) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  const union = wa.size + wb.size - inter;
  return inter / union;
}

// Determina cuál registro es más completo (letra más larga / más estrofas)
function esMasCompleto(a, b) {
  const la = (a._letraNorm || '').length;
  const lb = (b._letraNorm || '').length;
  if (la !== lb) return la > lb;
  return (a._numEstrofas || 0) >= (b._numEstrofas || 0);
}

// Fusiona 'dup' en 'master': conserva el registro más completo y une himnarios
function fusionar(master, dup) {
  const himnarios = [...new Set([...(master._himnarios || []), ...(dup._himnarios || [])])];
  if (esMasCompleto(dup, master)) {
    return { ...dup, _himnarios: himnarios, _songbook: dup._songbook };
  }
  return { ...master, _himnarios: himnarios };
}

function main() {
  const files = fs.readdirSync(SRC_DIR)
    .filter((f) => f.toLowerCase().endsWith('.js') && !SKIP.has(f))
    .sort();

  const todos = [];
  let leidos = 0;
  console.log('=== Leyendo himnarios ===');
  for (const f of files) {
    const text = fs.readFileSync(path.join(SRC_DIR, f), 'utf8')
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n');
    const arrText = extraerArray(text);
    if (!arrText) { console.log('  [sin array]', f); continue; }
    let songs;
    try { songs = eval(arrText); } catch (e) { console.log('  [error eval]', f, e.message); continue; }
    if (!Array.isArray(songs)) { console.log('  [no array]', f); continue; }

    for (let i = 0; i < songs.length; i++) {
      const s = songs[i];
      const cancion = {
        ...(typeof s === 'object' && s ? s : { _valor: s }),
        _songbook: f.replace(/\.js$/i, ''),
        _index: i,
      };
      cancion._tituloNorm = normalizarTitulo(cancion.titulo || cancion.ti || '');
      cancion._letraNorm = normalizarLetra(extraerLetra(cancion));
      cancion._numEstrofas = Array.isArray(cancion.estrofas) ? cancion.estrofas.length : 1;
      cancion._himnarios = [cancion._songbook];
      todos.push(cancion);
    }
    leidos += songs.length;
    console.log(`  ${f}: ${songs.length} canciones`);
  }

  console.log('\n=== BALANCE ===');
  console.log('Total inicial (canciones crudas):', leidos);

  fs.writeFileSync(BACKUP, JSON.stringify(todos, null, 2), 'utf8');
  console.log('Copia de seguridad:', BACKUP);

  let fusionados = 0;

  // 1) Deduplicación por TÍTULO normalizado (mismo título => fusionar si >85%)
  const porTitulo = new Map();
  for (const s of todos) {
    const t = s._tituloNorm || '__sin_titulo__';
    if (!porTitulo.has(t)) porTitulo.set(t, []);
    porTitulo.get(t).push(s);
  }

  const maestros = [];
  for (const [, grupo] of porTitulo) {
    const unicos = [];
    for (const s of grupo) {
      let merged = false;
      for (let i = 0; i < unicos.length; i++) {
        if (similitud(unicos[i]._letraNorm, s._letraNorm) >= UMBRAL_SIMILITUD) {
          unicos[i] = fusionar(unicos[i], s);
          fusionados++;
          merged = true;
          break;
        }
      }
      if (!merged) unicos.push(s);
    }
    maestros.push(...unicos);
  }

  // 2) Deduplicación cruzada por FIRMA de letra (distinto título, misma letra)
  const porFirma = new Map();
  for (const s of maestros) {
    const firma = s._letraNorm.slice(0, 60);
    if (!porFirma.has(firma)) porFirma.set(firma, []);
    porFirma.get(firma).push(s);
  }

  const eliminados = new Set();
  for (const [, grupo] of porFirma) {
    for (let i = 0; i < grupo.length; i++) {
      const a = grupo[i];
      if (eliminados.has(a)) continue;
      for (let j = i + 1; j < grupo.length; j++) {
        const b = grupo[j];
        if (eliminados.has(b)) continue;
        if (similitud(a._letraNorm, b._letraNorm) >= UMBRAL_SIMILITUD) {
          Object.assign(a, fusionar(a, b));
          eliminados.add(b);
          fusionados++;
        }
      }
    }
  }

  const finales = maestros.filter((s) => !eliminados.has(s));

  // Limpiar campos internos antes de escribir
  const salida = finales.map((s) => {
    const { _tituloNorm, _letraNorm, _numEstrofas, ...resto } = s;
    return resto;
  });

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT, JSON.stringify(salida, null, 2), 'utf8');

  console.log('Duplicados fusionados/eliminados:', fusionados);
  console.log('Total de canciones únicas resultante:', salida.length);
  console.log('Salida saneada:', OUTPUT);
}

main();
