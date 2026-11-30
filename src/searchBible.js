// Motor de búsqueda bíblica optimizado (sin bloqueo del hilo principal).
// Reemplaza la indexación pesada de Fuse.js sobre 31.102 versículos por un índice
// normalizado ligero con construcción diferida (idle) y búsqueda < 10 ms.

let indexedVerses = [];
let pendingSource = null;
let built = false;

const normalize = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function buildNow(bibliaArray) {
  const items = [];
  (bibliaArray || []).forEach((book) => {
    const bookName = book.book || book.nombre || '';
    const bookNorm = normalize(bookName);
    (book.chapters || []).forEach((chap) => {
      const chapNum = chap.chapter;
      (chap.verses || []).forEach((vText, idx) => {
        const textStr = String(vText || '');
        items.push({
          libro: bookName,
          capitulo: chapNum,
          numero: idx + 1,
          texto: textStr,
          _norm: normalize(textStr),
          _bookNorm: bookNorm,
        });
      });
    });
  });
  indexedVerses = items;
  built = true;
  pendingSource = null;
}

// Registra la fuente bíblica y construye el índice en tiempo inactivo para no congelar el arranque
export function buildBibleIndex(bibliaArray) {
  pendingSource = bibliaArray || [];
  built = false;

  const schedule =
    typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function'
      ? (fn) => window.requestIdleCallback(fn, { timeout: 1500 })
      : (fn) => setTimeout(fn, 120);

  schedule(() => {
    if (!built && pendingSource) {
      buildNow(pendingSource);
    }
  });
}

// Búsqueda rápida multi-término insensible a acentos, priorizando frase exacta y coincidencia completa
export function suggestBible(query, limit = 50) {
  if (!built && pendingSource) {
    buildNow(pendingSource);
  }
  const qNorm = normalize(query);
  if (!qNorm || indexedVerses.length === 0) return [];

  const tokens = qNorm.split(' ').filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  const exactMatches = [];
  const tokenMatches = [];

  for (let i = 0; i < indexedVerses.length; i += 1) {
    const item = indexedVerses[i];
    const hay = item._norm;

    if (hay.includes(qNorm)) {
      exactMatches.push({
        libro: item.libro,
        capitulo: item.capitulo,
        numero: item.numero,
        texto: item.texto,
      });
      if (exactMatches.length >= limit) break;
      continue;
    }

    if (tokens.length > 1 && tokenMatches.length < limit * 2) {
      let allMatch = true;
      for (let t = 0; t < tokens.length; t += 1) {
        const tok = tokens[t];
        if (!hay.includes(tok) && !item._bookNorm.includes(tok)) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        tokenMatches.push({
          libro: item.libro,
          capitulo: item.capitulo,
          numero: item.numero,
          texto: item.texto,
        });
      }
    }
  }

  return exactMatches.concat(tokenMatches).slice(0, limit);
}

export default {
  buildBibleIndex,
  suggestBible,
};
