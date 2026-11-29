import { Routes, Route } from 'react-router-dom';
import { useStore, extractProjectorPayload } from './store';
import React, { useState, useEffect, useMemo, useRef } from 'react';
// Biblia (RVR1960) en src/data/biblia/
import bibliaDataRaw from './data/biblia/RVR1960 - Spanish.json';

const bibleBookOrder = [
  'Génesis','Éxodo','Levítico','Números','Deuteronomio',
  'Josué','Jueces','Rut','1 Samuel','2 Samuel','1 Reyes','2 Reyes','1 Crónicas','2 Crónicas',
  'Esdras','Nehemías','Ester','Job','Salmos','Proverbios','Eclesiastés','Cantares','Isaías','Jeremías','Lamentaciones',
  'Ezequiel','Daniel','Oseas','Joel','Amós','Abdías','Jonás','Miqueas','Nahúm','Habacuc','Sofonías','Hageo','Zacarías','Malaquías',
  'Mateo','Marcos','Lucas','Juan','Hechos','Romanos','1 Corintios','2 Corintios','Gálatas','Efesios','Filipenses','Colosenses',
  '1 Tesalonicenses','2 Tesalonicenses','1 Timoteo','2 Timoteo','Tito','Filemón','Hebreos','Santiago','1 Pedro','2 Pedro','1 Juan','2 Juan','3 Juan','Judas','Apocalipsis'
];
const ntBooks = new Set([
  'Mateo','Marcos','Lucas','Juan','Hechos','Romanos','1 Corintios','2 Corintios','Gálatas','Efesios','Filipenses','Colosenses',
  '1 Tesalonicenses','2 Tesalonicenses','1 Timoteo','2 Timoteo','Tito','Filemón','Hebreos','Santiago','1 Pedro','2 Pedro','1 Juan','2 Juan','3 Juan','Judas','Apocalipsis'
]);

// Normalización para asegurar que bibliaData sea un array con la forma esperada
const bibliaData = (() => {
  const raw = Array.isArray(bibliaDataRaw) ? bibliaDataRaw : (bibliaDataRaw?.default || bibliaDataRaw || {});
  // Si ya viene como arreglo con {book, chapters}, úsalo
  if (Array.isArray(raw) && raw.length > 0 && raw[0].book) {
    return [...raw].sort((a, b) => {
      const indexA = bibleBookOrder.indexOf(a.book);
      const indexB = bibleBookOrder.indexOf(b.book);
      if (indexA === -1 || indexB === -1) return a.book.localeCompare(b.book);
      return indexA - indexB;
    });
  }

  // Si es un objeto con libros como claves, convertir a array estructurado.
  // Normaliza nombres ("S. Mateo" -> "Mateo") y descarta claves que no sean libros
  // canónicos (ej. "lang", "version", "info"), garantizando exactamente 66 libros.
  if (raw && typeof raw === 'object') {
    const normalizarLibro = (name) => String(name || '').replace(/^S\.\s*/i, '').trim();
    return Object.keys(raw)
      .map((bookName) => ({ original: bookName, nombre: normalizarLibro(bookName) }))
      .filter((b) => bibleBookOrder.includes(b.nombre))
      .map((b) => {
        const chaptersObj = raw[b.original] || {};
        const chapters = Object.keys(chaptersObj)
          .map((chNum) => {
            const versesObj = chaptersObj[chNum] || {};
            const verseKeys = Object.keys(versesObj).sort((a, b) => Number(a) - Number(b));
            const verses = verseKeys.map((k) => versesObj[k]);
            return { chapter: Number(chNum), verses };
          })
          .sort((a, b) => a.chapter - b.chapter);
        return { book: b.nombre, chapters };
      })
      .sort((a, b) => {
        const indexA = bibleBookOrder.indexOf(a.book);
        const indexB = bibleBookOrder.indexOf(b.book);
        return indexA - indexB;
      });
  }

  return [];
})();

import { 
  Search, Music, Image, MonitorOff, Type, Settings, Play, 
  Layers, Eye, EyeOff, Moon, Zap, Volume2, Palette, BookOpen, Heart, 
  RotateCcw, Pencil, Trash2, Plus, X, ChevronRight, ListMusic, FileText, Sliders,
  ListPlus, ChevronUp, ChevronDown, Megaphone, ExternalLink, QrCode, Monitor, FolderOpen,
  Languages, Upload, Sparkles
} from 'lucide-react';
import { buildSongsIndex } from './search';
import { buildBibleIndex, suggestBible } from './searchBible';
import { loadSongbooks } from './songbooks';
import imagesMetadata from '../assets/images/images.json';
import MensajesView from './modules/mensajes/MensajesView';
import ProyectorView, { PROJECTOR_BROADCAST_CHANNEL } from './components/ProyectorView';
import AmbientBackground, { AMBIENT_PRESETS } from './components/AmbientBackground';
import LiveAudioAssistant from './modules/asistente/LiveAudioAssistant';
import {
  initOfflineEnglishBible,
  fetchEnglishChapter,
  getEnglishBookName,
  getEnglishVerseSync,
  getEnglishVerseAsync,
  hasFullOfflineEnglishBible,
  setOfflineEnglishBible,
} from './modules/biblia/bilingualBible';

// Enlace de donación/soporte (reemplazar por la pasarela real de PayPal)
const PAYPAL_URL = 'https://www.paypal.com/donate/?hosted_button_id=REEMPLAZAR_AQUI';

