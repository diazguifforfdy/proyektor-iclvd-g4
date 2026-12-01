// Motor local 100% offline para Copiloto y Modo Automático de Alabanzas:
// 1) Detecta qué alabanza se está cantando (por frases recientes del micrófono) para sugerirla al instante.
// 2) Detecta en qué estrofa va la canción activa para avanzar automáticamente sin saltos erróneos.

const STOP_WORDS = new Set([
  'que', 'los', 'las', 'una', 'uno', 'con', 'por', 'para', 'del', 'como',
  'pero', 'mas', 'este', 'esta', 'esto', 'eso', 'esa', 'aqui', 'alla',
  'todo', 'toda', 'todos', 'todas', 'nos', 'tus', 'mis', 'sus', 'hoy',
  'cuando', 'donde', 'quien', 'porque', 'sobre', 'entre', 'hasta', 'desde',
]);

export function normalizeLyricText(raw) {
  return String(raw || '')
    .replace(/\[[^\]]+\]/g, '') // Quita acordes [G], [Am7]
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function significantWords(text) {
  return normalizeLyricText(text)
    .split(' ')
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/**
 * Busca coincidencias de la frase reciente cantada/hablada contra las alabanzas cargadas.
 * Devuelve hasta `limit` sugerencias ordenadas por confianza (0..100).
 */
export function detectSungSong(recentTranscript, songs = [], limit = 3) {
  const cleanRecent = normalizeLyricText(recentTranscript).slice(-180);
  if (cleanRecent.length < 10 || !Array.isArray(songs) || songs.length === 0) return [];

  const recentWords = significantWords(cleanRecent);
  if (recentWords.length < 2) return [];
  const recentSet = new Set(recentWords);

  // Construye bigramas y trigramas de las últimas palabras escuchadas
  const recentTokens = cleanRecent.split(' ').filter(Boolean);
  const trigrams = [];
  for (let i = 0; i <= recentTokens.length - 3; i += 1) {
    trigrams.push(`${recentTokens[i]} ${recentTokens[i + 1]} ${recentTokens[i + 2]}`);
  }

  const scored = [];
  for (const song of songs) {
    if (!song || !song.titulo) continue;
    const normTitle = normalizeLyricText(song.titulo);
    const rawLyrics = Array.isArray(song.estrofas)
      ? song.estrofas.map((e) => (typeof e === 'string' ? e : e?.texto || '')).join(' ')
      : String(song.letra || song.texto || '');
    const normLyrics = normalizeLyricText(rawLyrics);
    if (!normTitle && !normLyrics) continue;

    let score = 0;

    // 1) Coincidencia directa del título completo dentro de lo escuchado
    const titleWithoutNum = normTitle.replace(/^\d+\s*/, '').trim();
    if (titleWithoutNum.length >= 6 && cleanRecent.includes(titleWithoutNum)) {
      score += 65;
    }

    // 2) Coincidencia de trigramas exactos en letra (muy alta precisión para detectar cantos en vivo)
    let matchedTrigrams = 0;
    for (const tri of trigrams) {
      if (tri.length >= 9 && (normLyrics.includes(tri) || normTitle.includes(tri))) {
        matchedTrigrams += 1;
      }
    }
    if (matchedTrigrams > 0) {
      score += Math.min(75, matchedTrigrams * 26);
    }

    // 3) Coincidencia de palabras significativas en título
    const titleWords = significantWords(titleWithoutNum);
    if (titleWords.length >= 2) {
      let titleHits = 0;
      for (const w of titleWords) if (recentSet.has(w)) titleHits += 1;
      if (titleHits >= 2 && titleHits / titleWords.length >= 0.65) {
        score += 35;
      }
    }

    if (score >= 45) {
      scored.push({
        song,
        confidence: Math.min(99, Math.round(score)),
      });
    }
  }

  scored.sort((a, b) => b.confidence - a.confidence);
  return scored.slice(0, limit);
}

/**
 * Determina el índice de estrofa más probable para la alabanza activa según las últimas palabras cantadas.
 * Incluye protección anti-saltos bruscos: solo recomienda cambiar si supera el umbral seguro.
 */
export function detectActiveStanzaIndex(recentTranscript, stanzas = [], currentIndex = -1) {
  if (!Array.isArray(stanzas) || stanzas.length === 0) return null;
  const cleanRecent = normalizeLyricText(recentTranscript).slice(-140);
  const recentWords = significantWords(cleanRecent);
  if (recentWords.length < 3) return null;
  const recentSet = new Set(recentWords.slice(-14));

  const recentTokens = cleanRecent.split(' ').filter(Boolean).slice(-16);
  const bigrams = [];
  for (let i = 0; i <= recentTokens.length - 2; i += 1) {
    bigrams.push(`${recentTokens[i]} ${recentTokens[i + 1]}`);
  }

  let bestIdx = -1;
  let bestScore = 0;

  for (let i = 0; i < stanzas.length; i += 1) {
    const raw = typeof stanzas[i] === 'string' ? stanzas[i] : stanzas[i]?.texto || '';
    const norm = normalizeLyricText(raw);
    const words = significantWords(norm);
    if (words.length === 0) continue;

    let hits = 0;
    for (const w of new Set(words)) {
      if (recentSet.has(w)) hits += 1;
    }

    let bigramHits = 0;
    for (const bg of bigrams) {
      if (bg.length >= 6 && norm.includes(bg)) bigramHits += 1;
    }

    const coverage = hits / Math.min(8, Math.max(3, words.length));
    // Pequeño bono a la estrofa siguiente natural para evitar rebotes entre estrofas repetidas
    const continuityBonus = i === currentIndex + 1 ? 0.12 : i === currentIndex ? 0.05 : 0;
    const score = coverage * 0.65 + Math.min(0.45, bigramHits * 0.16) + continuityBonus;

    if (hits >= 3 && score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  if (bestIdx >= 0 && bestScore >= 0.52) {
    return { index: bestIdx, confidence: Math.min(99, Math.round(bestScore * 100)) };
  }
  return null;
}
