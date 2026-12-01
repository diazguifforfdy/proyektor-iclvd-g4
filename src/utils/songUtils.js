// Utilidades de canciones, himnarios, normalización, deduplicación y catálogos base.

export const normalizarNombreHimnario = (name) =>
  String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Paleta de fondos sólidos (agrupada en la carpeta fija del sistema «Fondos Sólidos»)
export const FONDOS_SOLIDOS = [
  { nombre: 'Negro', color: '#000000' },
  { nombre: 'Azul Noche', color: '#0f172a' },
  { nombre: 'Pizarra', color: '#1e293b' },
  { nombre: 'Gris Carbón', color: '#1f2937' },
  { nombre: 'Violeta Profundo', color: '#4c1d95' },
  { nombre: 'Índigo', color: '#312e81' },
  { nombre: 'Azul Eléctrico', color: '#1e3a8a' },
  { nombre: 'Azul Cielo', color: '#0c4a6e' },
  { nombre: 'Verde Bosque', color: '#14532d' },
  { nombre: 'Verde Olivo', color: '#3f6212' },
  { nombre: 'Vino', color: '#7f1d1d' },
  { nombre: 'Marrón', color: '#451a03' },
  { nombre: 'Carbón Claro', color: '#334155' },
  { nombre: 'Blanco', color: '#f8fafc' },
];

export const FUENTES = [
  'Montserrat, sans-serif',
  'Inter, system-ui, sans-serif',
  'Segoe UI, system-ui, sans-serif',
  'Trebuchet MS, sans-serif',
  'Verdana, sans-serif',
  'Arial, sans-serif',
  'Impact, Haettenschweiler, sans-serif',
  'Georgia, serif',
  'Palatino Linotype, Book Antiqua, serif',
  'Garamond, Georgia, serif',
  'Times New Roman, serif',
  'Cambria, Georgia, serif',
  'Courier New, monospace',
];

export const TRANSICIONES_PROYECTOR = [
  { id: 'fade', label: 'Fundido suave', desc: 'Aparición elegante y serena' },
  { id: 'rise', label: 'Elevación editorial', desc: 'Sube suavemente con desvanecimiento' },
  { id: 'blur-in', label: 'Enfoque cinematográfico', desc: 'Se enfoca con claridad desde desenfoque sutil' },
  { id: 'slide', label: 'Deslizar discreto', desc: 'Movimiento corto hacia arriba' },
  { id: 'zoom', label: 'Zoom sutil', desc: 'Acercamiento ligero al proyectar' },
  { id: 'none', label: 'Instantánea', desc: 'Cambio inmediato sin animación' },
];

