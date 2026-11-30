// Utilidades de Acordes (ChordPro) y Transposición en Vivo para Stage Display / Atril de Músicos.
// Ejemplo de sintaxis soportada:
//   "[G]Dejé atrás lo que [C]fui"
//   "[Am7]Tu gracia me encon[D/F#]tró"
// En el proyector principal los acordes se eliminan automáticamente con stripChords().

const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LATIN_SHARP = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const LATIN_FLAT = ['Do', 'Reb', 'Re', 'Mib', 'Mi', 'Fa', 'Solb', 'Sol', 'Lab', 'La', 'Sib', 'Si'];

const NOTE_TO_INDEX = {
  c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, fb: 4, 'e#': 5,
  f: 5, 'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11, cb: 11, 'b#': 0,
  do: 0, 'do#': 1, reb: 1, re: 2, 're#': 3, mib: 3, mi: 4,
  fa: 5, 'fa#': 6, solb: 6, sol: 7, 'sol#': 8, lab: 8, la: 9, 'la#': 10, sib: 10, si: 11,
};

// Reconoce etiquetas ChordPro válidas [G], [Am7], [C#m/E], [Do#m], [Fmaj7], etc.
const CHORD_TOKEN_RE = /\[([A-Ga-g]|Do|Re|Mi|Fa|Sol|La|Si)(#|b)?([^\]]*)\]/g;

export function hasChords(text) {
  if (!text) return false;
  CHORD_TOKEN_RE.lastIndex = 0;
  return CHORD_TOKEN_RE.test(String(text));
}

// Elimina etiquetas de acordes [G] para proyectar letra limpia a la congregación
export function stripChords(text) {
  if (!text) return '';
  return String(text)
    .replace(CHORD_TOKEN_RE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^ +/gm, (m) => (m.length > 1 ? '' : m));
}

function parseRootAndRest(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^(Do|Re|Mi|Fa|Sol|La|Si|[A-G])(#|b)?(.*)$/i);
  if (!m) return null;
  const noteKey = (m[1] + (m[2] || '')).toLowerCase();
  const index = NOTE_TO_INDEX[noteKey];
  if (index === undefined) return null;
  const preferFlat = m[2] === 'b';
  return { index, rest: m[3] || '', preferFlat };
}

function indexToNote(idx, preferFlat, notation = 'en') {
  const safe = ((idx % 12) + 12) % 12;
  if (notation === 'es') {
    return preferFlat ? LATIN_FLAT[safe] : LATIN_SHARP[safe];
  }
  return preferFlat ? FLAT_NOTES[safe] : SHARP_NOTES[safe];
}

// Transpone un acorde individual (soporta acordes con bajo ej. D/F#, Gmaj7/B)
export function transposeChord(chord, semitones = 0, notation = 'en') {
  const raw = String(chord || '').trim();
  if (!raw) return raw;
  const parts = raw.split('/');
  const main = parseRootAndRest(parts[0]);
  if (!main) return raw;

  const newRoot = indexToNote(main.index + semitones, main.preferFlat, notation);
  let result = `${newRoot}${main.rest}`;

  if (parts[1]) {
    const bass = parseRootAndRest(parts[1]);
    if (bass) {
      result += `/${indexToNote(bass.index + semitones, bass.preferFlat, notation)}${bass.rest}`;
    } else {
      result += `/${parts[1]}`;
    }
  }
  return result;
}

// Transpone un tono de canción (ej. "G", "Am", "Sol Mayor")
export function transposeKey(key, semitones = 0, notation = 'en') {
  if (!key) return '';
  return transposeChord(String(key).trim(), semitones, notation);
}

// Transpone todas las anotaciones [Acorde] en un texto completo
export function transposeText(text, semitones = 0, notation = 'en') {
  if (!text) return '';
  return String(text).replace(CHORD_TOKEN_RE, (_full, root, accidental, suffix) => {
    const chord = `${root}${accidental || ''}${suffix || ''}`;
    return `[${transposeChord(chord, semitones, notation)}]`;
  });
}

// Parsea una línea con acordes en segmentos { chord, lyric } para renderizado profesional encima de la sílaba
export function parseChordLine(line, semitones = 0, notation = 'en') {
  const s = String(line || '');
  const segments = [];
  let lastIdx = 0;
  let pendingChord = '';
  let match;

  CHORD_TOKEN_RE.lastIndex = 0;
  while ((match = CHORD_TOKEN_RE.exec(s)) !== null) {
    const textBefore = s.slice(lastIdx, match.index);
    if (textBefore || pendingChord) {
      segments.push({ chord: pendingChord, lyric: textBefore });
    }
    const rawChord = `${match[1]}${match[2] || ''}${match[3] || ''}`;
    pendingChord = transposeChord(rawChord, semitones, notation);
    lastIdx = CHORD_TOKEN_RE.lastIndex;
  }

  const tail = s.slice(lastIdx);
  if (tail || pendingChord || segments.length === 0) {
    segments.push({ chord: pendingChord, lyric: tail });
  }
  return segments;
}

// Etiqueta corta para chips de navegación rápida (V1, C, V2, B, P...)
export function shortSectionCode(tipo = '', index = 0) {
  const t = String(tipo || '').toUpperCase();
  if (t.includes('PRE-CORO') || t.includes('PRECORO')) return 'PC';
  if (t.includes('CORO') || t.includes('CHORUS')) return 'C';
  if (t.includes('PUENTE') || t.includes('BRIDGE')) return 'B';
  if (t.includes('INTRO')) return 'I';
  if (t.includes('FINAL') || t.includes('OUTRO')) return 'F';
  const num = t.match(/(\d+)/);
  if (t.includes('ESTROFA') || t.includes('VERSO') || t.includes('VERSE')) {
    return `V${num ? num[1] : index + 1}`;
  }
  return `V${index + 1}`;
}
