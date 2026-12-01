import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  X,
  Download,
  Globe,
  Sparkles,
  Check,
  Loader2,
  Image as ImageIcon,
  Film,
  KeyRound,
  FolderOpen,
  ExternalLink,
} from 'lucide-react';

const PIXABAY_STORAGE_KEY = 'vision_iclvd_pixabay_key';

const PRESET_TOPICS = [
  { label: 'Cielos y Atardecer', query: 'sunset sky' },
  { label: 'Montañas', query: 'mountain sunrise' },
  { label: 'Bosque y Luz', query: 'forest sunlight' },
  { label: 'Océano Calmo', query: 'ocean horizon' },
  { label: 'Noche Estrellada', query: 'milky way' },
  { label: 'Cruz / Fe', query: 'cross sunset' },
  { label: 'Santa Cena', query: 'wheat bread' },
  { label: 'Abstracto Oscuro', query: 'dark bokeh' },
];

const BIBLICAL_TOPICS = [
  { label: '🗺️ Mapas de Israel', query: 'biblical israel canaan map' },
  { label: '⛵ Viajes de Pablo', query: 'paul missionary journeys map' },
  { label: '🏜️ Ruta del Éxodo', query: 'exodus sinai map' },
  { label: '⛺ Tabernáculo / Templo', query: 'tabernacle solomon temple' },
  { label: '🏛️ Jerusalén Antigua', query: 'ancient jerusalem temple' },
  { label: '📜 Pergaminos / Biblia', query: 'dead sea scrolls bible manuscript' },
  { label: '🌊 Mar de Galilea', query: 'sea of galilee israel' },
  { label: '🏔️ Monte Sinaí / Olivos', query: 'mount sinai olives jerusalem' },
];

const VIDEO_TOPICS = [
  { label: '☁️ Nubes en Movimiento', query: 'clouds sky timelapse' },
  { label: '✨ Partículas / Luz', query: 'abstract light particles' },
  { label: '🌊 Olas del Mar', query: 'ocean waves sunset' },
  { label: '🌌 Estrellas / Galaxia', query: 'night stars timelapse' },
  { label: '🔥 Fuego / Adoración', query: 'golden bokeh warm light' },
  { label: '🌲 Bosque y Sol', query: 'forest sunlight nature' },
];