// Extrae el número inicial de un título de himno ("150.- por fe" -> 150)
export function extraerNumeroCancion(titulo) {
  const m = String(titulo || '').trim().match(/^(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

// Ordena canciones: las numeradas de menor a mayor, luego las no numeradas alfabéticamente
export function ordenarCanciones(list) {
  return [...(list || [])].sort((a, b) => {
    const na = extraerNumeroCancion(a.titulo);
    const nb = extraerNumeroCancion(b.titulo);
    if (na != null && nb != null) return na - nb;
    if (na != null) return -1;
    if (nb != null) return 1;
    return String(a.titulo || '').localeCompare(String(b.titulo || ''));
  });
}

// Normaliza para búsqueda: minúsculas, sin acentos, maneja caracteres tipográficos
// (comillas inglesas/latinas, tildes invertidas), espacios no rompibles y saltos de línea.
export function normalizarBusqueda(t) {
  return String(t || '')
    .replace(/\r\n?/g, ' ')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201c\u201d\u00ab\u00bb\u00bf\u00a1]/g, ' ')
    .replace(/[\u00a0\u1680\u180e\u2000-\u200b\u202f\u205f\u3000\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Extrae la letra completa de una canción (estrofas unidas o letra/le/texto)
export function extraerLetraCancion(s) {
  if (Array.isArray(s.estrofas)) {
    return s.estrofas
      .map((e) => {
        if (e == null) return '';
        if (typeof e === 'string') return e;
        return String(e.texto || e.letra || e.titulo || '');
      })
      .join('\n');
  }
  return String(s.letra || s.le || s.texto || '');
}

// Extrae las estrofas de una canción (array de textos limpios)
export function extraerEstrofasDeCancion(s) {
  if (!s || typeof s !== 'object') return [];
  const deArray = Array.isArray(s.estrofas)
    ? s.estrofas
        .map((e) => {
          if (e == null) return '';
          if (typeof e === 'string') return e.trim();
          return String(e.texto || e.letra || e.titulo || '').trim();
        })
        .filter(Boolean)
    : [];
  if (deArray.length > 0) return deArray;
  const directLyrics = s.letra ?? s.le ?? s.Letra ?? s.texto ?? s.lyrics ?? s.letraOriginal;
  const letra = typeof directLyrics === 'string' ? directLyrics.trim() : '';
  return letra.split(/\n\s*\n/).map((st) => st.trim()).filter(Boolean);
}

// Extrae estrofas con su etiqueta de sección ({ tipo, texto }) para Stage Display y navegación V1/C/V2/B
export function extraerEstrofasDetalladas(s) {
  if (!s || typeof s !== 'object') return [];
  if (Array.isArray(s.estrofas) && s.estrofas.length > 0) {
    const out = [];
    s.estrofas.forEach((e, idx) => {
      if (e == null) return;
      if (typeof e === 'string') {
        const t = e.trim();
        if (t) out.push({ tipo: `ESTROFA ${idx + 1}`, texto: t });
      } else {
        const t = String(e.texto || e.letra || e.titulo || '').trim();
        if (t) out.push({ tipo: String(e.tipo || `ESTROFA ${idx + 1}`).trim(), texto: t });
      }
    });
    if (out.length > 0) return out;
  }
  const directLyrics = s.letra ?? s.le ?? s.Letra ?? s.texto ?? s.lyrics ?? s.letraOriginal;
  const letra = typeof directLyrics === 'string' ? directLyrics.trim() : '';
  return letra
    .split(/\n\s*\n/)
    .map((block, idx) => {
      const lines = block.trim().split('\n');
      const first = lines[0]?.trim() || '';
      // Detecta encabezados explícitos como "CORO:", "PUENTE:", "V1:", "[CORO]"
      const headerMatch = first.match(/^\[?(INTRO|VERSO\s*\d*|ESTROFA\s*\d*|V\d+|CORO|PRE-?CORO|PUENTE|BRIDGE|FINAL|OUTRO)\]?:?$/i);
      if (headerMatch && lines.length > 1) {
        return {
          tipo: headerMatch[1].toUpperCase(),
          texto: lines.slice(1).join('\n').trim(),
        };
      }
      return { tipo: `ESTROFA ${idx + 1}`, texto: block.trim() };
    })
    .filter((st) => st.texto);
}

// Etiqueta y color del badge de tipo en la Lista de Culto / Plan de Servicio
export function tipoLabelLista(tipo) {
  if (tipo === 'alabanza') return 'Alabanza';
  if (tipo === 'biblia') return 'Biblia';
  if (tipo === 'mensaje') return 'Mensaje';
  if (tipo === 'evento') return 'Segmento';
  return 'Ítem';
}

export function tipoBadgeClassLista(tipo) {
  if (tipo === 'alabanza') return 'bg-blue-500/20 text-blue-300';
  if (tipo === 'biblia') return 'bg-emerald-500/20 text-emerald-300';
  if (tipo === 'mensaje') return 'bg-violet-500/20 text-violet-300';
  if (tipo === 'evento') return 'bg-amber-500/20 text-amber-300';
  return 'bg-zinc-700/40 text-zinc-300';
}

// Normalización profunda de título: elimina prefijo numérico y puntuación
export function normalizarTituloProfundo(t) {
  return String(t || '')
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^\s*#?\s*\d+\s*[.\-–—:)]*\s*/, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// Normalización profunda de letra
export function normalizarLetraProfundo(t) {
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

// Firma estable y única de una canción (título normalizado + letra normalizada).
export function songSignature(s) {
  const titulo = normalizarTituloProfundo(s.titulo || s.ti || '');
  const letra = normalizarLetraProfundo(extraerLetraCancion(s));
  return `${titulo}::${letra}`;
}

export const ESTILO_A_GENERO = {
  '0': 'Himno',
  '1': 'Adoración',
  '2': 'Alabanza',
  '3': 'Jóvenes',
};

export function generoDeCancion(song) {
  if (!song) return '';
  const cat = song.categoria ?? song.genero ?? song.categoriaMusical ?? '';
  const texto = String(cat).trim();
  if (texto && !/^\d+$/.test(texto)) return texto;
  const e = song.estilo;
  if (e != null && e !== '') {
    return ESTILO_A_GENERO[String(e).trim()] || '';
  }
  return '';
}

export function similitudLetra(aNorm, bNorm) {
  const wa = new Set(String(aNorm || '').split(' ').filter(Boolean));
  const wb = new Set(String(bNorm || '').split(' ').filter(Boolean));
  if (wa.size === 0 || wb.size === 0) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / (wa.size + wb.size - inter);
}

export function deduplicarCanciones(list) {
  const items = (list || []).map((s) => ({
    ...s,
    _tituloProf: normalizarTituloProfundo(s.titulo || s.ti || ''),
    _letraProf: normalizarLetraProfundo(extraerLetraCancion(s)),
  }));

  const porTitulo = new Map();
  for (const s of items) {
    const t = s._tituloProf || '__sin_titulo__';
    if (!porTitulo.has(t)) porTitulo.set(t, []);
    porTitulo.get(t).push(s);
  }

  const maestros = [];
  for (const [, grupo] of porTitulo) {
    const unicos = [];
    for (const s of grupo) {
      if (!unicos.some((m) => similitudLetra(m._letraProf, s._letraProf) >= 0.85)) {
        unicos.push(s);
      }
    }
    maestros.push(...unicos);
  }

  const porFirma = new Map();
  for (const s of maestros) {
    const f = s._letraProf.slice(0, 60);
    if (!porFirma.has(f)) porFirma.set(f, []);
    porFirma.get(f).push(s);
  }

  const eliminados = new Set();
  for (const [, grupo] of porFirma) {
    for (let i = 0; i < grupo.length; i++) {
      const a = grupo[i];
      if (eliminados.has(a)) continue;
      for (let j = i + 1; j < grupo.length; j++) {
        const b = grupo[j];
        if (eliminados.has(b)) continue;
        if (similitudLetra(a._letraProf, b._letraProf) >= 0.85) eliminados.add(b);
      }
    }
  }

  return maestros
    .filter((s) => !eliminados.has(s))
    .map(({ _tituloProf, _letraProf, ...resto }) => resto);
}