// Abre un enlace externo en el navegador del sistema (Electron) o en una pestaña nueva (web)
function abrirEnlaceExterno(url) {
  if (typeof window !== 'undefined' && window.electronAPI?.openExternal) {
    window.electronAPI.openExternal(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

// Consola de Servicio: cintillo de alertas en vivo + títulos/notas de predicación
function ConsolaAlertas() {
  const { alertaEmergencia, setAlertaEmergencia, enviarTexto, velocidadCintillo, setEstado } = useStore();
  const alerta = alertaEmergencia || { visible: false, texto: '' };
  const [cintilloTexto, setCintilloTexto] = useState('');
  const [tituloSermon, setTituloSermon] = useState('');
  const [subtituloSermon, setSubtituloSermon] = useState('');
  const [notas, setNotas] = useState([]);
  const [nuevaNota, setNuevaNota] = useState('');

  const chips = ['Vehículo mal estacionado', 'Apagar luces de vehículo', 'Padres pasar a cunas', 'Reunión de directiva al terminar'];

  const agregarNota = () => {
    const n = nuevaNota.trim();
    if (!n) return;
    setNotas((prev) => [...prev, n]);
    setNuevaNota('');
  };

  return (
    <div className="space-y-6">
      {/* SECCIÓN 1: Cintillo rápido en vivo */}
      <div className="bg-zinc-800/40 border border-zinc-800 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2"><Megaphone size={16} className="text-amber-400" /> Cintillo rápido en vivo</h3>
        <input
          value={cintilloTexto}
          onChange={(e) => setCintilloTexto(e.target.value)}
          placeholder="Escribe el aviso de emergencia..."
          className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
        />
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c} onClick={() => setCintilloTexto(c)} className="px-3 py-1.5 rounded-full bg-zinc-800/70 border border-zinc-700 text-xs text-zinc-300 hover:bg-zinc-700 hover:text-white transition">{c}</button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-xs text-zinc-400">
          <span className="font-semibold text-zinc-300">Completar recorrido en: {velocidadCintillo ?? 25}s</span>
          <input type="range" min={10} max={60} step={5} value={velocidadCintillo ?? 25} onChange={(e) => setEstado({ velocidadCintillo: Number(e.target.value) })} className="w-40 accent-amber-500" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setAlertaEmergencia({ visible: true, texto: cintilloTexto })} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold transition">
            {alerta.visible ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                EN PANTALLA
              </>
            ) : (
              'Proyectar Cintillo'
            )}
          </button>
          <button onClick={() => setAlertaEmergencia({ visible: false, texto: '' })} className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm font-semibold transition">Ocultar Cintillo</button>
        </div>
        {alerta.visible && (
          <p className="text-xs text-amber-300">Cintillo activo: «{alerta.texto}»</p>
        )}
      </div>

      {/* SECCIÓN 2: Títulos y temas de predicación */}
      <div className="bg-zinc-800/40 border border-zinc-800 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2"><Type size={16} className="text-blue-400" /> Títulos y temas de predicación</h3>
        <input
          value={tituloSermon}
          onChange={(e) => setTituloSermon(e.target.value)}
          placeholder="Título del sermón..."
          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
        />
        <input
          value={subtituloSermon}
          onChange={(e) => setSubtituloSermon(e.target.value)}
          placeholder="Subtítulo / Predicador..."
          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
        />
        <button onClick={() => enviarTexto(tituloSermon, subtituloSermon)} className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition">Proyectar Título</button>

        <div className="border-t border-zinc-800 pt-4 space-y-2">
          <div className="flex gap-2">
            <input
              value={nuevaNota}
              onChange={(e) => setNuevaNota(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') agregarNota(); }}
              placeholder="Añadir punto o nota rápida..."
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
            />
            <button onClick={agregarNota} className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-semibold transition">+</button>
          </div>
          {notas.length === 0 ? (
            <p className="text-xs text-zinc-500 italic">Sin notas. Añade puntos rápidos del mensaje.</p>
          ) : (
            notas.map((n, i) => (
              <div key={i} className="flex items-center gap-2 bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2">
                <span className="text-xs text-zinc-400 font-bold w-4 shrink-0">{i + 1}</span>
                <span className="flex-1 min-w-0 text-sm text-zinc-200 truncate">{n}</span>
                <button onClick={() => enviarTexto(n)} className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-blue-600 text-xs font-semibold text-zinc-300 hover:text-white transition shrink-0">Proyectar</button>
                <button onClick={() => setNotas(notas.filter((_, j) => j !== i))} className="text-zinc-500 hover:text-red-400 shrink-0"><Trash2 size={14} /></button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

const isBrowser = typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

// Fuente de verdad de persistencia:
//  - Electron: archivos en disco (assets/songs/songs.json) vía IPC.
//  - Navegador (sin Electron): localStorage como fallback.
const loadPersistedSongs = async () => {
  if (typeof window !== 'undefined' && window.electronAPI?.listSongs) {
    try {
      const data = await window.electronAPI.listSongs();
      return {
        songs: Array.isArray(data?.songs) ? data.songs : [],
        songbooks: Array.isArray(data?.songbooks) ? data.songbooks : [],
        deleted: Array.isArray(data?.deleted) ? data.deleted : [],
        hidden: Array.isArray(data?.hidden) ? data.hidden : [],
      };
    } catch (err) {
      console.warn('Error leyendo canciones desde disco:', err);
    }
  }
  if (!isBrowser) return { songs: [], songbooks: [], deleted: [], hidden: [] };
  try {
    const saved = window.localStorage.getItem('iclvd_saved_songs');
    if (!saved) return { songs: [], songbooks: [], deleted: [], hidden: [] };
    const parsed = JSON.parse(saved);
    return {
      songs: Array.isArray(parsed?.songs) ? parsed.songs : [],
      songbooks: Array.isArray(parsed?.songbooks) ? parsed.songbooks : [],
      deleted: Array.isArray(parsed?.deleted) ? parsed.deleted : [],
      hidden: Array.isArray(parsed?.hidden) ? parsed.hidden : [],
    };
  } catch (err) {
    console.warn('Error leyendo datos locales:', err);
    return { songs: [], songbooks: [], deleted: [], hidden: [] };
  }
};

const persistSongs = (songs, songbooks, deleted = [], hidden = []) => {
  // Solo persistir contenido del usuario:
  //  - canciones locales (array `songs`)
  //  - himnarios creados por el usuario (vacío o con canciones)
  //  - canciones añadidas/editadas por el usuario dentro de un himnario (source !== 'imported')
  const userSongbooks = (songbooks || [])
    .filter(book => !book.esNativo || !!book.userCreated) // nunca persistir himnarios nativos
    .map(book => ({
      name: book.name,
      userCreated: !!book.userCreated,
      songs: (book.songs || []).filter(s => s.source !== 'imported'),
    }))
    .filter(book => book.userCreated || book.songs.length > 0);

  const payload = {
    songs: songs || [],
    songbooks: userSongbooks,
    deleted: Array.isArray(deleted) ? deleted : [],
    hidden: Array.isArray(hidden) ? hidden : [],
  };

  // Electron: persistir en disco vía IPC (fire-and-forget)
  if (typeof window !== 'undefined' && window.electronAPI?.saveSongs) {
    window.electronAPI.saveSongs(payload).catch((err) =>
      console.warn('Error guardando canciones en disco:', err)
    );
    return;
  }
  if (!isBrowser) return;
  try {
    window.localStorage.setItem('iclvd_saved_songs', JSON.stringify(payload));
  } catch (err) {
    console.warn('Error guardando datos locales:', err);
  }
};

const loadImagesAsync = async () => {
  // Electron: leer imágenes desde disco vía IPC
  if (typeof window !== 'undefined' && window.electronAPI?.listImages) {
    try {
      const fromDisk = await window.electronAPI.listImages();
      if (Array.isArray(fromDisk) && fromDisk.length > 0) return fromDisk;
    } catch (err) {
      console.warn('Error leyendo imágenes desde disco:', err);
    }
  }
  // Fallback navegador: imágenes estáticas + localStorage
  const base = Array.isArray(imagesMetadata) ? imagesMetadata : [];
  if (isBrowser) {
    try {
      const saved = window.localStorage.getItem('iclvd_images_list');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return [...base, ...parsed];
      }
    } catch (err) {
      console.warn('Error leyendo imágenes locales:', err);
    }
  }
  return base;
};

const normalizeText = (text) => 
  text ? text.toString().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";

// Normaliza el nombre de un himnario para usarlo como llave única
// (minúsculas, sin acentos y con espacios colapsados).
const normalizarNombreHimnario = (name) =>
  String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Paleta de fondos sólidos (agrupada en la carpeta fija del sistema «Fondos Sólidos»)
const FONDOS_SOLIDOS = [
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

// Extrae el número inicial de un título de himno ("150.- por fe" -> 150)
function extraerNumeroCancion(titulo) {
  const m = String(titulo || '').trim().match(/^(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

// Ordena canciones: las numeradas de menor a mayor, luego las no numeradas alfabéticamente
function ordenarCanciones(list) {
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
function normalizarBusqueda(t) {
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
function extraerLetraCancion(s) {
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

// Extrae las estrofas de una canción (array de estrofas o letra dividida por párrafos)
function extraerEstrofasDeCancion(s) {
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

// Etiqueta y color del badge de tipo en la Lista de Culto
function tipoLabelLista(tipo) {
  if (tipo === 'alabanza') return 'Alabanza';
  if (tipo === 'biblia') return 'Biblia';
  if (tipo === 'mensaje') return 'Mensaje';
  return 'Ítem';
}
function tipoBadgeClassLista(tipo) {
  if (tipo === 'alabanza') return 'bg-blue-500/20 text-blue-300';
  if (tipo === 'biblia') return 'bg-emerald-500/20 text-emerald-300';
  if (tipo === 'mensaje') return 'bg-violet-500/20 text-violet-300';
  return 'bg-zinc-700/40 text-zinc-300';
}

// Normalización profunda de título: elimina prefijo numérico y puntuación
function normalizarTituloProfundo(t) {
  return String(t || '')
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^\s*#?\s*\d+\s*[.\-–—:)]*\s*/, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// Normalización profunda de letra: contempla comillas tipográficas, tildes
// invertidas, espacios no rompibles y saltos de línea de Windows/Mac.
function normalizarLetraProfundo(t) {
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
// Se usa para identificar canciones de forma segura al borrar y al persistir.
function songSignature(s) {
  const titulo = normalizarTituloProfundo(s.titulo || s.ti || '');
  const letra = normalizarLetraProfundo(extraerLetraCancion(s));
  return `${titulo}::${letra}`;
}

// Mapeo del código numérico de "estilo" (0/1/2/3) a un género musical legible.
// Ajustable si la fuente de datos cambia la semántica de estos códigos.
const ESTILO_A_GENERO = {
  '0': 'Himno',
  '1': 'Adoración',
  '2': 'Alabanza',
  '3': 'Jóvenes',
};

// Devuelve el género musical legible de una canción (texto), o '' si no tiene.
function generoDeCancion(song) {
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

// Similitud de Jaccard por palabras sobre letras ya normalizadas (0..1)
function similitudLetra(aNorm, bNorm) {
  const wa = new Set(String(aNorm || '').split(' ').filter(Boolean));
  const wb = new Set(String(bNorm || '').split(' ').filter(Boolean));
  if (wa.size === 0 || wb.size === 0) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / (wa.size + wb.size - inter);
}

// Elimina canciones duplicadas de forma profunda: mismo título + letra similar
// (>85%) o letra casi idéntica con distinto título. Conserva el primer registro.
function deduplicarCanciones(list) {
  const items = (list || []).map((s) => ({
    ...s,
    _tituloProf: normalizarTituloProfundo(s.titulo || s.ti || ''),
    _letraProf: normalizarLetraProfundo(extraerLetraCancion(s)),
  }));

  // 1) Deduplicación por título normalizado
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

  // 2) Deduplicación cruzada por firma de letra (distinto título, misma letra)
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

const FUENTES = [
  'Montserrat, sans-serif',
  'Inter, system-ui, sans-serif',
  'Arial, sans-serif',
  'Verdana, sans-serif',
  'Impact, sans-serif',
  'Georgia, serif',
  'Times New Roman, serif',
  'Courier New, monospace',
];

// Hook para redimensionar paneles arrastrando un divisor (splitter)
function useDragResize(initialWidth, minWidth) {
  const [width, setWidth] = useState(initialWidth);
  const startXRef = useRef(0);
  const startWidthRef = useRef(initialWidth);

  const onMouseDown = (e) => {
    e.preventDefault();
    startXRef.current = e.clientX;
    startWidthRef.current = width;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    const onMove = (ev) => {
      const delta = ev.clientX - startXRef.current;
      setWidth(Math.max(minWidth, Math.round(startWidthRef.current + delta)));
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  return [width, onMouseDown];
}

// Reloj de cabina aislado (memoizado): evita re-renderizar toda la vista cada segundo.
const Reloj = React.memo(function Reloj() {
  const formatear = () => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };
  const [reloj, setReloj] = useState(formatear);
  useEffect(() => {
    const id = setInterval(() => setReloj(formatear()), 1000);
    return () => clearInterval(id);
  }, []);
  return <div className="font-mono text-xs text-zinc-400 tabular-nums select-none">{reloj}</div>;
});

function Operador() {
  const {
    texto, titulo, textoSecundario, fondo, enviarTexto, setFondo, toggleBlackout, toggleText,
    isBlackout, showText, setEstado, fuente, negrita, autoSize, tamanoLetra, mayusculas,
    colorTexto, colorSombra, paddingSuperior, paddingLateral, strokeWidth, strokeColor,
    alineacionVertical, listaCulto, agregarAListaCulto, quitarDeListaCulto,
    moverItemListaCulto, vaciarListaCulto, alertaEmergencia, setAlertaEmergencia,
    iluminacion, modoImagen, mostrarPieFoto, pieFoto,
    modoBilingue, ambientePreset, transicion, mostrarBarraInferior,
  } = useStore();

  // ═══════════════════════════════════════════════════════════════════════
  // EFECTO: SINCRONIZAR ESTADO DEL PROYECTOR (Electron IPC + BroadcastChannel Web)
  // Funciona tanto en escritorio offline (Electron) como en navegador online.
  // ═══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    const api = window.electronAPI;
    let bc = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(PROJECTOR_BROADCAST_CHANNEL);
      } catch { /* ignore */ }
    }

    const sync = (state) => {
      const payload = extractProjectorPayload(state);
      if (api && typeof api.sendToProjector === 'function') {
        api.sendToProjector(payload);
      }
      if (bc) {
        try {
          bc.postMessage({ type: 'SYNC_STATE', payload });
        } catch { /* ignore */ }
      }
    };

    if (bc) {
      bc.onmessage = (ev) => {
        if (ev.data && ev.data.type === 'REQUEST_STATE') {
          sync(useStore.getState());
        }
      };
    }

    // Envía el estado inicial por si el proyector se monta después
    sync(useStore.getState());

    const unsubscribe = useStore.subscribe(sync);
    return () => {
      unsubscribe();
      if (bc) {
        try { bc.close(); } catch { /* ignore */ }
      }
    };
  }, []);

  // Multi-monitor y Biblia en inglés (offline/online)
  const [displays, setDisplays] = useState([]);
  const [selectedDisplayId, setSelectedDisplayId] = useState('');
  const [englishBibleReady, setEnglishBibleReady] = useState(false);
  const [englishChapterVerses, setEnglishChapterVerses] = useState([]);
  const [loadingEnglishChapter, setLoadingEnglishChapter] = useState(false);

  const cargarMonitores = async () => {
    try {
      if (window.electronAPI?.listDisplays) {
        const list = await window.electronAPI.listDisplays();
        if (Array.isArray(list)) {
          setDisplays(list);
          if (!selectedDisplayId) {
            const ext = list.find((d) => !d.isPrimary);
            if (ext) setSelectedDisplayId(String(ext.id));
          }
        }
      }
    } catch { /* ignore */ }
  };

  useEffect(() => {
    cargarMonitores();
    initOfflineEnglishBible().then((count) => {
      if (count >= 60 || hasFullOfflineEnglishBible()) setEnglishBibleReady(true);
    });
  }, []);
  
  // ═══════════════════════════════════════════════════════════════════════
  // SECCIÓN 1: ESTADOS DE INTERFAZ (UI)
  // ═══════════════════════════════════════════════════════════════════════
  const [activeTab, setActiveTab] = useState('canciones');
  const [searchCanciones, setSearchCanciones] = useState('');
  const [searchBiblia, setSearchBiblia] = useState('');
  const [imageSearchTerm, setImageSearchTerm] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState('estilos');
  const [mostrarDatosBancarios, setMostrarDatosBancarios] = useState(false);
  const [showHimnarioModal, setShowHimnarioModal] = useState(false);
  const [nuevoHimnarioNombre, setNuevoHimnarioNombre] = useState('');
  const [updateListo, setUpdateListo] = useState(false);
  const [updateDisponible, setUpdateDisponible] = useState(null);
  const [updateProgreso, setUpdateProgreso] = useState(null);
  const [versionApp, setVersionApp] = useState('');
  const [proyectorAbierto, setProyectorAbierto] = useState(false);
  const [showAlertaPopover, setShowAlertaPopover] = useState(false);
  const [alertaTextoInput, setAlertaTextoInput] = useState('');
  const alertaPopoverRef = useRef(null);

  // Aviso visual no bloqueante (toast) en cabina
  const [aviso, setAviso] = useState(null);
  const avisoTimer = useRef(null);
  const mostrarAviso = (msg) => {
    setAviso(msg);
    if (avisoTimer.current) clearTimeout(avisoTimer.current);
    avisoTimer.current = setTimeout(() => setAviso(null), 4500);
  };

  // Cierra el popover de alerta al hacer clic fuera o presionar Escape
  useEffect(() => {
    if (!showAlertaPopover) return;
    const cerrar = (e) => {
      if (alertaPopoverRef.current && !alertaPopoverRef.current.contains(e.target)) {
        setShowAlertaPopover(false);
      }
    };
    const onKey = (e) => { if (e.key === 'Escape') setShowAlertaPopover(false); };
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      document.removeEventListener('keydown', onKey);
    };
  }, [showAlertaPopover]);

  // Escucha los eventos del auto-updater (electron-updater)
  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    const offs = [];
    if (typeof api.onUpdaterAvailable === 'function') offs.push(api.onUpdaterAvailable((info) => setUpdateDisponible(info)));
    if (typeof api.onUpdaterProgress === 'function') offs.push(api.onUpdaterProgress((p) => setUpdateProgreso(p)));
    if (typeof api.onUpdaterDownloaded === 'function') offs.push(api.onUpdaterDownloaded(() => { setUpdateListo(true); setUpdateProgreso(null); setUpdateDisponible(null); }));
    if (typeof api.getVersion === 'function') api.getVersion().then((v) => setVersionApp(v || '')).catch(() => {});
    return () => offs.forEach((off) => { if (off) off(); });
  }, []);
  // Sincroniza el estado del botón "Proyector" con la ventana secundaria
  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    if (typeof api.getProjectorStatus === 'function') {
      api.getProjectorStatus().then((s) => setProyectorAbierto(!!(s && s.open))).catch(() => {});
    }
    let off = null;
    if (typeof api.onProjectorState === 'function') {
      off = api.onProjectorState((s) => setProyectorAbierto(!!(s && s.open)));
    }
    return () => { if (off) off(); };
  }, []);
  const [mensajesListWidth, onMensajesListResize] = useDragResize(400, 320);
  const [mensajesPanelWidth, onMensajesPanelResize] = useDragResize(380, 300);
  const [selectedTone, setSelectedTone] = useState('');
  const [selectedStyle, setSelectedStyle] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [debouncedSearchCanciones, setDebouncedSearchCanciones] = useState('');
  const [debouncedSearchBiblia, setDebouncedSearchBiblia] = useState('');
  const [imageCategoryFilter, setImageCategoryFilter] = useState('Todas');
  const [selectedImage, setSelectedImage] = useState(imagesMetadata?.[0] || null);
  const [imagesList, setImagesList] = useState([]);
  // Gestor de carpetas de multimedia (persistidas en localStorage)
  const [folders, setFolders] = useState(() => {
    if (isBrowser) {
      try {
        const saved = window.localStorage.getItem('iclvd_folders');
        const parsed = saved ? JSON.parse(saved) : [];
        if (Array.isArray(parsed)) return parsed;
      } catch (err) {}
    }
    return [];
  });
  const [nuevaCarpeta, setNuevaCarpeta] = useState('');
  const [editandoCarpeta, setEditandoCarpeta] = useState(null);
  const [renombreCarpeta, setRenombreCarpeta] = useState('');

  // ═══════════════════════════════════════════════════════════════════════
  // SECCIÓN 2: ESTADOS DE CONTENIDO - CANCIONES (SIN MOCK DATA)
  // ═══════════════════════════════════════════════════════════════════════
  const [songs, setSongs] = useState([]);                        // Canciones locales
  const [songbooks, setSongbooks] = useState([]);                // Himnarios cargados
  const [deletedSongs, setDeletedSongs] = useState([]);          // Firmas de canciones importadas eliminadas
  const [hiddenSongbooks, setHiddenSongbooks] = useState([]);    // Himnarios ocultos (eliminados)
  const [selectedSongbook, setSelectedSongbook] = useState('Todas');
  const [cancionSeleccionada, setCancionSeleccionada] = useState(null);
  const [visibleCount, setVisibleCount] = useState(80);
  const songsScrollRef = useRef(null);
  
  // Edición de canciones
  const [editingSongIndex, setEditingSongIndex] = useState(null);
  const [editingSongId, setEditingSongId] = useState(null);
  const [editingSongBook, setEditingSongBook] = useState('Local');

  // Cierra el modal de canción (crear/editar) con Escape
  useEffect(() => {
    if (!showForm && editingSongIndex === null) return;
    const onKey = (e) => { if (e.key === 'Escape') { setShowForm(false); setEditingSongIndex(null); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showForm, editingSongIndex]);
  const [formDestination, setFormDestination] = useState('Local');
  const [categories, setCategories] = useState(['Adoración', 'Avivamiento', 'Congregacional', 'Infantil', 'Otros']);
  const [selectedCategory, setSelectedCategory] = useState('Adoración');
  const [songTitle, setSongTitle] = useState('');
  const [songAuthor, setSongAuthor] = useState('');
  const [songLyrics, setSongLyrics] = useState('');
  const [songNote, setSongNote] = useState('');

  // ═══════════════════════════════════════════════════════════════════════
  // SECCIÓN 3: ESTADOS - BIBLIA
  // ═══════════════════════════════════════════════════════════════════════
  const [selectedBook, setSelectedBook] = useState((bibliaData.length > 0 ? bibliaData[0].book : ""));
  const [selectedChapter, setSelectedChapter] = useState(1);
  const [selectedVerse, setSelectedVerse] = useState(1);
  const [pendingVerse, setPendingVerse] = useState(null);

  // ═══════════════════════════════════════════════════════════════════════
  // HELPERS Y UTILIDADES
  // ═══════════════════════════════════════════════════════════════════════
  
  const highlightMatch = (text, query) => {
    if (!query) return text;
    try {
      const esc = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(esc, 'ig');
      return text.replace(re, match => `<mark class="bg-yellow-300 text-black rounded px-0.5">${match}</mark>`);
    } catch (e) {
      return text;
    }
  };

  // Importa imágenes desde el disco vía Electron IPC y las asigna a la carpeta activa
  const importImages = async () => {
    if (!window.electronAPI?.openImageDialog) return;
    try {
      const result = await window.electronAPI.openImageDialog();
      if (!Array.isArray(result) || result.length === 0) return;
      const carpeta = imageCategoryFilter && imageCategoryFilter !== 'Todas' && imageCategoryFilter !== '🎨 Fondos Sólidos'
        ? imageCategoryFilter
        : 'Papelería';
      // Solo las entradas recién importadas reciben la carpeta activa
      const prevFilenames = new Set((imagesList || []).map(p => p.filename));
      const updated = result.map(img =>
        prevFilenames.has(img.filename) ? img : { ...img, category: carpeta }
      );
      await window.electronAPI.updateImageMetadata?.(updated);
      setImagesList(updated);
      const nuevos = updated.filter(img => !prevFilenames.has(img.filename));
      if (nuevos.length > 0) setSelectedImage(nuevos[0]);
    } catch (err) {
      console.error('Error importando imágenes:', err);
    }
  };

  // Construye la URL del protocolo seguro para una imagen
  const imageUrl = (img) => (img ? `iclvd-img://local/${encodeURIComponent(img.filename)}` : '');

  // Nombre limpio del archivo (sin el prefijo numérico de timestamp, ej. '1792949056_')
  const cleanImageName = (filename) => {
    const name = String(filename || '');
    return name.replace(/^\d+[-_]\s*/, '') || name;
  };

  // Usa la imagen como fondo de la letra (con velo oscuro para legibilidad)
  const useImageAsBackground = (img) => {
    const url = imageUrl(img);
    if (!url) return;
    setFondo(`linear-gradient(rgba(0, 0, 0, 0.55), rgba(0, 0, 0, 0.55)), url('${url}')`);
    useStore.setState({ pieFoto: img.filename || '' });
  };

  // Proyecta solo la imagen: limpia el texto activo y restaura el brillo al 100%
  const projectImageOnly = (img) => {
    const url = imageUrl(img);
    if (!url) return;
    useStore.setState({ fondo: `url('${url}')`, texto: '', titulo: '', showText: false, isBlackout: false, iluminacion: 100, pieFoto: img.filename || '' });
  };

  // ═══════════════════════════════════════════════════════════════════════
  // GESTOR DE CARPETAS Y MULTIMEDIA
  // ═══════════════════════════════════════════════════════════════════════
  const crearCarpeta = () => {
    const nombre = nuevaCarpeta.trim();
    if (!nombre) return;
    if ((folders || []).includes(nombre) || nombre === 'Todas' || nombre === '🎨 Fondos Sólidos') return;
    setFolders(prev => [...prev, nombre]);
    setNuevaCarpeta('');
    setImageCategoryFilter(nombre);
  };

  const eliminarCarpeta = (nombre) => {
    if (!window.confirm(`¿Eliminar la carpeta «${nombre}»? Los archivos quedarán sin carpeta.`)) return;
    setFolders(prev => prev.filter(f => f !== nombre));
    setImagesList(prev => prev.map(img => img.category === nombre ? { ...img, category: 'Papelería' } : img));
    if (imageCategoryFilter === nombre) setImageCategoryFilter('Todas');
  };

  const confirmarRenombrarCarpeta = () => {
    const nuevo = renombreCarpeta.trim();
    if (editandoCarpeta && nuevo && nuevo !== editandoCarpeta) {
      setFolders(prev => prev.map(f => f === editandoCarpeta ? nuevo : f));
      setImagesList(prev => prev.map(img => img.category === editandoCarpeta ? { ...img, category: nuevo } : img));
      if (imageCategoryFilter === editandoCarpeta) setImageCategoryFilter(nuevo);
    }
    setEditandoCarpeta(null);
    setRenombreCarpeta('');
  };

  const eliminarImagen = async (img) => {
    if (!window.confirm(`¿Eliminar «${img.filename}» de la carpeta?`)) return;
    if (window.electronAPI?.deleteImage) {
      try {
        const next = await window.electronAPI.deleteImage(img.filename);
        if (Array.isArray(next)) {
          setImagesList(next);
        } else {
          setImagesList(prev => prev.filter(p => p.filename !== img.filename));
        }
      } catch (err) {
        console.error('Error eliminando imagen:', err);
        setImagesList(prev => prev.filter(p => p.filename !== img.filename));
      }
    } else {
      setImagesList(prev => prev.filter(p => p.filename !== img.filename));
    }
    if (selectedImage?.filename === img.filename) setSelectedImage(null);
  };

  // Fondos sólidos: aplicar como fondo de letra o proyectar a pantalla completa
  const usarColorFondo = (c) => { setFondo(c.color); useStore.setState({ pieFoto: '' }); };
  const proyectarColor = (c) => useStore.setState({ fondo: c.color, showText: false, isBlackout: false, pieFoto: '' });

  // Persistencia de carpetas del usuario (localStorage + disco vía IPC)
  useEffect(() => {
    if (isBrowser) {
      try { window.localStorage.setItem('iclvd_folders', JSON.stringify(folders)); } catch (err) {}
    }
    if (window.electronAPI?.saveFolders) {
      window.electronAPI.saveFolders(folders).catch(() => {});
    }
  }, [folders]);

  // Carga las carpetas persistidas en disco (Electron) y las combina con las locales
  useEffect(() => {
    const api = window.electronAPI;
    if (!api || typeof api.listFolders !== 'function') return;
    api.listFolders().then((list) => {
      if (Array.isArray(list) && list.length) {
        setFolders(prev => Array.from(new Set([...(prev || []), ...list])));
      }
    }).catch(() => {});
  }, []);

  // ═══════════════════════════════════════════════════════════════════════
  // EFECTO: CARGA INICIAL (Ejecuta una sola vez)
  // ═══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    async function initData() {
      try {
        // 1. Cargar datos persistidos del usuario
        const saved = await loadPersistedSongs();
        const persistedSongs = Array.isArray(saved?.songs) ? saved.songs : [];
        const persistedSongbooks = Array.isArray(saved?.songbooks) ? saved.songbooks : [];
        const deletedSigs = new Set(Array.isArray(saved?.deleted) ? saved.deleted : []);
        const hiddenBooks = new Set(Array.isArray(saved?.hidden) ? saved.hidden : []);
        setDeletedSongs(Array.from(deletedSigs));
        setHiddenSongbooks(Array.from(hiddenBooks));

        // 2. Cargar cancioneros desde archivos .js en src/
        let importedSongbooks = [];
        try { 
          importedSongbooks = await loadSongbooks() || []; 
          console.log('✓ Cancioneros cargados:', importedSongbooks.map(b => `${b.name} (${(b.songs||[]).length} canciones)`));
        } catch (e) { 
          console.warn('⚠️ Error cargando cancioneros:', e); 
        }

        // 3. Combinar himnarios nativos (integrados) con himnarios/canciones del usuario.
        //    La llave única es el nombre normalizado (minúsculas + espacios colapsados)
        //    para evitar duplicados entre "Himnario Fe y Alabanza" y sus variantes.
        const hiddenKeys = new Set(Array.from(hiddenBooks).map(normalizarNombreHimnario));
        const mergedSongbooksMap = new Map();
        importedSongbooks.forEach(book => {
          const key = normalizarNombreHimnario(book.name);
          if (hiddenKeys.has(key)) return; // himnario nativo oculto por el usuario
          const songs = (book.songs || []).filter(s => !deletedSigs.has(songSignature(s)));
          mergedSongbooksMap.set(key, { ...book, name: book.name, esNativo: true, songs });
        });
        persistedSongbooks.forEach(book => {
          const key = normalizarNombreHimnario(book.name);
          const userSongs = (book.songs || []).filter(s => !deletedSigs.has(songSignature(s)));
          if (mergedSongbooksMap.has(key)) {
            const existing = mergedSongbooksMap.get(key);
            existing.userCreated = existing.userCreated || !!book.userCreated;
            const userIds = new Set(userSongs.map(s => s.id));
            const remainingImported = (existing.songs || []).filter(s => !userIds.has(s.id));
            existing.songs = [...userSongs, ...remainingImported];
          } else {
            mergedSongbooksMap.set(key, { name: book.name, songs: userSongs, userCreated: !!book.userCreated });
          }
        });
        const mergedSongbooks = Array.from(mergedSongbooksMap.values()).sort((a, b) => a.name.localeCompare(b.name));

        // 4. Actualizar estado (filtrando canciones locales eliminadas por firma)
        const filteredPersistedSongs = persistedSongs.filter(s => !deletedSigs.has(songSignature(s)));
        setSongs(filteredPersistedSongs);
        setSongbooks(mergedSongbooks);

        console.log('✓ Estado de canciones:');
        console.log('  Locales:', filteredPersistedSongs.length);
        console.log('  Himnarios:', mergedSongbooks.length);
        console.log('  Total canciones:', mergedSongbooks.reduce((sum, b) => sum + (b.songs||[]).length, 0));

        // 5. Seleccionar primera canción
        if (filteredPersistedSongs.length > 0) {
          setCancionSeleccionada(filteredPersistedSongs[0]);
        } else if (mergedSongbooks[0]?.songs?.length > 0) {
          setCancionSeleccionada(mergedSongbooks[0].songs[0]);
        }

        // 6. Cargar imágenes (disco en Electron, localStorage en navegador)
        const loadedImages = await loadImagesAsync();
        setImagesList(loadedImages);
        if (loadedImages.length > 0) {
          setSelectedImage(prev => prev ?? loadedImages[0]);
        }
      } catch (err) {
        console.error('❌ Error al inicializar:', err);
      }
    }
    initData();
  }, []);

  // ═══════════════════════════════════════════════════════════════════════
  // EFECTO: Debounce de búsqueda
  // ═══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedSearchCanciones(searchCanciones), 180);
    return () => clearTimeout(handler);
  }, [searchCanciones]);

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedSearchBiblia(searchBiblia), 180);
    return () => clearTimeout(handler);
  }, [searchBiblia]);

  // ═══════════════════════════════════════════════════════════════════════
  // EFECTO: Reset versículos
  // ═══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (pendingVerse != null) {
      setSelectedVerse(pendingVerse);
      setPendingVerse(null);
    } else {
      setSelectedVerse(1);
    }
  }, [selectedBook, selectedChapter]);


  // ═══════════════════════════════════════════════════════════════════════
  // LÓGICA DERIVADA: allSongs (TODAS las canciones disponibles)
  // ═══════════════════════════════════════════════════════════════════════
  const allSongs = useMemo(() => {
    if (selectedSongbook === 'Todas') {
      return deduplicarCanciones([
        ...(songs || []),
        ...((songbooks || []).flatMap(book => book.songs || []))
      ]);
    }
    if (selectedSongbook === 'Local') {
      return songs || [];
    }
    const selected = (songbooks || []).find(book => book.name === selectedSongbook);
    return selected ? deduplicarCanciones(selected.songs || []) : [];
  }, [songs, songbooks, selectedSongbook]);

  // ═══════════════════════════════════════════════════════════════════════
  // LÓGICA DERIVADA: Opciones de filtros (dinámicas)
  // ═══════════════════════════════════════════════════════════════════════
  const toneOptions = useMemo(() => {
    const setT = new Set();
    (allSongs || []).forEach(s => { if (s.tono) setT.add(s.tono); });
    return Array.from(setT).sort();
  }, [allSongs]);

  const styleOptions = useMemo(() => {
    const setS = new Set();
    (allSongs || []).forEach(s => {
      const g = generoDeCancion(s);
      if (g) setS.add(g);
    });
    return Array.from(setS).sort();
  }, [allSongs]);

  // ═══════════════════════════════════════════════════════════════════════
  // LÓGICA DERIVADA: Letra de la canción seleccionada
  // ═══════════════════════════════════════════════════════════════════════
  const selectedSongLyrics = useMemo(() => {
    const active = cancionSeleccionada;
    if (!active) return '';

    // Intenta múltiples aliases de campos de letra
    const directLyrics = active.letra ?? active.le ?? active.Letra ?? active.texto ?? active.lyrics ?? active.letraOriginal;
    if (typeof directLyrics === 'string' && directLyrics.trim()) {
      return directLyrics.trim();
    }

    // Si hay estrofas parseadas, úsalas
    if (Array.isArray(active.estrofas) && active.estrofas.length > 0) {
      const stanzas = active.estrofas
        .map(item => typeof item === 'string' ? item.trim() : (typeof item.texto === 'string' ? item.texto.trim() : ''))
        .filter(Boolean);
      if (stanzas.length > 0) return stanzas.join('\n\n');
    }

    return '';
  }, [cancionSeleccionada]);

  // ═══════════════════════════════════════════════════════════════════════
  // LÓGICA DERIVADA: Estrofas divididas (para mostrar tarjetas)
  // ═══════════════════════════════════════════════════════════════════════
  const selectedSongStanzas = useMemo(() => {
    const active = cancionSeleccionada;
    const stanzasFromArray = Array.isArray(active?.estrofas)
      ? active.estrofas
          .map(item => typeof item === 'string' ? item.trim() : (typeof item.texto === 'string' ? item.texto.trim() : ''))
          .filter(Boolean)
      : [];

    if (stanzasFromArray.length > 0) return stanzasFromArray;

    // Fallback: dividir por doble salto de línea
    return (selectedSongLyrics || '')
      .split(/\n\s*\n/)
      .map(stanza => stanza.trim())
      .filter(Boolean);
  }, [selectedSongLyrics, cancionSeleccionada]);

  const currentChapterVerses = useMemo(() => {
    const book = bibliaData.find(b => b.book === selectedBook);
    const chapter = book?.chapters?.find(c => c.chapter === selectedChapter);
    return chapter?.verses || [];
  }, [selectedBook, selectedChapter]);

  // Carga automática del capítulo en inglés cuando el modo bilingüe está activo
  useEffect(() => {
    let cancelled = false;
    if (!modoBilingue || !selectedBook || !selectedChapter) {
      setEnglishChapterVerses([]);
      return;
    }
    setLoadingEnglishChapter(true);
    fetchEnglishChapter(selectedBook, selectedChapter)
      .then((verses) => {
        if (!cancelled) setEnglishChapterVerses(Array.isArray(verses) ? verses : []);
      })
      .finally(() => {
        if (!cancelled) setLoadingEnglishChapter(false);
      });
    return () => { cancelled = true; };
  }, [modoBilingue, selectedBook, selectedChapter, englishBibleReady]);

  // Proyecta un versículo (en español o bilingüe ES arriba / EN abajo)
  const proyectarVersiculo = async (book, chapter, verseNum, spanishText) => {
    const refEs = `${book} ${chapter}:${verseNum}`;
    if (!modoBilingue) {
      enviarTexto(spanishText, refEs, { etiquetaSeccion: 'BIBLIA' });
      return;
    }
    const enBook = getEnglishBookName(book);
    const refEn = `${enBook} ${chapter}:${verseNum}`;
    const enSync =
      (book === selectedBook && chapter === selectedChapter && englishChapterVerses[verseNum - 1]) ||
      getEnglishVerseSync(book, chapter, verseNum);

    if (enSync) {
      enviarTexto(spanishText, refEs, {
        textoSecundario: enSync,
        tituloSecundario: refEn,
        etiquetaSeccion: 'ES · EN',
      });
      return;
    }

    // Proyecta de inmediato en español y actualiza con la traducción en inglés apenas llegue
    enviarTexto(spanishText, refEs, { etiquetaSeccion: 'ES · EN' });
    const enAsync = await getEnglishVerseAsync(book, chapter, verseNum);
    if (enAsync) {
      enviarTexto(spanishText, refEs, {
        textoSecundario: enAsync,
        tituloSecundario: refEn,
        etiquetaSeccion: 'ES · EN',
      });
    }
  };

  const importarBibliaIngles = async () => {
    if (!window.electronAPI?.importEnglishBible) {
      mostrarAviso('La importación de Biblia offline requiere la app de escritorio.');
      return;
    }
    const res = await window.electronAPI.importEnglishBible();
    if (!res || res.canceled) return;
    if (res.error) {
      mostrarAviso(res.error);
      return;
    }
    const count = setOfflineEnglishBible(res.data);
    setEnglishBibleReady(count > 0);
    mostrarAviso(`Biblia en inglés cargada offline (${count} libros).`);
  };

  // ═══════════════════════════════════════════════════════════════════════
  // EFECTO: ATAJOS DE TECLADO GLOBALES EN VIVO (cabina)
  // No se activan mientras se escribe en inputs, textareas o selects.
  // ═══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    const handler = (e) => {
      const el = e.target;
      const tag = (el && el.tagName) || '';
      const esEditable =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
        (el && el.isContentEditable === true);
      if (esEditable) return; // no interferir al escribir
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const estrofas = activeTab === 'canciones' ? selectedSongStanzas : [];
      const indiceActivo = estrofas.indexOf(texto);

      switch (e.key) {
        case ' ':
        case 'ArrowDown': {
          if (activeTab === 'canciones' && estrofas.length > 0) {
            e.preventDefault();
            const siguiente = indiceActivo === -1 ? 0 : Math.min(indiceActivo + 1, estrofas.length - 1);
            if (siguiente !== indiceActivo) {
              enviarTexto(estrofas[siguiente], cancionSeleccionada?.titulo, { etiquetaSeccion: `Estrofa ${siguiente + 1}` });
            }
          } else if (activeTab === 'biblias' && currentChapterVerses.length > 0) {
            e.preventDefault();
            const nextV = Math.min(selectedVerse + 1, currentChapterVerses.length);
            setSelectedVerse(nextV);
            proyectarVersiculo(selectedBook, selectedChapter, nextV, currentChapterVerses[nextV - 1]);
          }
          break;
        }
        case 'ArrowUp': {
          if (activeTab === 'canciones' && estrofas.length > 0 && indiceActivo !== -1) {
            e.preventDefault();
            const anterior = Math.max(indiceActivo - 1, 0);
            if (anterior !== indiceActivo) {
              enviarTexto(estrofas[anterior], cancionSeleccionada?.titulo, { etiquetaSeccion: `Estrofa ${anterior + 1}` });
            }
          } else if (activeTab === 'biblias' && currentChapterVerses.length > 0) {
            e.preventDefault();
            const prevV = Math.max(selectedVerse - 1, 1);
            setSelectedVerse(prevV);
            proyectarVersiculo(selectedBook, selectedChapter, prevV, currentChapterVerses[prevV - 1]);
          }
          break;
        }
        case 'b':
        case 'B':
          toggleBlackout();
          break;
        case 'c':
        case 'C':
          toggleText();
          break;
        case 'Escape':
          if (texto || textoSecundario) setEstado({ texto: '', titulo: '', textoSecundario: '', tituloSecundario: '' });
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [activeTab, selectedSongStanzas, texto, textoSecundario, cancionSeleccionada, enviarTexto, toggleBlackout, toggleText, setEstado, selectedBook, selectedChapter, selectedVerse, currentChapterVerses, modoBilingue, englishChapterVerses]);

  // ═══════════════════════════════════════════════════════════════════════
  // LÓGICA DERIVADA: Biblia
  // ═══════════════════════════════════════════════════════════════════════
  const carpetas = useMemo(() => {
    const cats = new Set(['🎨 Fondos Sólidos', 'Papelería']);
    for (const f of (folders || [])) cats.add(f);
    for (const img of (imagesList || [])) if (img.category) cats.add(img.category);
    return ['Todas', ...Array.from(cats).sort()];
  }, [folders, imagesList]);

  const conteoPorCarpeta = useMemo(() => {
    const map = {};
    for (const img of (imagesList || [])) {
      const c = img.category || 'Papelería';
      map[c] = (map[c] || 0) + 1;
    }
    return map;
  }, [imagesList]);

  const filteredImages = useMemo(() => {
    let items = imagesList || [];
    if (imageCategoryFilter && imageCategoryFilter !== 'Todas') {
      items = items.filter(img => img.category === imageCategoryFilter);
    }
    if (imageSearchTerm.trim()) {
      const term = normalizeText(imageSearchTerm);
      items = items.filter(img => normalizeText(img.filename).includes(term) || normalizeText(img.category).includes(term));
    }
    return items;
  }, [imagesList, imageCategoryFilter, imageSearchTerm]);

  const oldTestamentBooks = useMemo(() => bibliaData.filter(b => !ntBooks.has(b.book)), []);
  const newTestamentBooks = useMemo(() => bibliaData.filter(b => ntBooks.has(b.book)), []);

  // ═══════════════════════════════════════════════════════════════════════
  // EFECTO: Build search index cuando allSongs cambia
  // ═══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    try {
      buildSongsIndex(allSongs || []);
    } catch (err) {
      console.error('Error building search index:', err);
    }
  }, [allSongs]);

  useEffect(() => {
    try {
      buildBibleIndex(bibliaData || []);
    } catch (err) {
      console.error('Error building bible index:', err);
    }
  }, []);

  // ═══════════════════════════════════════════════════════════════════════
  // EFECTO: Debug - log cuando songbooks cambia
  // ═══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    try {
      console.log('🎵 Songbooks:', JSON.stringify((songbooks || []).map(b => ({ name: b.name, count: (b.songs||[]).length })), null, 2));
    } catch (e) {}
  }, [songbooks]);

  // ═══════════════════════════════════════════════════════════════════════
  // LÓGICA DERIVADA: Filtrado de canciones (tabla izquierda)
  // ═══════════════════════════════════════════════════════════════════════
  const filteredList = useMemo(() => {
    const term = normalizeText(activeTab === 'canciones' ? debouncedSearchCanciones : debouncedSearchBiblia);
    
    if (!term || term.length < 2) {
      let baseItems = activeTab === 'canciones' ? allSongs : bibliaData;
      
      if (activeTab === 'canciones' && baseItems.length > 0) {
        let filtered = baseItems;
        if (selectedTone) {
          filtered = filtered.filter(s => (s.tono || '').toLowerCase() === selectedTone.toLowerCase());
        }
        if (selectedStyle) {
          filtered = filtered.filter(s => generoDeCancion(s).toLowerCase() === selectedStyle.toLowerCase());
        }
        return { items: ordenarCanciones(filtered), isSearch: false };
      }
      
      return { items: baseItems, isSearch: false };
    }

    if (activeTab === 'canciones') {
      const termBusqueda = normalizarBusqueda(term);

      // Relevancia por capas: GRUPO 1 = título, GRUPO 2 = autor/contenido de estrofas
      const coincidenciasTitulo = [];
      const coincidenciasEstrofas = [];

      for (const s of allSongs || []) {
        const titulo = normalizarBusqueda(s.titulo || s.ti || '');
        const autor = normalizarBusqueda(s.autor || '');
        const letra = normalizarBusqueda(
          Array.isArray(s.estrofas) ? s.estrofas.map(e => (e?.texto || e || '')).join(' ') : (s.letra || s.le || '')
        );

        if (titulo.includes(termBusqueda)) {
          coincidenciasTitulo.push(s);
        } else if (autor.includes(termBusqueda) || letra.includes(termBusqueda)) {
          coincidenciasEstrofas.push(s);
        }
      }

      let filtered = [...coincidenciasTitulo, ...coincidenciasEstrofas];
      
      if (selectedTone) {
        filtered = filtered.filter(s => (s.tono || '').toLowerCase() === selectedTone.toLowerCase());
      }
      if (selectedStyle) {
        filtered = filtered.filter(s => generoDeCancion(s).toLowerCase() === selectedStyle.toLowerCase());
      }
      
      return { items: ordenarCanciones(filtered), isSearch: true };
    }

    if (activeTab === 'biblias') {
      try {
        const palabras = term.split(/\s+/).filter(Boolean);

        // 1) Coincidencia EXACTA de la frase (prioridad), en orden canónico AT→NT
        const exactos = [];
        if (palabras.length >= 2) {
          for (const book of bibliaData) {
            for (const chap of book.chapters || []) {
              (chap.verses || []).forEach((vText, idx) => {
                if (normalizeText(vText).includes(term)) {
                  exactos.push({ libro: book.book, capitulo: chap.chapter, numero: idx + 1, texto: vText });
                }
              });
            }
          }
        }

        // 2) Coincidencias difusas (Fuse) para el resto
        const res = suggestBible(term, 200) || [];

        // Combinar: exactos primero, luego difusos sin duplicados
        const vistos = new Set();
        const resultado = [];
        for (const e of exactos) {
          const k = `${e.libro}|${e.capitulo}|${e.numero}`;
          if (!vistos.has(k)) { vistos.add(k); resultado.push(e); }
        }
        for (const r of res) {
          const k = `${r.libro}|${r.capitulo}|${r.numero}`;
          if (!vistos.has(k)) { vistos.add(k); resultado.push(r); }
        }

        return { items: resultado.slice(0, 300), isSearch: true };
      } catch (err) {
        console.error('Bible search error', err);
        return { items: [], isSearch: true };
      }
    }

    return { items: [], isSearch: true };
  }, [debouncedSearchCanciones, debouncedSearchBiblia, activeTab, allSongs, selectedTone, selectedStyle]);

  // Reinicia el conteo visible al cambiar filtros, búsqueda o pestaña
  useEffect(() => {
    setVisibleCount(80);
  }, [activeTab, selectedSongbook, selectedTone, selectedStyle, debouncedSearchCanciones]);

  // Scroll infinito simple: carga más filas al acercarse al final
  const handleSongsScroll = () => {
    const el = songsScrollRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 200) {
      setVisibleCount((c) => Math.min(c + 80, filteredList.items?.length || c));
    }
  };

  // ═══════════════════════════════════════════════════════════════════════
  // HANDLERS: Operaciones de canciones
  // ═══════════════════════════════════════════════════════════════════════
  const handleEditClick = (song) => {
    const localIndex = (songs || []).findIndex(s => s.titulo === song.titulo && s.id === song.id);
    const book = song.songbook ? (songbooks || []).find(book => book.name === song.songbook) : null;
    const bookIndex = book ? book.songs.findIndex(s => s.id === song.id) : -1;
    const index = localIndex !== -1 ? localIndex : bookIndex;
    const editingTarget = localIndex !== -1 ? 'Local' : song.songbook || 'Local';
    
    setEditingSongIndex(index !== -1 ? index : null);
    setEditingSongId(song.id || null);
    setEditingSongBook(editingTarget);
    setFormDestination(editingTarget);
    setSongTitle(song.titulo || song.ti || '');
    setSongAuthor(song.autor || '');
    setSelectedCategory(song.categoria || song.estilo || 'Otros');
    setSongNote(song.tono || '');
    setSongLyrics(song.estrofas?.map(e => e.texto || e).join('\n\n') || song.le || song.letra || '');
    document.getElementById('form-nueva-cancion')?.scrollIntoView({ behavior: 'smooth' });
    setShowForm(true);
  };

  const handleDeleteSong = (song) => {
    const label = song.titulo || song.ti || song.id || 'esta canción';
    if (!window.confirm(`¿Eliminar "${label}" permanentemente?`)) return;

    const sig = songSignature(song);
    const esImportada = song.source === 'imported';

    let updatedSongs = songs;
    let updatedSongbooks = songbooks;
    let updatedDeleted = deletedSongs;

    if (song.songbook) {
      updatedSongbooks = (songbooks || []).map(book =>
        book.name === song.songbook
          ? { ...book, songs: (book.songs || []).filter(s => songSignature(s) !== sig) }
          : book
      );
      setSongbooks(updatedSongbooks);
    } else {
      updatedSongs = (songs || []).filter(s => songSignature(s) !== sig);
      setSongs(updatedSongs);
    }

    // Si era una canción importada, registrar su firma como "tumba" para que no reaparezca al reiniciar
    if (esImportada) {
      updatedDeleted = Array.from(new Set([...(deletedSongs || []), sig]));
      setDeletedSongs(updatedDeleted);
    }

    persistSongs(updatedSongs, updatedSongbooks, updatedDeleted, hiddenSongbooks);

    if (cancionSeleccionada && songSignature(cancionSeleccionada) === sig) {
      setCancionSeleccionada(null);
    }
  };

  // Abre el modal para crear un nuevo himnario vacío
  const crearHimnario = () => {
    setNuevoHimnarioNombre('');
    setShowHimnarioModal(true);
  };

  // Confirma la creación del himnario (validación + alta en el store)
  const confirmarCrearHimnario = () => {
    const nombre = (nuevoHimnarioNombre || '').trim();
    if (!nombre) return;
    if (nombre === 'Local' || nombre === 'Todas' || (songbooks || []).some(b => normalizarNombreHimnario(b.name) === normalizarNombreHimnario(nombre))) {
      window.alert('Ya existe un himnario con ese nombre.');
      return;
    }
    const nuevo = { name: nombre, songs: [], userCreated: true };
    const updated = [...(songbooks || []), nuevo];
    setSongbooks(updated);
    persistSongs(songs, updated, deletedSongs, hiddenSongbooks);
    setSelectedSongbook(nombre);
    setShowHimnarioModal(false);
    setNuevoHimnarioNombre('');
  };

  // Elimina un himnario: reasigna sus canciones de usuario a "Local" y oculta las importadas
  const eliminarHimnario = (nombre) => {
    if (!nombre || nombre === 'Todas' || nombre === 'Local') return;
    const book = (songbooks || []).find(b => b.name === nombre);
    if (!book) return;
    if (book.esNativo) return; // los himnarios nativos del sistema no se pueden eliminar
    const userSongs = (book.songs || []).filter(s => s.source !== 'imported');
    const importedCount = (book.songs || []).length - userSongs.length;
    const detalle = [
      userSongs.length > 0 ? `${userSongs.length} canciones tuyas se reasignarán a "Local".` : '',
      importedCount > 0 ? `${importedCount} canciones importadas quedarán ocultas.` : '',
    ].filter(Boolean).join('\n');
    if (!window.confirm(`¿Eliminar el himnario «${nombre}»?\n${detalle}`)) return;

    // Reasignar canciones del usuario a "Local"
    let updatedSongs = songs || [];
    if (userSongs.length > 0) {
      const localIds = new Set(updatedSongs.map(s => s.id));
      const moved = userSongs
        .filter(s => !localIds.has(s.id))
        .map(s => ({ ...s, songbook: undefined })); // quitar vínculo con el himnario eliminado
      updatedSongs = [...moved, ...updatedSongs];
      setSongs(updatedSongs);
    }

    // Si era un himnario importado, marcarlo como oculto para que no reaparezca
    let updatedHidden = hiddenSongbooks;
    if (!book.userCreated) {
      updatedHidden = Array.from(new Set([...(hiddenSongbooks || []), nombre]));
      setHiddenSongbooks(updatedHidden);
    }

    const updated = (songbooks || []).filter(b => b.name !== nombre);
    setSongbooks(updated);
    persistSongs(updatedSongs, updated, deletedSongs, updatedHidden);

    if (selectedSongbook === nombre) setSelectedSongbook('Todas');
  };

  const saveSong = () => {
    const titulo = songTitle.trim();
    const lyrics = songLyrics.trim();
    if (!titulo || !lyrics) return;
    
    const estrofas = lyrics
      .split(/\n\s*\n/)
      .filter(Boolean)
      .map((texto, i) => ({
        tipo: `ESTROFA ${i + 1}`,
        texto: texto.trim()
      }));
    
    const target = editingSongIndex !== null ? editingSongBook : (formDestination || (selectedSongbook !== 'Todas' ? selectedSongbook : 'Local'));
    
    const nuevaCancion = {
      titulo,
      autor: songAuthor.trim() || 'Anónimo',
      categoria: selectedCategory || 'Otros',
      tono: songNote.trim(),
      id: editingSongId || `${target}-${Date.now()}-${titulo.replace(/\s+/g, '-').toLowerCase()}`,
      source: 'local',
      songbook: target === 'Local' ? undefined : target,
      estrofas
    };
    
    if (editingSongIndex !== null) {
      if (editingSongBook === 'Local') {
        const updatedSongs = (songs || []).map((s, i) => i === editingSongIndex ? { ...s, ...nuevaCancion } : s);
        setSongs(updatedSongs);
        persistSongs(updatedSongs, songbooks, deletedSongs, hiddenSongbooks);
      } else {
        const updatedSongbooks = (songbooks || []).map(book => {
          if (book.name !== editingSongBook) return book;
          return {
            ...book,
            songs: (book.songs || []).map((s, i) => i === editingSongIndex ? { ...s, ...nuevaCancion } : s)
          };
        });
        setSongbooks(updatedSongbooks);
        persistSongs(songs, updatedSongbooks, deletedSongs, hiddenSongbooks);
      }
    } else if (target === 'Local') {
      const updatedSongs = [nuevaCancion, ...(songs || [])];
      setSongs(updatedSongs);
      persistSongs(updatedSongs, songbooks, deletedSongs, hiddenSongbooks);
    } else {
      const updatedSongbooks = (songbooks || []).map(book => {
        if (book.name !== target) return book;
        return { ...book, songs: [nuevaCancion, ...(book.songs || [])] };
      });
      setSongbooks(updatedSongbooks);
      persistSongs(songs, updatedSongbooks, deletedSongs, hiddenSongbooks);
    }
    
    setSongTitle('');
    setSongAuthor('');
    setSongLyrics('');
    setEditingSongIndex(null);
    setEditingSongBook('Local');
    setEditingSongId(null);
    setFormDestination('Local');
    setShowForm(false);
  };

  // ═══════════════════════════════════════════════════════════════════════
  // LISTA DE CULTO: agregar la selección actual y activar un ítem (click-to-load)
  // ═══════════════════════════════════════════════════════════════════════
  const agregarSeleccionActualALista = () => {
    if (activeTab === 'canciones' && cancionSeleccionada) {
      const titulo = cancionSeleccionada?.titulo || cancionSeleccionada?.ti || '(sin título)';
      agregarAListaCulto({
        tipo: 'alabanza',
        titulo,
        subtitulo: cancionSeleccionada?.autor || 'Alabanza',
        data: { cancion: cancionSeleccionada },
      });
    } else if (activeTab === 'biblias') {
      const versiculo = currentChapterVerses?.[selectedVerse - 1] || '';
      agregarAListaCulto({
        tipo: 'biblia',
        titulo: `${selectedBook} ${selectedChapter}:${selectedVerse}`,
        subtitulo: versiculo,
        data: { libro: selectedBook, capitulo: selectedChapter, versiculo: selectedVerse, texto: versiculo },
      });
    }
  };

  const activarItemListaCulto = (item) => {
    if (!item) return;
    if (item.tipo === 'alabanza' && item.data?.cancion) {
      setCancionSeleccionada(item.data.cancion);
      setShowForm(false);
      setActiveTab('canciones');
      const estrofas = extraerEstrofasDeCancion(item.data.cancion);
      if (estrofas.length > 0) {
        enviarTexto(estrofas[0], item.data.cancion?.titulo || item.data.cancion?.ti || '');
      }
    } else if (item.tipo === 'biblia' && item.data) {
      setActiveTab('biblias');
      setSelectedBook(item.data.libro);
      setSelectedChapter(item.data.capitulo);
      setSelectedVerse(item.data.versiculo);
      if (item.data.texto) {
        proyectarVersiculo(item.data.libro, item.data.capitulo, item.data.versiculo, item.data.texto);
      }
    } else if (item.tipo === 'mensaje' && item.data?.texto) {
      setActiveTab('mensajes');
      enviarTexto(item.data.texto, item.data.tituloProyectado || item.titulo);
    }
  };

  // Abre o cierra el proyector (soporta multipantalla en Electron y nueva ventana en modo Web Online)
  const toggleAbrirProyector = async (allowWindowed = false) => {
    if (window.electronAPI?.openProjector) {
      if (proyectorAbierto) {
        await window.electronAPI.closeProjector?.();
        return;
      }
      const res = await window.electronAPI.openProjector({
        displayId: selectedDisplayId || null,
        allowWindowed,
      });
      if (res && res.noExternal && !allowWindowed) {
        // Si no hay HDMI conectado, abre en ventana previa automáticamente para pruebas/uso en 1 pantalla
        const resWin = await window.electronAPI.openProjector({ displayId: null, allowWindowed: true });
        if (resWin && resWin.error) mostrarAviso(resWin.error);
        else mostrarAviso('Sin monitor HDMI detectado: proyector abierto en ventana previa (F11 para pantalla completa).');
      } else if (res && res.error) {
        mostrarAviso(res.error);
      }
    } else {
      // Modo navegador Online: abre #/projector sincronizado vía BroadcastChannel
      const url = `${window.location.origin}${window.location.pathname}#/projector`;
      window.open(url, 'vision-iclvd-projector', 'width=1280,height=720');
      mostrarAviso('Proyector web abierto en nueva ventana (sincronizado en vivo).');
    }
  };

  return (
    <div className="w-screen h-screen overflow-hidden flex bg-[#070a0f] text-zinc-100 font-sans select-none relative border border-white/[0.06]">
      
      {/* ============ SIDEBAR DE NAVEGACIÓN (Minimalista Obsidian + Esmeralda) ============ */}
      <nav className="w-20 bg-[#0b0f17] border-r border-white/[0.06] flex flex-col items-center py-5 gap-4 shrink-0">
        <div className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/15 ring-1 ring-white/10 mb-3 overflow-hidden bg-white/[0.03]">
          <img src="./icon.png" alt="Vision ICLVD" className="w-full h-full object-contain" />
        </div>
        
        <button onClick={() => setActiveTab('canciones')} title="Canciones e Himnarios"
          className={`p-3.5 rounded-2xl transition-all ${activeTab === 'canciones' ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.18)]' : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200'}`}>
          <Music size={22} />
        </button>
        
        <button onClick={() => setActiveTab('biblias')} title="Biblia (Español / Bilingüe)"
          className={`p-3.5 rounded-2xl transition-all ${activeTab === 'biblias' ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.18)]' : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200'}`}>
          <BookOpen size={22} />
        </button>

        <button onClick={() => setActiveTab('images')} title="Media y Fondos"
          className={`p-3.5 rounded-2xl transition-all ${activeTab === 'images' ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.18)]' : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200'}`}>
          <Image size={22} />
        </button>

        <button onClick={() => setActiveTab('mensajes')} title="Mensajes (Base FTS5)"
          className={`p-3.5 rounded-2xl transition-all ${activeTab === 'mensajes' ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.18)]' : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200'}`}>
          <FileText size={22} />
        </button>

        <button onClick={() => setActiveTab('alertas')} title="Alertas y Notas"
          className={`p-3.5 rounded-2xl transition-all ${activeTab === 'alertas' ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.18)]' : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200'}`}>
          <Megaphone size={22} />
        </button>

        <div className="mt-auto flex flex-col gap-3 pb-3">
          <button onClick={toggleBlackout} title="Blackout (B)" className={`p-3.5 rounded-2xl transition-all ${isBlackout ? 'bg-red-600/90 text-white shadow-lg shadow-red-600/25' : 'bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-white'}`}>
            <MonitorOff size={22} />
          </button>
          <button onClick={() => setShowSettings(!showSettings)} title="Estilos y Configuración" className={`p-3.5 rounded-2xl transition-all ${showSettings ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40' : 'bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-white'}`}>
            <Settings size={22} />
          </button>
        </div>
      </nav>

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
      {/* Banner global de actualización (visible en todas las pestañas cuando hay nueva versión) */}
      {(updateDisponible || updateListo || updateProgreso !== null) && (
        <div className="bg-emerald-500/15 border-b border-emerald-500/35 px-5 py-2 flex items-center gap-3 text-xs shrink-0">
          {updateListo ? (
            <>
              <span className="text-emerald-200 font-semibold">Actualización descargada. Lista para instalar cuando termines el servicio.</span>
              <button onClick={() => window.electronAPI?.installUpdate?.()} className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition shadow">Reiniciar e instalar</button>
            </>
          ) : updateProgreso !== null ? (
            <>
              <span className="text-emerald-200 font-semibold">Descargando actualización… {Math.round(updateProgreso.percent || 0)}%</span>
              <div className="flex-1 max-w-xs h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-emerald-400 transition-all" style={{ width: `${updateProgreso.percent || 0}%` }} />
              </div>
            </>
          ) : (
            <>
              <span className="text-emerald-200 font-semibold">Nueva versión disponible {updateDisponible?.version ? `(v${updateDisponible.version})` : ''}</span>
              <button onClick={() => window.electronAPI?.downloadUpdate?.()} className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition shadow">Actualizar ahora</button>
              <button onClick={() => setUpdateDisponible(null)} className="ml-auto text-zinc-400 hover:text-white text-[11px]">Más tarde</button>
            </>
          )}
        </div>
      )}

      {activeTab === 'mensajes' ? (
        <div className="flex-1 flex overflow-hidden min-h-0">
          <MensajesView listWidth={mensajesListWidth} onListSplitterDown={onMensajesListResize} />
          <div onMouseDown={onMensajesPanelResize} className="w-1.5 shrink-0 cursor-col-resize bg-white/[0.05] hover:bg-emerald-500/60 transition-colors" title="Arrastrar para ajustar" />
          <aside style={{ width: mensajesPanelWidth }} className="bg-[#0b0f17] border-l border-white/[0.06] flex flex-col p-5 gap-5 overflow-y-auto custom-scrollbar shrink-0">
            <PanelServicio
              cancionSeleccionada={cancionSeleccionada}
              onActivarItem={activarItemListaCulto}
              proyectorAbierto={proyectorAbierto}
              onToggleProyector={() => toggleAbrirProyector(false)}
            />
          </aside>
        </div>
      ) : (
      <div className="flex-1 flex flex-col overflow-hidden min-h-0">
        
        {/* BARRA SUPERIOR UNIFICADA */}
        <header className="bg-[#0b0f17]/85 backdrop-blur-xl border-b border-white/[0.06] flex items-center px-5 py-2.5 gap-3">
          {activeTab === 'canciones' && (
            <div className="flex-1 flex flex-col max-w-xl">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={17} />
                <input
                  type="text"
                  placeholder="Buscar alabanza por título, letra o número..."
                  className="w-full h-9 bg-white/[0.04] border border-white/[0.08] rounded-lg pl-10 pr-10 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-emerald-500/60 transition-all"
                  value={searchCanciones}
                  onChange={(e) => setSearchCanciones(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Escape') setSearchCanciones(''); }}
                />
                {searchCanciones && (
                  <button onClick={() => setSearchCanciones('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"><X size={16} /></button>
                )}
              </div>
            </div>
          )}
          {activeTab === 'biblias' && (
            <div className="flex-1 flex flex-col max-w-xl">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={18} />
                <input 
                  type="text" 
                  placeholder="Buscar en la Biblia..."
                  className="w-full h-9 bg-white/[0.04] border border-white/[0.08] rounded-lg pl-10 pr-10 text-sm outline-none focus:border-emerald-500/60 transition-all"
                  value={searchBiblia}
                  onChange={(e) => setSearchBiblia(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Escape') setSearchBiblia(''); }}
                />
                {searchBiblia && (
                  <button onClick={() => setSearchBiblia('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"><X size={16} /></button>
                )}
              </div>
            </div>
          )}
          {activeTab === 'images' && (
            <div className="flex-1 max-w-xl">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={18} />
                <input 
                  type="text" 
                  placeholder="Filtrar imágenes por nombre..."
                  className="w-full h-9 bg-white/[0.04] border border-white/[0.08] rounded-lg pl-10 pr-10 text-sm outline-none focus:border-emerald-500/60 transition-all"
                  value={imageSearchTerm}
                  onChange={(e) => setImageSearchTerm(e.target.value)}
                />
                {imageSearchTerm && (
                  <button onClick={() => setImageSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"><X size={16} /></button>
                )}
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 ml-auto">
            {activeTab === 'images' && (
              <button
                onClick={importImages}
                className="inline-flex items-center gap-2 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-600/20"
              >
                <Plus size={14} /> Subir Archivos
              </button>
            )}
            {displays.length > 1 && (
              <select
                value={selectedDisplayId}
                onChange={(e) => setSelectedDisplayId(e.target.value)}
                onClick={cargarMonitores}
                title="Seleccionar pantalla destino del proyector"
                className="h-8 bg-white/[0.04] border border-white/[0.08] rounded-lg px-2 text-xs text-zinc-300 outline-none focus:border-emerald-500/60 max-w-[165px]"
              >
                {displays.map((d) => (
                  <option key={d.id} value={d.id} className="bg-zinc-900">
                    {d.isPrimary ? 'Principal' : d.label} ({d.width}x{d.height})
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => toggleAbrirProyector(false)}
              title={proyectorAbierto ? 'Apagar la segunda pantalla' : 'Encender el proyector'}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition ${proyectorAbierto ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.2)]' : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:text-white hover:bg-white/[0.08]'}`}
            >
              <Monitor size={14} /> {proyectorAbierto ? 'Proyector ON' : 'Proyector'}
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              title="Personalizar estilos y ambiente"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition ${showSettings ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:text-white hover:bg-white/[0.08]'}`}
            >
              <Sliders size={14} /> Estilos
            </button>
            <Reloj />
            <button
              onClick={toggleText}
              title={showText ? 'Ocultar texto (C)' : 'Mostrar texto (C)'}
              className={`p-2 rounded-lg border transition ${!showText ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white hover:bg-white/[0.08]'}`}
            >
              <EyeOff size={16} />
            </button>
            <button
              onClick={toggleBlackout}
              title="Blackout (B)"
              className={`p-2 rounded-lg border transition ${isBlackout ? 'bg-red-500/20 border-red-500/40 text-red-400' : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white hover:bg-white/[0.08]'}`}
            >
              <Moon size={16} />
            </button>
            <div className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${isBlackout ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'}`}>
              {isBlackout ? 'Blackout' : 'En Vivo'}
            </div>
          </div>
        </header>

        <main className="flex-1 flex overflow-hidden">
          
          {/* COLUMNA 1: EXPLORADOR DE LIBRERÍA */}
            {activeTab === 'canciones' && (
            <>
            <aside className="w-80 min-w-[290px] max-w-[340px] flex-shrink-0 flex flex-col border-r border-white/[0.06] bg-[#0a0e15] z-10 relative">
              <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between">
                <h3 className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">Alabanzas</h3>
                <span className="text-[10px] bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full text-emerald-300 font-semibold">{filteredList.items?.length || 0}</span>
              </div>

              {/* BARRA DE HERRAMIENTAS DE FILTRO (compacta, sin buscador duplicado) */}
              <div className="p-2.5 border-b border-white/[0.06] space-y-2">
                {/* Himnario + acciones de gestión */}
                <div className="flex gap-1.5 items-center">
                  <select value={selectedSongbook} onChange={e => setSelectedSongbook(e.target.value)} title="Himnario" className="flex-1 min-w-0 h-8 text-xs rounded-lg bg-white/[0.04] border border-white/[0.08] px-2 text-zinc-200 outline-none focus:border-emerald-500/60 transition">
                    <option value="Todas" className="bg-zinc-900">Todas</option>
                    <option value="Local" className="bg-zinc-900">Local</option>
                    {(songbooks || []).map(b => <option key={b.name} value={b.name} className="bg-zinc-900">{b.name}</option>)}
                  </select>
                  <button onClick={crearHimnario} className="h-8 px-2 inline-flex items-center gap-1 rounded-lg bg-white/[0.05] border border-white/[0.08] text-xs text-zinc-300 hover:text-white hover:bg-white/[0.1] transition shrink-0" title="Nuevo himnario">
                    <Plus size={13} /> Himnario
                  </button>
                  <button onClick={() => eliminarHimnario(selectedSongbook)} disabled={selectedSongbook === 'Todas' || selectedSongbook === 'Local' || (songbooks || []).some(b => b.name === selectedSongbook && b.esNativo)} className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-white/[0.05] border border-white/[0.08] text-zinc-400 hover:text-red-400 hover:border-red-500/40 transition shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-zinc-400 disabled:hover:border-white/[0.08]" title={(songbooks || []).some(b => b.name === selectedSongbook && b.esNativo) ? 'Himnario nativo (no se puede eliminar)' : 'Eliminar himnario'}>
                    <Trash2 size={14} />
                  </button>
                </div>

                {/* Tono + Estilo + acciones */}
                <div className="flex gap-1.5 items-center">
                  <select value={selectedTone} onChange={e => setSelectedTone(e.target.value)} className="flex-1 min-w-0 h-8 text-xs rounded-lg bg-zinc-900/80 border border-zinc-800 px-2 outline-none focus:border-blue-500 transition">
                    <option value="">Tono</option>
                    {toneOptions.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <select value={selectedStyle} onChange={e => setSelectedStyle(e.target.value)} className="flex-1 min-w-0 h-8 text-xs rounded-lg bg-zinc-900/80 border border-zinc-800 px-2 outline-none focus:border-blue-500 transition">
                    <option value="">Género</option>
                    {styleOptions.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button onClick={() => { setSearchCanciones(''); setSelectedTone(''); setSelectedStyle(''); }} className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-zinc-800/70 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700 transition shrink-0" title="Limpiar filtros">
                    <X size={15} />
                  </button>
                  <button onClick={() => { setEditingSongIndex(null); setEditingSongId(null); setSongTitle(''); setSongLyrics(''); setShowForm(true); }} className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-green-600 text-white hover:bg-green-500 transition shrink-0" title="Nueva canción">
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              <div ref={songsScrollRef} onScroll={handleSongsScroll} className="flex-1 overflow-y-auto custom-scrollbar">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-zinc-900 z-10">
                    <tr className="text-[10px] uppercase tracking-wider text-zinc-400 text-left border-b border-zinc-700">
                      <th className="px-2.5 py-1.5 font-semibold w-full">Canción</th>
                      <th className="px-2.5 py-1.5 font-semibold text-center whitespace-nowrap">Tono</th>
                      <th className="px-2.5 py-1.5 font-semibold text-right whitespace-nowrap">Género</th>
                      <th className="w-20 px-2.5 py-1.5 font-semibold text-right whitespace-nowrap">Acciones</th>
                    </tr>
                  </thead>
                    <tbody>
                      {(filteredList.items || []).slice(0, visibleCount).map((song, i) => {
                        const selected = cancionSeleccionada?.id === song.id;
                        return (
                          <tr key={song.id || i} onClick={() => { setCancionSeleccionada(song); setShowForm(false); }} className={`border-b border-zinc-800/50 transition-colors cursor-pointer ${selected ? 'bg-blue-600/25 border-l-4 border-blue-500 text-blue-200' : 'text-zinc-200 hover:bg-zinc-800'}`}>
                            <td className="px-2.5 py-1.5">
                              <div className={`font-medium text-[13px] leading-snug whitespace-normal break-words line-clamp-2 ${selected ? 'text-white' : ''}`}>{song.titulo || song.ti || 'Sin título'}</div>
                              <div className={`text-[10px] truncate ${selected ? 'text-blue-100/80' : 'text-zinc-400'}`}>{song.autor}</div>
                            </td>
                            <td className="px-2.5 py-1.5 text-center">
                              {song.tono ? (
                                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${selected ? 'bg-white/15 text-white border-white/30' : 'bg-blue-500/15 text-blue-300 border-blue-500/20'}`}>{song.tono}</span>
                              ) : (
                                <span className="text-zinc-600">—</span>
                              )}
                            </td>
                            <td className={`px-2.5 py-1.5 text-right whitespace-nowrap ${selected ? 'text-blue-100' : 'text-zinc-300'}`}>
                              {generoDeCancion(song) && (
                                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-medium ${selected ? 'bg-white/15 text-white' : 'bg-zinc-700/50 text-zinc-300'}`}>{generoDeCancion(song)}</span>
                              )}
                            </td>
                            <td className="w-20 px-2.5 py-1.5 text-right whitespace-nowrap">
                              <button onClick={(e) => { e.stopPropagation(); handleEditClick(song); }} className="text-zinc-400 hover:text-blue-300 p-1.5 rounded-full mr-1" title="Editar canción"><Pencil size={14} /></button>
                              <button onClick={(e) => { e.stopPropagation(); handleDeleteSong(song); }} className="text-zinc-400 hover:text-red-400 p-1.5 rounded-full" title="Eliminar canción"><Trash2 size={14} /></button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                {(filteredList.items || []).length === 0 && (
                  <div className="text-xs text-zinc-500 italic p-4">No hay canciones que coincidan con esta búsqueda.</div>
                )}
              </div>
            </aside>
            </>
          )}

          {activeTab === 'biblias' && (
            <aside className="w-80 bg-zinc-900/30 border-r border-zinc-800 flex flex-col z-10 relative">
              <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Biblia</h3>
                <span className="text-[10px] bg-zinc-800 px-2 py-0.5 rounded text-zinc-400">
                  {filteredList.isSearch ? `${filteredList.items?.length || 0} resultados` : oldTestamentBooks.length + newTestamentBooks.length}
                </span>
              </div>
              {filteredList.isSearch ? (
                <div className="flex-1 overflow-y-auto p-2 custom-scrollbar space-y-1">
                  {(filteredList.items || []).length === 0 ? (
                    <div className="text-xs text-zinc-500 italic p-4">Sin resultados para «{searchBiblia}».</div>
                  ) : (
                    (filteredList.items || []).map((r, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          setSelectedBook(r.libro);
                          setSelectedChapter(r.capitulo);
                          setPendingVerse(r.numero);
                          enviarTexto(r.texto, `${r.libro} ${r.capitulo}:${r.numero}`);
                        }}
                        className="w-full text-left p-3 rounded-xl hover:bg-zinc-800 transition"
                      >
                        <div className="text-xs font-semibold text-blue-300">{r.libro} {r.capitulo}:{r.numero}</div>
                        <div className="text-[13px] text-zinc-300 mt-1 leading-relaxed" dangerouslySetInnerHTML={{ __html: highlightMatch(String(r.texto || '').slice(0, 160), debouncedSearchBiblia) }} />
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                  <div className="text-xs font-semibold uppercase tracking-[0.3em] text-zinc-400 mb-3">Antiguo Testamento</div>
                  <div className="space-y-1">
                    {oldTestamentBooks.map((b, i) => (
                      <button
                        key={`ot-${i}`}
                        onClick={() => { setSelectedBook(b.book); setSelectedChapter(1); setSelectedVerse(1); setSearchBiblia(''); }}
                        className={`w-full text-left p-3 rounded-xl transition-all ${selectedBook === b.book ? 'bg-zinc-800 text-blue-300 font-semibold' : 'text-zinc-400 hover:bg-zinc-800'}`}
                      >
                        {b.book}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 text-xs font-semibold uppercase tracking-[0.3em] text-zinc-400 mb-3">Nuevo Testamento</div>
                  <div className="space-y-1">
                    {newTestamentBooks.map((b, i) => (
                      <button
                        key={`nt-${i}`}
                        onClick={() => { setSelectedBook(b.book); setSelectedChapter(1); setSelectedVerse(1); setSearchBiblia(''); }}
                        className={`w-full text-left p-3 rounded-xl transition-all ${selectedBook === b.book ? 'bg-zinc-800 text-blue-300 font-semibold' : 'text-zinc-400 hover:bg-zinc-800'}`}
                      >
                        {b.book}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          )}

          {activeTab === 'images' && (
            <aside className="w-72 shrink-0 bg-zinc-900/30 border-r border-zinc-800 flex flex-col z-10 relative">
              <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Carpetas</h3>
                <button onClick={importImages} title="Subir archivos a la carpeta activa" className="p-1.5 rounded-lg bg-zinc-800 hover:bg-blue-600 text-zinc-300 hover:text-white transition"><Plus size={15} /></button>
              </div>

              {/* Nueva carpeta */}
              <div className="p-3 border-b border-zinc-800">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="+ Nueva carpeta..."
                    value={nuevaCarpeta}
                    onChange={(e) => setNuevaCarpeta(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); crearCarpeta(); } }}
                    className="flex-1 min-w-0 bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-blue-500 transition"
                  />
                  <button onClick={crearCarpeta} className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition" title="Crear carpeta">
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 custom-scrollbar space-y-1">
                {/* Carpeta fija del sistema */}
                <button
                  onClick={() => setImageCategoryFilter('🎨 Fondos Sólidos')}
                  className={`w-full flex items-center gap-2 p-2.5 rounded-xl transition ${imageCategoryFilter === '🎨 Fondos Sólidos' ? 'bg-blue-600 text-white' : 'text-zinc-300 hover:bg-zinc-800'}`}
                >
                  <Palette size={16} className="shrink-0" />
                  <span className="text-sm font-semibold truncate">🎨 Fondos Sólidos</span>
                  <span className="ml-auto text-[10px] opacity-70">{FONDOS_SOLIDOS.length}</span>
                </button>

                {/* Carpeta "Todas" */}
                <button
                  onClick={() => setImageCategoryFilter('Todas')}
                  className={`w-full flex items-center gap-2 p-2.5 rounded-xl transition ${imageCategoryFilter === 'Todas' ? 'bg-blue-600 text-white' : 'text-zinc-300 hover:bg-zinc-800'}`}
                >
                  <Image size={16} className="shrink-0" />
                  <span className="text-sm font-semibold truncate">Todas las imágenes</span>
                  <span className="ml-auto text-[10px] opacity-70">{(imagesList || []).length}</span>
                </button>

                {/* Carpetas del usuario */}
                {carpetas.filter(c => c !== 'Todas' && c !== '🎨 Fondos Sólidos').map((nombre) => (
                  <div key={nombre} className={`group rounded-xl transition ${imageCategoryFilter === nombre ? 'bg-blue-600/20' : 'hover:bg-zinc-800'}`}>
                    {editandoCarpeta === nombre ? (
                      <div className="flex items-center gap-1 p-1">
                        <input
                          type="text"
                          value={renombreCarpeta}
                          onChange={(e) => setRenombreCarpeta(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') confirmarRenombrarCarpeta(); if (e.key === 'Escape') setEditandoCarpeta(null); }}
                          autoFocus
                          className="flex-1 min-w-0 bg-zinc-900 border border-blue-500 rounded-lg px-2 py-1 text-xs outline-none"
                        />
                        <button onClick={confirmarRenombrarCarpeta} className="px-2 py-1 text-xs font-bold text-green-400 hover:text-green-300" title="Guardar">✓</button>
                      </div>
                    ) : (
                      <div className="flex items-center">
                        <button
                          onClick={() => setImageCategoryFilter(nombre)}
                          className={`flex-1 min-w-0 flex items-center gap-2 p-2.5 rounded-l-xl text-left transition ${imageCategoryFilter === nombre ? 'text-white font-semibold' : 'text-zinc-300'}`}
                        >
                          <Image size={16} className="shrink-0" />
                          <span className="text-sm truncate">{nombre}</span>
                          <span className="ml-auto text-[10px] opacity-60">{conteoPorCarpeta[nombre] || 0}</span>
                        </button>
                        {nombre !== 'Papelería' && (
                          <button onClick={() => { setEditandoCarpeta(nombre); setRenombreCarpeta(nombre); }} title="Renombrar carpeta" className="p-1.5 text-zinc-400 hover:text-blue-300 transition"><Pencil size={13} /></button>
                        )}
                        {nombre !== 'Papelería' && nombre !== 'Todas las imágenes' && (
                          <button onClick={() => eliminarCarpeta(nombre)} title="Eliminar carpeta" className="p-1.5 text-zinc-400 hover:text-red-400 transition"><Trash2 size={13} /></button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </aside>
          )}

          {/* COLUMNA 2: SELECTOR DE CONTENIDO (VERSÍCULOS/ESTROFAS) */}
          <section className="flex-1 min-w-[420px] flex flex-col overflow-x-hidden bg-zinc-900/10">
            {activeTab !== 'canciones' && (
            <div className="p-4 border-b border-zinc-800 flex flex-col gap-3 bg-zinc-900/30">
              {activeTab === 'alertas' ? (
                <div>
                  <h2 className="text-xl font-bold text-zinc-100">Consola de Servicio & Alertas</h2>
                  <p className="text-xs text-zinc-400 mt-1">Control de cintillos en vivo, temas de predicación y notas</p>
                </div>
              ) : activeTab === 'images' ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-base font-semibold text-white truncate">
                      {imageCategoryFilter === 'Todas' ? 'Todas las imágenes' : imageCategoryFilter === '🎨 Fondos Sólidos' ? '🎨 Fondos Sólidos' : `📁 ${imageCategoryFilter}`}
                    </h2>
                    <span className="text-xs text-zinc-400 shrink-0 ml-auto">
                      {imageCategoryFilter === '🎨 Fondos Sólidos' ? `${FONDOS_SOLIDOS.length} colores` : `${filteredImages.length} archivos`}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-zinc-500 uppercase tracking-wider">Ajuste:</span>
                      <button onClick={() => setEstado({ modoImagen: 'cover' })} className={`px-2.5 py-1 rounded-lg font-semibold transition ${modoImagen === 'cover' ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'}`}>Cubrir</button>
                      <button onClick={() => setEstado({ modoImagen: 'contain' })} className={`px-2.5 py-1 rounded-lg font-semibold transition ${modoImagen === 'contain' ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'}`}>Contener</button>
                      <button onClick={() => setEstado({ modoImagen: 'fill' })} className={`px-2.5 py-1 rounded-lg font-semibold transition ${modoImagen === 'fill' ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'}`}>Estirar</button>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                      <input type="checkbox" checked={mostrarPieFoto} onChange={(e) => setEstado({ mostrarPieFoto: e.target.checked })} className="accent-blue-500" />
                      Pie de Foto
                    </label>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <h2 className="text-base font-semibold text-white leading-snug whitespace-normal break-words">
                      {selectedBook}
                    </h2>
                    <p className="text-[10px] text-zinc-500 uppercase mt-1 tracking-wider truncate">
                      {`Capítulo ${selectedChapter}`}
                    </p>
                  </div>
                  {activeTab === 'biblias' && (
                    <div className="flex flex-wrap gap-2 items-center">
                      <div className="text-[10px] uppercase tracking-[0.25em] text-zinc-500">Testamento:</div>
                      <div className="text-[10px] px-2 py-1 rounded-full bg-white/[0.06] text-zinc-300">
                        {ntBooks.has(selectedBook) ? 'Nuevo Testamento' : 'Antiguo Testamento'}
                      </div>
                      <select 
                        value={selectedChapter}
                        onChange={(e) => setSelectedChapter(Number(e.target.value))}
                        className="bg-white/[0.05] border border-white/[0.1] rounded-lg text-xs px-2 py-1 outline-none"
                      >
                        {bibliaData.find(b => b.book === selectedBook)?.chapters?.map(c => (
                          <option key={c.chapter} value={c.chapter} className="bg-zinc-900">Cap. {c.chapter}</option>
                        )) || <option value="1">1</option>}
                      </select>
                      <select
                        value={selectedVerse}
                        onChange={(e) => setSelectedVerse(Number(e.target.value))}
                        className="bg-white/[0.05] border border-white/[0.1] rounded-lg text-xs px-2 py-1 outline-none"
                      >
                        {currentChapterVerses.map((_, idx) => (
                          <option key={idx} value={idx + 1} className="bg-zinc-900">V. {idx + 1}</option>
                        ))}
                      </select>

                      {/* Control Bilingüe Español arriba / Inglés abajo */}
                      <button
                        type="button"
                        onClick={() => setEstado({ modoBilingue: !modoBilingue })}
                        title="Proyectar Español arriba e Inglés (KJV) debajo en cada versículo"
                        className={`ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                          modoBilingue
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.18)]'
                            : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                        }`}
                      >
                        <Languages size={14} />
                        {modoBilingue ? 'Bilingüe ES + EN ON' : 'Bilingüe ES + EN'}
                      </button>

                      {modoBilingue && (
                        <button
                          type="button"
                          onClick={importarBibliaIngles}
                          title={englishBibleReady ? 'Biblia en inglés cargada offline (clic para cambiar archivo JSON)' : 'Importar archivo JSON de Biblia en inglés (KJV/NIV/ESV) para uso 100% offline'}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] text-[11px] text-zinc-300 transition"
                        >
                          <Upload size={12} />
                          {englishBibleReady ? 'EN Offline ✓' : loadingEnglishChapter ? 'Cargando EN…' : 'Cargar EN JSON'}
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar space-y-4">
              {activeTab === 'alertas' ? (
                <ConsolaAlertas />
              ) : activeTab === 'images' ? (
                <div className="space-y-4">
                  {imageCategoryFilter === '🎨 Fondos Sólidos' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                      {FONDOS_SOLIDOS.map((c, i) => (
                        <div key={i} className="rounded-2xl overflow-hidden border border-zinc-700 bg-zinc-800/40 hover:border-zinc-500 transition">
                          <button
                            onClick={() => usarColorFondo(c)}
                            className="w-full h-24 cursor-pointer"
                            style={{ backgroundColor: c.color }}
                            title="Usar como fondo"
                          />
                          <div className="p-2">
                            <div className="text-xs font-semibold text-zinc-200 truncate">{c.nombre}</div>
                            <div className="text-[10px] text-zinc-400 truncate uppercase">{c.color}</div>
                            <button onClick={() => usarColorFondo(c)} className="w-full inline-flex items-center justify-center gap-1 px-2 py-1.5 mt-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold transition"><Image size={12} /> Usar de Fondo</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <>
                      {filteredImages.length === 0 ? (
                        <div className="p-8 rounded-3xl bg-zinc-800/40 border border-zinc-700 text-zinc-400 text-center">
                          <p className="text-sm">No hay archivos en esta carpeta.</p>
                          <p className="text-xs mt-1 text-zinc-500">Usa «Subir Archivos» para importar fotos o videos.</p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                          {filteredImages.map((img, i) => (
                            <div key={i} className={`group relative rounded-2xl overflow-hidden border transition ${selectedImage?.filename === img.filename ? 'border-blue-500 ring-2 ring-blue-500/40' : 'border-zinc-700 hover:border-zinc-500'} bg-zinc-800/40`}>
                              <button
                                onClick={() => setSelectedImage(img)}
                                className="w-full aspect-video bg-zinc-950 flex items-center justify-center overflow-hidden cursor-pointer"
                                title={img.filename}
                              >
                                <img src={imageUrl(img)} alt={img.filename} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
                              </button>
                              <button
                                onClick={() => eliminarImagen(img)}
                                title="Eliminar"
                                className="absolute top-2 right-2 inline-flex items-center justify-center w-7 h-7 rounded-full bg-red-600/90 hover:bg-red-500 text-white shadow-lg transition"
                              >
                                <Trash2 size={14} />
                              </button>
                              <div className="p-2">
                                <div className="text-xs font-semibold text-zinc-200 truncate" title={img.filename}>{cleanImageName(img.filename)}</div>
                                <div className="text-[10px] text-zinc-400 truncate mt-0.5">{img.category || 'Papelería'}</div>
                                <div className="flex gap-1.5 mt-2">
                                  <button onClick={() => useImageAsBackground(img)} title="Usar como fondo de la letra" className="flex-1 inline-flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold transition whitespace-nowrap"><Image size={12} /> Fondo</button>
                                  <button onClick={() => projectImageOnly(img)} title="Proyectar solo la imagen (sin texto)" className="flex-1 inline-flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white text-[11px] font-bold transition whitespace-nowrap"><Monitor size={12} /> Sola</button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h1 className="text-xl font-bold text-zinc-100 truncate">
                        {activeTab === 'canciones'
                          ? (cancionSeleccionada?.titulo || 'Selecciona una canción')
                          : `${selectedBook} ${selectedChapter}${modoBilingue ? ` · ${getEnglishBookName(selectedBook)} ${selectedChapter}` : ''}`}
                      </h1>
                      <p className="text-xs text-zinc-400 mt-1 truncate">
                        {activeTab === 'canciones'
                          ? `${cancionSeleccionada?.autor || 'Autor desconocido'}${cancionSeleccionada?.tono ? ` · ${cancionSeleccionada.tono}` : ''}`
                          : (modoBilingue ? 'Proyección Bilingüe: Español arriba · English (KJV) debajo' : 'Reina-Valera 1960')}
                      </p>
                    </div>
                    <div className="flex-shrink-0 flex gap-2">
                      {((activeTab === 'canciones' && cancionSeleccionada) || activeTab === 'biblias') && (
                        <button
                          onClick={agregarSeleccionActualALista}
                          title="Agregar a la lista de culto"
                          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-blue-500 hover:text-white transition whitespace-nowrap"
                        >
                          <ListPlus size={14} /> AGREGAR A LISTA
                        </button>
                      )}
                      {activeTab === 'canciones' && cancionSeleccionada && (
                        <button
                          onClick={() => handleEditClick(cancionSeleccionada)}
                          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-blue-500 hover:text-white transition whitespace-nowrap"
                        >
                          <Pencil size={14} /> EDITAR LETRA
                        </button>
                      )}
                    </div>
                  </div>
                  {(activeTab === 'canciones' ? selectedSongStanzas : currentChapterVerses).length > 0 ? (
                    (activeTab === 'canciones' ? selectedSongStanzas : currentChapterVerses).map((item, index) => {
                      const isSelected = activeTab === 'canciones' ? texto === item : selectedVerse === index + 1;
                      const isOnAir = (activeTab === 'canciones' && isSelected) || (activeTab === 'biblias' && texto === item);
                      const englishVerseText =
                        activeTab === 'biblias' && modoBilingue
                          ? (englishChapterVerses[index] || getEnglishVerseSync(selectedBook, selectedChapter, index + 1))
                          : '';
                      return (
                        <button
                          key={index}
                          onClick={() => {
                            if (activeTab === 'canciones') {
                              enviarTexto(item, cancionSeleccionada?.titulo, { etiquetaSeccion: `Estrofa ${index + 1}` });
                            } else {
                              setSelectedVerse(index + 1);
                              proyectarVersiculo(selectedBook, selectedChapter, index + 1, item);
                            }
                          }}
                          className={`relative w-full text-left p-4 rounded-xl border transition-all ${isOnAir ? 'border-emerald-500/70 bg-emerald-950/25 ring-1 ring-emerald-500/40 shadow-[0_0_24px_rgba(16,185,129,0.08)]' : isSelected ? 'border-teal-500/50 bg-teal-950/20' : 'border-white/[0.07] bg-white/[0.025] hover:border-white/[0.16] hover:bg-white/[0.045]'}`}
                        >
                          {isOnAir && (
                            <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500 text-emerald-950 text-[9px] font-extrabold uppercase tracking-widest shadow">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-950 animate-pulse" />
                              En pantalla
                            </span>
                          )}
                          <div className={`flex items-start gap-4 ${isOnAir ? 'pr-20' : ''}`}>
                            <span className="min-w-[28px] text-xs font-bold text-emerald-400/70">{index + 1}</span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm leading-relaxed text-zinc-100 whitespace-pre-wrap">{item}</p>
                              {activeTab === 'biblias' && modoBilingue && (
                                <p className="text-xs leading-relaxed text-teal-200/70 italic mt-2 pt-2 border-t border-white/[0.06] whitespace-pre-wrap">
                                  {englishVerseText || (loadingEnglishChapter ? 'Cargando traducción en inglés…' : 'Traducción en inglés no disponible offline (importa JSON o conecta internet).')}
                                </p>
                              )}
                              {activeTab === 'canciones' && (
                                <span className="text-[10px] uppercase tracking-[0.28em] text-zinc-500 mt-2.5 block">Estrofa {index + 1}</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  ) : (
                    <div className="p-5 rounded-3xl bg-zinc-800/40 border border-zinc-700 text-zinc-400">
                      {selectedSongLyrics ? (
                        <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">{selectedSongLyrics}</div>
                      ) : (
                        'No hay letra disponible para esta canción.'
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* COLUMNA 3: CONTROL Y PROYECCIÓN */}
          <aside className="w-88 min-w-[320px] max-w-[360px] flex-shrink-0 flex flex-col border-l border-white/[0.06] bg-[#0b0f17] p-4 gap-4 overflow-y-auto custom-scrollbar">

            <PanelServicio
              cancionSeleccionada={cancionSeleccionada}
              onActivarItem={activarItemListaCulto}
              proyectorAbierto={proyectorAbierto}
              onToggleProyector={() => toggleAbrirProyector(false)}
            />

          </aside>

        </main>
      </div>
      )}

      {/* ASISTENTE DE AUDIO EN VIVO (ZOOM / PC / MICRÓFONO) — Discreto en la base */}
      <LiveAudioAssistant
        bibliaData={bibliaData}
        modoBilingue={modoBilingue}
        onProjectVerse={(esText, esRef, enText, enRef) => {
          enviarTexto(esText, esRef, {
            textoSecundario: enText || '',
            tituloSecundario: enRef || '',
            etiquetaSeccion: enText ? 'ES · EN' : 'BIBLIA',
          });
        }}
        onProjectQuote={(quoteText, quoteTitle) => {
          enviarTexto(quoteText, quoteTitle, { etiquetaSeccion: 'MENSAJE' });
        }}
        onAddToSetlist={(item) => {
          agregarAListaCulto(item);
          mostrarAviso(`Agregado a Lista de Culto: ${item.titulo}`);
        }}
        onNotify={mostrarAviso}
      />
      </div>

      {/* Panel inferior: Configuración (Estilos / Acerca de & Soporte) */}
      {showSettings && (
        <div className="absolute bottom-0 left-20 right-0 z-50 bg-zinc-900/95 backdrop-blur-md border-t border-zinc-700 shadow-2xl">
          <div className="flex items-center gap-1 border-b border-zinc-800 px-4">
            <button
              onClick={() => setSettingsTab('estilos')}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 -mb-px transition ${settingsTab === 'estilos' ? 'border-blue-500 text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
            >
              <Settings size={14} /> Opciones de Estilo
            </button>
            <button
              onClick={() => setSettingsTab('acerca')}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 -mb-px transition ${settingsTab === 'acerca' ? 'border-blue-500 text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
            >
              <Heart size={14} /> Acerca de & Soporte
            </button>
            <button
              onClick={() => setShowSettings(false)}
              className="ml-auto p-1.5 rounded-md text-zinc-500 hover:text-white hover:bg-zinc-800 transition"
              title="Cerrar panel de configuración"
            >
              <X size={16} />
            </button>
          </div>

          {settingsTab === 'estilos' && (
          <div className="p-4 space-y-4">
            {/* Fila 1: Ambiente minimalista y transiciones */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pb-3 border-b border-white/[0.07]">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <span className="font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Sparkles size={13} /> Ambiente
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {AMBIENT_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setEstado({ ambientePreset: p.id })}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition ${
                        ambientePreset === p.id
                          ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200 font-semibold'
                          : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white hover:bg-white/[0.07]'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full border border-white/25 shrink-0" style={{ background: p.swatch }} />
                      {p.nombre}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-400">
                <span className="font-bold uppercase tracking-wider text-zinc-300">Transición</span>
                <select
                  value={transicion}
                  onChange={(e) => setEstado({ transicion: e.target.value })}
                  className="bg-zinc-800 border border-white/10 rounded-lg px-2 py-1 text-xs text-white outline-none"
                >
                  <option value="fade">Fundido suave</option>
                  <option value="slide">Deslizar discreto</option>
                  <option value="zoom">Zoom sutil</option>
                  <option value="none">Instantánea</option>
                </select>
              </label>

              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mostrarBarraInferior}
                  onChange={(e) => setEstado({ mostrarBarraInferior: e.target.checked })}
                  className="accent-emerald-500"
                />
                Barra inferior minimalista
              </label>
            </div>

            {/* Fila 2: Tipografía, márgenes e iluminación */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="flex flex-col gap-1 text-xs text-zinc-400 uppercase tracking-wider">
            Fuente
            <select value={fuente} onChange={(e) => setEstado({ fuente: e.target.value })} className="bg-zinc-800 border border-zinc-700 rounded-lg p-1.5 text-xs text-white outline-none">
              {FUENTES.map((f) => <option key={f} value={f}>{f.split(',')[0]}</option>)}
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={negrita} onChange={(e) => setEstado({ negrita: e.target.checked })} className="accent-emerald-500" />
            Negrita
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={autoSize} onChange={(e) => setEstado({ autoSize: e.target.checked })} className="accent-emerald-500" />
            Tamaño Automático
          </label>
          <label className="flex flex-col gap-1 text-xs text-zinc-400 uppercase tracking-wider">
            Tamaño de Letra ({tamanoLetra || 80}px)
            <input type="range" min={24} max={120} step={2} value={tamanoLetra || 80} disabled={autoSize} onChange={(e) => setEstado({ tamanoLetra: Number(e.target.value) })} className={`w-40 accent-emerald-500 ${autoSize ? 'opacity-40 cursor-not-allowed' : ''}`} />
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={mayusculas} onChange={(e) => setEstado({ mayusculas: e.target.checked })} className="accent-emerald-500" />
            Siempre Mayúsculas
          </label>

          <label className="flex flex-col gap-1 text-xs text-zinc-400 uppercase tracking-wider">
            Color de Texto
            <input type="color" value={colorTexto} onChange={(e) => setEstado({ colorTexto: e.target.value })} className="w-9 h-8 rounded cursor-pointer bg-zinc-800 border border-zinc-700" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-zinc-400 uppercase tracking-wider">
            Color de Sombra
            <input type="color" value={colorSombra} onChange={(e) => setEstado({ colorSombra: e.target.value })} className="w-9 h-8 rounded cursor-pointer bg-zinc-800 border border-zinc-700" />
          </label>

          <label className="flex flex-col gap-1 text-xs text-zinc-400 uppercase tracking-wider">
            Margen Superior ({paddingSuperior}vh)
            <input type="range" min={2} max={20} value={paddingSuperior} onChange={(e) => setEstado({ paddingSuperior: Number(e.target.value) })} className="w-32 accent-emerald-500" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-zinc-400 uppercase tracking-wider">
            Margen Lateral ({paddingLateral}vw)
            <input type="range" min={2} max={20} value={paddingLateral} onChange={(e) => setEstado({ paddingLateral: Number(e.target.value) })} className="w-32 accent-emerald-500" />
          </label>

          <div className="flex items-center gap-3 text-xs text-zinc-400 uppercase tracking-wider">
            <span className="font-bold text-zinc-300">Contorno</span>
            <input type="range" min={0} max={4} step={1} value={strokeWidth} onChange={(e) => setEstado({ strokeWidth: Number(e.target.value) })} className="w-24 accent-emerald-500" />
            <span className="normal-case text-zinc-300 tabular-nums">{strokeWidth}px</span>
            <input type="color" value={strokeColor} onChange={(e) => setEstado({ strokeColor: e.target.value })} className="w-7 h-6 rounded cursor-pointer bg-zinc-800 border border-zinc-700" title="Color del contorno" />
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-400 uppercase tracking-wider">
            <span className="font-bold text-zinc-300">Vertical</span>
            <div className="flex rounded-lg overflow-hidden border border-zinc-700">
              <button type="button" onClick={() => setEstado({ alineacionVertical: 'top' })} className={`px-2.5 py-1.5 text-xs transition ${alineacionVertical === 'top' ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'}`}>Arriba</button>
              <button type="button" onClick={() => setEstado({ alineacionVertical: 'center' })} className={`px-2.5 py-1.5 text-xs transition ${alineacionVertical === 'center' ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'}`}>Centro</button>
              <button type="button" onClick={() => setEstado({ alineacionVertical: 'bottom' })} className={`px-2.5 py-1.5 text-xs transition ${alineacionVertical === 'bottom' ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'}`}>Abajo</button>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-zinc-400 uppercase tracking-wider">
            <span className="font-bold text-zinc-300">Iluminación</span>
            <input type="range" min={0} max={100} value={iluminacion ?? 100} onChange={(e) => setEstado({ iluminacion: Number(e.target.value) })} className="w-40 accent-emerald-500" />
            <span className="normal-case text-zinc-300 tabular-nums">{iluminacion ?? 100}%</span>
          </div>
          </div>
          </div>
          )}

          {settingsTab === 'acerca' && (
          <div className="p-5 max-h-[70vh] overflow-y-auto custom-scrollbar space-y-4">
            <div className="bg-zinc-800/40 border border-zinc-800 rounded-xl p-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 overflow-hidden"><img src="./icon.png" alt="Vision ICLVD" className="w-full h-full object-contain" /></div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-zinc-100">Vision ICLVD</h3>
                  <p className="text-xs text-zinc-400">v{versionApp || '1.1.0'} · Software profesional de proyección audiovisual offline &amp; online</p>
                </div>
              </div>
            </div>

            <div className="bg-zinc-800/40 border border-zinc-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <RotateCcw size={16} className="text-emerald-400" />
                <h4 className="text-sm font-bold text-zinc-100">Actualizaciones</h4>
              </div>
              <p className="text-xs text-zinc-400">
                Versión instalada: <span className="font-mono text-zinc-200">{versionApp || '—'}</span>
              </p>
              <button
                onClick={async () => {
                  const r = await window.electronAPI?.checkForUpdates?.();
                  if (r && r.error) mostrarAviso(r.error);
                  else if (r && !r.version) mostrarAviso('No hay actualizaciones disponibles en este momento');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-semibold transition"
              >
                <RotateCcw size={14} /> Buscar actualizaciones
              </button>
            </div>

            <div className="bg-zinc-800/40 border border-zinc-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <FolderOpen size={16} className="text-blue-400" />
                <h4 className="text-sm font-bold text-zinc-100">Respaldos</h4>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Exporta o restaura canciones e imágenes, o abre la carpeta de datos para respaldos manuales.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={async () => {
                    const r = await window.electronAPI?.exportBackup?.();
                    if (r && r.error) mostrarAviso('Error al exportar: ' + r.error);
                    else if (r && r.filePath) mostrarAviso('Respaldo exportado correctamente.');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-semibold transition"
                >
                  <FolderOpen size={14} /> Exportar Respaldo (.zip)
                </button>
                <button
                  onClick={async () => {
                    const r = await window.electronAPI?.importBackup?.();
                    if (r && r.error) mostrarAviso('Error al restaurar: ' + r.error);
                    else if (r && !r.canceled) mostrarAviso('Respaldo restaurado correctamente.');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-semibold transition"
                >
                  <FolderOpen size={14} /> Restaurar Respaldo (.zip)
                </button>
                <button
                  onClick={() => window.electronAPI?.openDataFolder?.()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-semibold transition"
                >
                  <FolderOpen size={14} /> Abrir carpeta de datos
                </button>
              </div>
            </div>

            <div className="bg-zinc-800/40 border border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Heart size={16} className="text-rose-400" />
                <h4 className="text-sm font-bold text-zinc-100">Apoyar este Proyecto</h4>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Si esta herramienta ha sido de bendición para tu congregación y deseas apoyar su mantenimiento y nuevas funciones, puedes realizar una ofrenda o donación voluntaria.
              </p>
              <button
                onClick={() => abrirEnlaceExterno(PAYPAL_URL)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0070ba] hover:bg-[#005ea6] text-white text-xs font-semibold transition"
              >
                Colaborar vía PayPal <ExternalLink size={14} />
              </button>

              <div className="border border-zinc-800 rounded-xl overflow-hidden">
                <button
                  onClick={() => setMostrarDatosBancarios(!mostrarDatosBancarios)}
                  className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-800/60 transition"
                >
                  <span className="inline-flex items-center gap-2"><QrCode size={15} /> Transferencia Bancaria / Código QR</span>
                  <ChevronRight size={15} className={`transition-transform ${mostrarDatosBancarios ? 'rotate-90' : ''}`} />
                </button>
                {mostrarDatosBancarios && (
                  <div className="px-4 py-4 border-t border-zinc-800 text-xs text-zinc-400 space-y-2">
                    <p className="text-zinc-300 font-semibold">Datos de cuenta (reservado):</p>
                    <p>Banco: [Nombre del banco]</p>
                    <p>Cuenta: [Número de cuenta]</p>
                    <p>Titular: [Nombre del titular]</p>
                    <p className="italic text-zinc-500">Este espacio está reservado para mostrar los datos de cuenta o un código QR de pago móvil.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* Modal: Nuevo Himnario */}
      {showHimnarioModal && (
        <div className="absolute inset-0 z-[60] bg-black/60 flex items-center justify-center" onClick={() => setShowHimnarioModal(false)}>
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl shadow-2xl p-6 w-[360px] space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-zinc-100">Nuevo Himnario</h3>
            <input
              autoFocus
              type="text"
              value={nuevoHimnarioNombre}
              onChange={(e) => setNuevoHimnarioNombre(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') confirmarCrearHimnario(); if (e.key === 'Escape') setShowHimnarioModal(false); }}
              placeholder="Nombre del nuevo himnario..."
              className="w-full bg-zinc-800/60 border border-zinc-700 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500"
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowHimnarioModal(false)} className="px-4 py-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-zinc-200 text-xs font-semibold transition">Cancelar</button>
              <button onClick={confirmarCrearHimnario} disabled={!nuevoHimnarioNombre.trim()} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition disabled:opacity-50">Crear</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Crear/Editar Canción */}
      {(showForm || editingSongIndex !== null) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => { setShowForm(false); setEditingSongIndex(null); }}>
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl w-full max-w-2xl p-6 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-zinc-100">{editingSongIndex !== null ? 'Editar Alabanza' : 'Nueva Alabanza'}</h3>
            <input value={songTitle} onChange={e => setSongTitle(e.target.value)} autoFocus className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 focus:border-blue-500 focus:outline-none" placeholder="Título..." />
            <div className="grid grid-cols-2 gap-2">
              <input value={songAuthor} onChange={e => setSongAuthor(e.target.value)} className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 focus:border-blue-500 focus:outline-none" placeholder="Autor..." />
              <input value={songNote} onChange={e => setSongNote(e.target.value)} className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 focus:border-blue-500 focus:outline-none" placeholder="Nota (Key)..." />
            </div>
            <div className="flex gap-2 items-center flex-wrap">
              <select value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)} className="flex-1 min-w-[180px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-zinc-100 focus:border-blue-500 focus:outline-none">
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={formDestination} onChange={e => setFormDestination(e.target.value)} className="w-44 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-zinc-100 focus:border-blue-500 focus:outline-none">
                <option value="Local">Local</option>
                {(songbooks || []).map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
              </select>
            </div>
            <textarea value={songLyrics} onChange={e => setSongLyrics(e.target.value)} rows={8} className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 focus:border-blue-500 focus:outline-none resize-none" placeholder="Escribe la letra aquí (doble salto para estrofa)..." />
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setShowForm(false); setEditingSongIndex(null); }} className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-4 py-2 rounded-xl transition">Cancelar</button>
              <button onClick={saveSong} disabled={!songTitle.trim() || !songLyrics.trim()} className="bg-blue-600 hover:bg-blue-500 text-white font-medium px-5 py-2 rounded-xl transition disabled:opacity-50">{editingSongIndex !== null ? 'Guardar cambios' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}

      {aviso && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[70] max-w-[90vw] px-4 py-2.5 rounded-xl bg-zinc-900/95 border border-amber-500/40 text-amber-200 text-sm shadow-2xl animate-in fade-in slide-in-from-bottom-2 line-clamp-2">
          {aviso}
        </div>
      )}
    </div>
  );
}

function PanelServicio({ cancionSeleccionada = null, onActivarItem = null, proyectorAbierto = false, onToggleProyector = null }) {
  const {
    texto, titulo, textoSecundario, tituloSecundario, etiquetaSeccion, fondo,
    ambientePreset, mostrarBarraInferior, isBlackout, showText, toggleText, mayusculas,
    listaCulto, quitarDeListaCulto, moverItemListaCulto, vaciarListaCulto,
    reemplazarListaCulto, modoImagen, iluminacion, alertaEmergencia, velocidadCintillo,
  } = useStore();

  // Guarda la lista de culto como respaldo (archivo JSON)
  const guardarLista = async () => {
    if (!window.electronAPI?.saveSetlist) return;
    const res = await window.electronAPI.saveSetlist(listaCulto);
    if (res && res.error) window.alert('No se pudo guardar la lista: ' + res.error);
  };

  // Carga una lista de culto desde un respaldo (archivo JSON)
  const cargarLista = async () => {
    if (!window.electronAPI?.loadSetlist) return;
    const res = await window.electronAPI.loadSetlist();
    if (!res) return;
    if (res.error) { window.alert('No se pudo cargar la lista: ' + res.error); return; }
    if (res.canceled) return;
    reemplazarListaCulto(res.data || []);
  };

  const isCustomImage = typeof fondo === 'string' && fondo.includes('url(');
  const useAmbient = !isCustomImage && ambientePreset && ambientePreset !== 'ninguno';
  const combinedTitle =
    titulo && tituloSecundario && tituloSecundario !== titulo
      ? `${titulo} · ${tituloSecundario}`
      : titulo;

  return (
    <>
      {/* Vista previa en tiempo real (estilo escenario moderno) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isBlackout ? 'bg-red-500' : 'bg-emerald-400 animate-pulse'}`} />
            Vista previa en tiempo real
          </h3>
          <button
            onClick={toggleText}
            title={showText ? 'Ocultar texto' : 'Mostrar texto'}
            className={`p-1.5 rounded-lg transition-colors ${showText ? 'text-emerald-400 bg-emerald-400/10' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <Type size={15}/>
          </button>
        </div>

        <div className="aspect-video w-full bg-black border border-white/[0.09] rounded-xl shadow-2xl overflow-hidden relative flex flex-col justify-center items-center p-3 text-center">
          <div
            className="absolute inset-0 flex flex-col justify-center items-center p-3 text-center preview-fondo"
            style={{
              background: useAmbient ? '#030507' : fondo,
              backgroundSize: modoImagen === 'cover' ? 'cover' : modoImagen === 'fill' ? '100% 100%' : 'contain',
            }}
          >
            {useAmbient && <AmbientBackground preset={ambientePreset} preview />}
            {!isBlackout && showText && (
              <div className="relative z-10 w-full break-words px-2">
                {combinedTitle && (
                  <div className="text-[9px] opacity-65 mb-1 uppercase tracking-[0.2em] text-white break-words">
                    {combinedTitle}
                  </div>
                )}
                <div className={`text-xs md:text-sm leading-snug font-extrabold text-white drop-shadow break-words line-clamp-4 ${mayusculas ? 'uppercase' : ''}`}>
                  {texto}
                </div>
                {textoSecundario && (
                  <>
                    <div className="w-8 h-px bg-emerald-300/40 mx-auto my-1.5" />
                    <div className="text-[10px] leading-snug text-white/75 italic break-words line-clamp-3">
                      {textoSecundario}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {!isBlackout && mostrarBarraInferior && (
            <div className="absolute bottom-1 left-2.5 right-2.5 z-10 flex items-center justify-between text-[7px] uppercase tracking-widest text-white/40 pointer-events-none">
              <span className="truncate max-w-[40%]">{etiquetaSeccion || (textoSecundario ? 'ES · EN' : '')}</span>
              <span className="truncate max-w-[45%]">{titulo}</span>
            </div>
          )}

          <div className="absolute inset-0 bg-black pointer-events-none" style={{ opacity: (100 - (iluminacion ?? 100)) / 100 }} />
          {alertaEmergencia?.visible && alertaEmergencia?.texto && (
            <div className="absolute bottom-1 left-1 right-1 z-20 overflow-hidden bg-amber-600/90 text-white rounded-md py-1">
              <div className="ticker-marquee" style={{ animationDuration: `${velocidadCintillo ?? 25}s` }}>
                <span className="text-[10px] font-bold tracking-wide px-3">⚠️ AVISO: {alertaEmergencia.texto}</span>
              </div>
            </div>
          )}
          {isBlackout && <div className="absolute inset-0 z-20 bg-black flex items-center justify-center text-[10px] font-bold text-red-500 uppercase tracking-widest">Pantalla a Negro</div>}
        </div>

        {/* Botón principal Proyectar (estilo esmeralda minimalista) */}
        {onToggleProyector && (
          <button
            onClick={onToggleProyector}
            className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold tracking-wide inline-flex items-center justify-center gap-2 transition border ${
              proyectorAbierto
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/30 shadow-[0_0_20px_rgba(16,185,129,0.18)]'
                : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 border-emerald-400/30 text-white shadow-lg shadow-emerald-600/20'
            }`}
          >
            <Monitor size={15} />
            {proyectorAbierto ? 'Proyector Activo (Clic para apagar)' : 'Proyectar en Pantalla'}
          </button>
        )}
      </div>

      {/* Lista de Culto (Setlist dinámico) */}
      <div className="bg-white/[0.025] rounded-2xl p-4 border border-white/[0.07] space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-zinc-200 uppercase flex items-center gap-2"><ListMusic size={14}/> Lista de Culto</h3>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-zinc-500 font-mono">{listaCulto.length} ITEMS</span>
            <button onClick={guardarLista} className="text-[10px] uppercase tracking-wider text-zinc-400 hover:text-white font-bold px-2 py-0.5 rounded border border-zinc-700 hover:bg-zinc-700/40 transition" title="Guardar Lista (respaldo)">
              Guardar
            </button>
            <button onClick={cargarLista} className="text-[10px] uppercase tracking-wider text-zinc-400 hover:text-white font-bold px-2 py-0.5 rounded border border-zinc-700 hover:bg-zinc-700/40 transition" title="Cargar Lista (respaldo)">
              Cargar
            </button>
            {listaCulto.length > 0 && (
              <button onClick={vaciarListaCulto} className="text-[10px] uppercase tracking-wider text-red-400 hover:text-red-300 font-bold px-2 py-0.5 rounded border border-red-500/30 hover:bg-red-500/10 transition" title="Vaciar toda la lista">
                Vaciar
              </button>
            )}
          </div>
        </div>
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
          {listaCulto.length === 0 ? (
            <div className="text-[11px] text-zinc-600 italic text-center py-4">Sin elementos en lista</div>
          ) : (
            listaCulto.map((item, i) => (
              <div key={item.id} className="bg-zinc-900/80 p-3 rounded-xl border border-zinc-800 hover:border-zinc-700 transition">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-zinc-500 w-4 text-right shrink-0">{i + 1}</span>
                  <button
                    onClick={() => onActivarItem && onActivarItem(item)}
                    className="flex-1 min-w-0 text-left"
                    title="Cargar en el visor central"
                  >
                    <span className="block text-sm font-medium text-zinc-200 truncate">{item.titulo}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 min-w-0">
                      <span className={`shrink-0 text-[9px] font-bold uppercase tracking-wide rounded px-1.5 py-0.5 ${tipoBadgeClassLista(item.tipo)}`}>{tipoLabelLista(item.tipo)}</span>
                      {item.subtitulo && <span className="text-[10px] text-zinc-500 truncate">{item.subtitulo}</span>}
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button onClick={() => moverItemListaCulto(item.id, -1)} disabled={i === 0} className="p-1 rounded text-zinc-400 hover:text-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed" title="Subir"><ChevronUp size={14}/></button>
                    <button onClick={() => moverItemListaCulto(item.id, 1)} disabled={i === listaCulto.length - 1} className="p-1 rounded text-zinc-400 hover:text-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed" title="Bajar"><ChevronDown size={14}/></button>
                    <button onClick={() => quitarDeListaCulto(item.id)} className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-700/50" title="Eliminar"><Trash2 size={14}/></button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Operador />} />
      <Route path="/projector" element={<ProyectorView />} />
    </Routes>
  );
}