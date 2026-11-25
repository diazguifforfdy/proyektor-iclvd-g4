const SKIPPED_FILES = new Set(['search.js', 'searchBible.js', 'store.js', 'songbooks.js', 'songbooksHelper.js']);

function parseSongbookText(text, filePath) {
  if (!text) return null;
  const fileName = filePath.split('/').pop();
  const name = fileName.replace(/\.js$/i, '');
  // Basic normalizations: strip BOM and normalize line endings
  text = text.replace(/^\uFEFF/, '');
  text = text.replace(/\r\n/g, '\n');

  // Try common pattern first (older himnarios use `var jscanciones = [...]`)
  let arrayText = null;
  const match = text.match(/var\s+jscanciones\s*=\s*(\[[\s\S]*\])\s*;?/m);
  if (match) {
    arrayText = match[1].trim();
  }

  // Fallback: try to find first top-level array literal that looks like an array of objects
  if (!arrayText) {
    const idx = text.search(/\[\s*\{/m);
    if (idx !== -1) {
      let i = idx;
      let depth = 0;
      let inString = false;
      let stringChar = null;
      let escape = false;
      for (; i < text.length; i++) {
        const ch = text[i];
        if (inString) {
          if (escape) { escape = false; continue; }
          if (ch === '\\') { escape = true; continue; }
          if (ch === stringChar) { inString = false; stringChar = null; continue; }
          continue;
        }
        if (ch === '"' || ch === "'") { inString = true; stringChar = ch; continue; }
        if (ch === '[') depth++; else if (ch === ']') {
          depth--;
          if (depth === 0) { i++; break; }
        }
      }
      if (i > idx) {
        arrayText = text.slice(idx, i).trim();
      }
    }
  }

  if (!arrayText) return null;

  const sanitizeArrayText = (raw) => {
    let result = '';
    let inString = false;
    let stringChar = null;
    let escape = false;
    let commentType = null;

    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      const next = raw[i + 1];

      if (commentType === 'line') {
        if (ch === '\r' || ch === '\n') {
          commentType = null;
          result += ch;
        }
        continue;
      }

      if (commentType === 'block') {
        if (ch === '*' && next === '/') {
          commentType = null;
          i++;
        }
        continue;
      }

      if (inString) {
        if (escape) {
          result += ch;
          escape = false;
          continue;
        }
        if (ch === '\\') {
          result += ch;
          escape = true;
          continue;
        }
        if (ch === stringChar) {
          inString = false;
          stringChar = null;
          result += ch;
          continue;
        }
        if (ch === '\r') {
          result += '\\r';
          continue;
        }
        if (ch === '\n') {
          result += '\\n';
          continue;
        }
        result += ch;
        continue;
      }

      if (ch === '/' && next === '/') {
        commentType = 'line';
        i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        commentType = 'block';
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inString = true;
        stringChar = ch;
        result += ch;
        continue;
      }

      result += ch;
    }

    return result;
  };

  arrayText = sanitizeArrayText(arrayText);
  arrayText = arrayText.replace(/,\s*([}\]])/g, '$1');

  let parsed;
  try {
    parsed = JSON.parse(arrayText);
  } catch (err) {
    try {
      parsed = new Function(`return ${arrayText}`)();
    } catch (fallbackErr) {
      const items = [];
      try {
        let i = 0;
        const s = arrayText;
        const len = s.length;
        while (i < len) {
          while (i < len && /[\s,]/.test(s[i])) i++;
          if (i >= len) break;
          if (s[i] === '{') {
            let brace = 0;
            let inString = false;
            let stringChar = null;
            let escape = false;
            let j = i;
            for (; j < len; j++) {
              const ch = s[j];
              if (inString) {
                if (escape) { escape = false; continue; }
                if (ch === '\\') { escape = true; continue; }
                if (ch === stringChar) { inString = false; stringChar = null; continue; }
                continue;
              }
              if (ch === '"' || ch === "'") { inString = true; stringChar = ch; continue; }
              if (ch === '{') brace++; else if (ch === '}') {
                brace--;
                if (brace === 0) { j++; break; }
              }
            }
            const objText = s.slice(i, j);
            try {
              const obj = new Function(`return ${objText}`)();
              items.push(obj);
            } catch (e2) {
              const extract = (key) => {
                const re = new RegExp(`\\b${key}\\s*:\\s*("([\\s\\S]*?)"|'([\\s\\S]*?)')`, 'i');
                const m = objText.match(re);
                if (m) return (m[2] !== undefined ? m[2] : m[3]).replace(/\\r/g, '\r').replace(/\\n/g, '\n');
                return undefined;
              };
              const recovered = {
                id: extract('id') || undefined,
                ti: extract('ti') || extract('titulo') || undefined,
                le: extract('le') || extract('Letra') || extract('letra') || '',
                autor: extract('autor') || undefined,
                tono: extract('tono') || undefined,
                categoria: extract('categoria') || undefined,
              };
              items.push(recovered);
            }
            i = j;
          } else {
            i++;
          }
        }
        parsed = items;
      } catch (finalErr) {
        console.warn(`No se pudo parsear completamente el himnario ${name}:`, fallbackErr, finalErr);
        return null;
      }
    }
  }

  if (!Array.isArray(parsed)) return null;

  const normalizedSongs = parsed.map((song, index) => {
    const lyrics = String(song.le || song.Letra || song.letra || song.Letras || '').replace(/\r/g, '');
    const estrofas = lyrics
      .split(/\n\s*\n/)
      .filter(Boolean)
      .map((texto, idx) => ({ tipo: `ESTROFA ${idx + 1}`, texto: texto.trim() }));

    const title = String(
      song.ti ?? song.titulo ?? song.title ?? song.nombre ?? song.name ?? ''
    ).trim();

    const author = String(
      song.autor ?? song.author ?? song.compositor ?? ''
    ).trim();

    const tone = String(
      song.tono ?? song.key ?? song.Key ?? ''
    ).trim();

    const category = String(
      song.categoria ?? song.estilo ?? song.style ?? song.tipo ?? 'Himnario'
    ).trim();

    return {
      id: `${name}::${song.id || index + 1}`,
      titulo: title || `Canción ${index + 1}`,
      ti: song.ti ?? song.titulo ?? title,
      autor: author,
      categoria: category,
      estilo: song.estilo ?? category,
      tono: tone,
      nota: tone,
      letra: lyrics,
      le: lyrics,
      songbook: name,
      source: 'imported',
      estrofas: estrofas.length > 0 ? estrofas : [{ tipo: 'Letra', texto: lyrics.trim() }],
    };
  });

  return { name, songs: normalizedSongs };
}

export async function loadSongbooks() {
  const glob = import.meta.glob('./data/himnarios/*.js', { query: '?raw', import: 'default' });
  const entries = [];
  for (const filePath of Object.keys(glob)) {
    const name = filePath.split('/').pop();
    if (SKIPPED_FILES.has(name)) continue;
    if (!name.toLowerCase().endsWith('.js')) continue;

    const rawImport = glob[filePath];
    const text = typeof rawImport === 'function' ? await rawImport() : rawImport;
    const parsed = parseSongbookText(text, filePath);
    if (parsed) entries.push({ ...parsed, esNativo: true });
    else {
      // Push an empty placeholder so UI shows the himnario name even if parsing failed
      const nm = name.replace(/\.js$/i, '');
      entries.push({ name: nm, songs: [], esNativo: true });
    }
  }

  return entries.sort((a, b) => a.name.localeCompare(b.name));
}
