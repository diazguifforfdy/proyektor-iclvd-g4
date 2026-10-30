// Saneamiento físico de los archivos JS de himnarios.
// Recorre cada archivo dentro de src/data/himnarios/*.js, extrae el array de
// canciones exportado, elimina los duplicados INTERNOS (usando una firma
// "título normalizado + letra normalizada" idéntica a songSignature en
// src/App.jsx) y conserva únicamente la primera ocurrencia de cada canción.
//
// Finalmente sobrescribe cada archivo con el array limpio y formateado.
//
// Uso:
//   node scripts/sanear-archivos-himnarios.js

const fs = require('fs');
const path = require('path');

const HIMNARIOS_DIR = path.join(__dirname, '..', 'src', 'data', 'himnarios');

// --- Normalización (espejo de src/App.jsx) ---

// Título: minúsculas, sin acentos, elimina prefijo numérico y puntuación.
function normalizarTitulo(t) {
  return String(t || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^\s*#?\s*\d+\s*[.\-–—:)]*\s*/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Letra: minúsculas, sin acentos, maneja comillas tipográficas, espacios
// no rompibles y saltos de línea Windows/Mac.
function normalizarLetra(t) {
  return String(t || '')
    .replace(/\r\n?/g, '\n')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201c\u201d\u00ab\u00bb\u00bf\u00a1]/g, ' ')
    .replace(/[\u00a0\u1680\u180e\u2000-\u200b\u202f\u205f\u3000\ufeff]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extraerLetra(s) {
  if (!s || typeof s !== 'object') return '';
  return String(s.le || s.letra || s.texto || '');
}

function firma(s) {
  const titulo = normalizarTitulo(s.ti || s.titulo || '');
  const letra = normalizarLetra(extraerLetra(s));
  return `${titulo}::${letra}`;
}

// --- Extracción del array exportado ---

function extraerArray(texto) {
  const m = texto.match(/var\s+jscanciones\s*=\s*(\[[\s\S]*\])\s*;?/m);
  if (m) return m[1].trim();

  // Fallback: primer array literal `[ {...} ... ]` balanceando corchetes.
  const idx = texto.search(/\[\s*\{/m);
  if (idx === -1) return null;
  let depth = 0;
  let inStr = false;
  let strCh = null;
  let esc = false;
  for (let i = idx; i < texto.length; i++) {
    const ch = texto[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === strCh) { inStr = false; strCh = null; continue; }
      continue;
    }
    if (ch === '"' || ch === "'") { inStr = true; strCh = ch; continue; }
    if (ch === '[') depth++;
    else if (ch === ']') { depth--; if (depth === 0) return texto.slice(idx, i + 1).trim(); }
  }
  return null;
}

function main() {
  const files = fs.readdirSync(HIMNARIOS_DIR)
    .filter((f) => f.toLowerCase().endsWith('.js'))
    .sort();

  let totalEliminados = 0;

  console.log('=== Saneando himnarios (duplicados internos) ===');
  for (const f of files) {
    const fullPath = path.join(HIMNARIOS_DIR, f);
    const texto = fs.readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, '');

    const arrText = extraerArray(texto);
    if (!arrText) { console.log(`  [sin array] ${f}`); continue; }

    let canciones;
    try {
      canciones = eval(arrText);
    } catch (e) {
      console.log(`  [error eval] ${f}: ${e.message}`);
      continue;
    }
    if (!Array.isArray(canciones)) { console.log(`  [no array] ${f}`); continue; }

    const originales = canciones.length;
    const vistos = new Map();
    const limpio = [];
    for (const s of canciones) {
      const frm = firma(s);
      if (vistos.has(frm)) continue;
      vistos.set(frm, true);
      limpio.push(s);
    }
    const eliminados = originales - limpio.length;
    totalEliminados += eliminados;

    const cuerpo = limpio.map((s) => `  ${JSON.stringify(s)}`).join(',\n');
    const salida = `var jscanciones = [\n${cuerpo}\n];\n`;
    fs.writeFileSync(fullPath, salida, 'utf8');

    console.log(`  ${f}: ${originales} → ${limpio.length} (eliminados ${eliminados})`);
  }

  console.log('\n=== RESULTADO ===');
  console.log('Total de duplicados internos eliminados:', totalEliminados);
}

main();