export default function OnlineMediaModal({
  targetCategory = 'General',
  availableFolders = [],
  onImported,
  onUseImmediately,
  onClose,
  onNotify,
}) {
  const [mediaMode, setMediaMode] = useState('fondos'); // 'fondos' | 'biblia' | 'videos'
  const [query, setQuery] = useState('sunset sky');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadedIds, setDownloadedIds] = useState(new Set());
  const [pixabayActive, setPixabayActive] = useState(false);

  const [pixabayKey, setPixabayKey] = useState(() => {
    try { return window.localStorage.getItem(PIXABAY_STORAGE_KEY) || ''; } catch { return ''; }
  });
  const [showKeyConfig, setShowKeyConfig] = useState(false);

  const folderOptions = useMemo(() => {
    const base = new Set(['General', 'Fondos Online', 'Videos en Bucle', 'Enseñanza Bíblica']);
    for (const f of availableFolders || []) {
      if (f && f !== 'Todas' && f !== 'Todas las imágenes' && f !== '🎨 Fondos Sólidos' && f !== 'Papelería') {
        base.add(f);
      }
    }
    return Array.from(base);
  }, [availableFolders]);

  const initialFolder = useMemo(() => {
    if (
      targetCategory &&
      targetCategory !== 'Todas' &&
      targetCategory !== 'Todas las imágenes' &&
      targetCategory !== '🎨 Fondos Sólidos' &&
      targetCategory !== 'Papelería'
    ) {
      return targetCategory;
    }
    return 'General';
  }, [targetCategory]);

  const [selectedFolder, setSelectedFolder] = useState(initialFolder);

  const savePixabayKey = (val) => {
    setPixabayKey(val);
    try {
      if (val.trim()) window.localStorage.setItem(PIXABAY_STORAGE_KEY, val.trim());
      else window.localStorage.removeItem(PIXABAY_STORAGE_KEY);
    } catch {}
  };

  const runSearch = async (term, modeOverride = mediaMode, keyOverride = pixabayKey) => {
    const q = String(term || '').trim();
    if (!q) return;
    setLoading(true);
    setError('');
    const searchType = modeOverride === 'videos' ? 'video' : 'image';
    try {
      const api = window.electronAPI?.searchOnlineMedia;
      if (api) {
        const res = await api({ query: q, type: searchType, pixabayKey: String(keyOverride || '').trim() });
        setPixabayActive(Boolean(res?.pixabayActive));
        if (res?.error) {
          setError(res.error);
          setResults([]);
        } else {
          setResults(Array.isArray(res?.items) ? res.items : []);
          if (!res?.items?.length) {
            setError(
              searchType === 'video'
                ? 'No se encontraron videos para esa búsqueda. Prueba otra palabra o agrega tu clave gratuita de Pixabay.'
                : 'No se encontraron fondos panorámicos para esa búsqueda.'
            );
          }
        }
      } else {
        // Fallback en navegador (Openverse público CORS)
        const resp = await fetch(
          `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=24&aspect_ratio=wide&mature=false`
        );
        const data = await resp.json();
        const items = (data.results || [])
          .filter((r) => r.url && (r.width || 0) >= 800)
          .map((r) => ({
            id: r.id,
            title: r.title || 'Fondo HD',
            url: r.url,
            thumbnail: r.thumbnail || r.url,
            width: r.width || 0,
            height: r.height || 0,
            creator: r.creator || '',
            source: r.source || 'openverse',
            kind: 'image',
          }));
        setResults(items);
      }
    } catch {
      setError('Sin conexión a internet o servicio temporalmente no disponible.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch(query, 'fondos', pixabayKey);
  }, []);

  const handleDownload = async (item, applyNow = false) => {
    if (!window.electronAPI?.downloadOnlineMedia) {
      onNotify?.('La descarga directa está disponible en la aplicación de escritorio.');
      return;
    }
    setDownloadingId(item.id);
    try {
      const targetCat =
        selectedFolder ||
        (item.kind === 'video' ? 'Videos en Bucle' : mediaMode === 'biblia' ? 'Enseñanza Bíblica' : 'General');
      const res = await window.electronAPI.downloadOnlineMedia({
        url: item.url,
        title: item.title,
        category: targetCat,
        kind: item.kind || (mediaMode === 'videos' ? 'video' : 'image'),
        source: item.source || 'web',
        width: item.width,
        height: item.height,
      });
      if (res?.error) {
        onNotify?.('No se pudo descargar el recurso: ' + res.error);
        return;
      }
      if (res?.metadata) onImported?.(res.metadata);
      setDownloadedIds((prev) => new Set(prev).add(item.id));
      if (applyNow && res?.entry) {
        onUseImmediately?.(res.entry);
        onNotify?.(
          `${item.kind === 'video' ? 'Video' : 'Fondo'} guardado en «${targetCat}» y aplicado al proyector.`
        );
      } else {
        onNotify?.(`${item.kind === 'video' ? 'Video' : 'Fondo'} guardado en la carpeta «${targetCat}» (disponible offline).`);
      }
    } catch (err) {
      onNotify?.('Error descargando recurso: ' + (err?.message || err));
    } finally {
      setDownloadingId(null);
    }
  };

  const activeTopics =
    mediaMode === 'biblia' ? BIBLICAL_TOPICS : mediaMode === 'videos' ? VIDEO_TOPICS : PRESET_TOPICS;

  const openPixabayDocs = () => {
    const url = 'https://pixabay.com/api/docs/';
    if (window.electronAPI?.openExternal) window.electronAPI.openExternal(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#0d121c] border border-white/[0.1] rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-300">
              <Globe size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">Catálogo Online (Pixabay, Wikimedia, Openverse y NASA)</h3>
                {pixabayActive && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Pixabay Activo
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400">
                Fotos panorámicas 16:9, mapas bíblicos y videos en bucle libres de derechos — se descargan a tu PC para funcionar 100% sin internet.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowKeyConfig((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border transition ${
                pixabayKey
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : 'bg-white/[0.04] border-white/[0.1] text-zinc-300 hover:bg-white/[0.08]'
              }`}
              title="Conectar API Key gratuita de Pixabay para millones de fotos y videos HD"
            >
              <KeyRound size={13} />
              {pixabayKey ? 'Pixabay Conectado' : 'Conectar Pixabay'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Configuración opcional de API Key gratuita de Pixabay */}
        {showKeyConfig && (
          <div className="px-6 py-3 bg-emerald-950/25 border-b border-emerald-500/20 flex flex-wrap items-center gap-2.5">
            <div className="text-xs text-emerald-200 flex-1 min-w-[220px]">
              <strong className="text-white">Clave gratuita de Pixabay (opcional):</strong> activa búsquedas de fotos HD y videos MP4 en bucle directamente desde Pixabay.
              <button
                type="button"
                onClick={openPixabayDocs}
                className="ml-2 inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 underline"
              >
                Obtener clave gratis en pixabay.com <ExternalLink size={11} />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={pixabayKey}
                onChange={(e) => savePixabayKey(e.target.value)}
                placeholder="Pega tu Pixabay API Key aquí..."
                className="h-8 w-56 bg-zinc-950 border border-emerald-500/30 rounded-lg px-2.5 text-xs text-white font-mono outline-none focus:border-emerald-400"
              />
              <button
                type="button"
                onClick={() => {
                  setShowKeyConfig(false);
                  runSearch(query, mediaMode, pixabayKey);
                }}
                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
              >
                Aplicar y Buscar
              </button>
            </div>
          </div>
        )}

        {/* Buscador, pestañas y carpeta destino */}
        <div className="p-4 border-b border-white/[0.08] space-y-3 bg-zinc-950/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-zinc-900 border border-zinc-800 p-0.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setMediaMode('fondos');
                  setQuery('sunset sky');
                  runSearch('sunset sky', 'fondos');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  mediaMode === 'fondos'
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                🌄 Fondos HD
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaMode('videos');
                  setQuery('clouds sky timelapse');
                  setSelectedFolder('Videos en Bucle');
                  runSearch('clouds sky timelapse', 'videos');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  mediaMode === 'videos'
                    ? 'bg-purple-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                🎬 Videos en Bucle
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaMode('biblia');
                  setQuery('biblical israel canaan map');
                  setSelectedFolder('Enseñanza Bíblica');
                  runSearch('biblical israel canaan map', 'biblia');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  mediaMode === 'biblia'
                    ? 'bg-amber-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                🗺️ Mapas e Historia Bíblica
              </button>
            </div>

            {/* Selector de carpeta destino */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-400 inline-flex items-center gap-1">
                <FolderOpen size={13} className="text-amber-400" /> Guardar en:
              </span>
              <select
                value={selectedFolder}
                onChange={(e) => setSelectedFolder(e.target.value)}
                className="h-8 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 text-xs text-white outline-none focus:border-sky-500"
              >
                {folderOptions.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query, mediaMode);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mediaMode === 'biblia'
                    ? 'Buscar recursos bíblicos (ej. mapa Israel, Tabernáculo, viajes de Pablo, Jerusalén)...'
                    : mediaMode === 'videos'
                    ? 'Buscar videos de fondo (ej. nubes, cielo, luz, agua, fuego, estrellas)...'
                    : 'Buscar fondos (ej. cielo nubes, montañas amanecer, cruz, luz dorada, bosque)...'
                }
                className="w-full h-10 bg-zinc-900 border border-zinc-700 rounded-xl pl-10 pr-4 text-sm text-white outline-none focus:border-sky-500 transition"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-5 h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-2 transition disabled:opacity-50"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              Buscar
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {activeTopics.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => {
                  setQuery(t.query);
                  runSearch(t.query, mediaMode);
                }}
                className={`px-3 py-1 rounded-full border text-xs transition ${
                  mediaMode === 'biblia'
                    ? 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/25 text-amber-200'
                    : mediaMode === 'videos'
                    ? 'bg-purple-500/10 hover:bg-purple-500/20 border-purple-500/25 text-purple-200'
                    : 'bg-white/[0.04] hover:bg-sky-500/20 border-white/[0.08] hover:border-sky-500/40 text-zinc-300 hover:text-sky-200'
                }`}
              >
                <Sparkles size={11} className="inline mr-1 opacity-70" />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Galería de resultados */}
        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
          {loading ? (
            <div className="py-20 text-center text-zinc-400 space-y-2">
              <Loader2 size={28} className="animate-spin mx-auto text-sky-400" />
              <p className="text-sm">
                {mediaMode === 'videos'
                  ? 'Buscando videos en bucle de alta calidad...'
                  : 'Buscando fondos panorámicos de alta resolución...'}
              </p>
            </div>
          ) : error ? (
            <div className="py-16 text-center text-zinc-400 space-y-2">
              <ImageIcon size={32} className="mx-auto opacity-30" />
              <p className="text-sm">{error}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {results.map((item) => {
                const isDone = downloadedIds.has(item.id);
                const isBusy = downloadingId === item.id;
                const isHd = (item.width || 0) >= 1280;
                const isVid = item.kind === 'video';
                return (
                  <div
                    key={item.id}
                    className="group rounded-xl overflow-hidden border border-white/[0.08] bg-zinc-900/60 hover:border-sky-500/50 transition flex flex-col"
                  >
                    <div className="relative aspect-video bg-zinc-950 overflow-hidden flex items-center justify-center">
                      {item.thumbnail ? (
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                      ) : isVid ? (
                        <video
                          src={item.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon size={24} className="text-zinc-700" />
                      )}

                      {isVid ? (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono backdrop-blur-md bg-purple-950/85 text-purple-200 border border-purple-500/40 inline-flex items-center gap-1">
                          <Film size={10} /> VIDEO{item.duration ? ` · ${item.duration}s` : ''}
                        </span>
                      ) : item.width > 0 && item.height > 0 ? (
                        <span
                          className={`absolute top-2 left-2 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono backdrop-blur-md ${
                            isHd
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/30'
                              : 'bg-zinc-950/80 text-zinc-300 border border-zinc-700'
                          }`}
                        >
                          {isHd ? 'HD · ' : ''}{item.width}×{item.height}
                        </span>
                      ) : null}

                      {item.source === 'pixabay' || item.source === 'pixabay-video' ? (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-600/90 text-white">
                          Pixabay
                        </span>
                      ) : null}
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                      <div className="text-xs font-medium text-zinc-200 truncate" title={item.title}>
                        {item.title || (isVid ? 'Video en bucle' : 'Fondo panorámico')}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDownload(item, true)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition disabled:opacity-50"
                        >
                          {isBusy ? <Loader2 size={12} className="animate-spin" /> : isDone ? <Check size={12} /> : <Download size={12} />}
                          {isDone ? 'Usar' : 'Guardar y Usar'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDownload(item, false)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold transition disabled:opacity-50"
                          title={`Solo guardar en «${selectedFolder}»`}
                        >
                          <Download size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
