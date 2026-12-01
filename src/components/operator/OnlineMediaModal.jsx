import React, { useState, useEffect } from 'react';
import { Search, X, Download, Globe, Sparkles, Check, Loader2, Image as ImageIcon } from 'lucide-react';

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

export default function OnlineMediaModal({
  targetCategory = 'Fondos de paisajes',
  onImported,
  onUseImmediately,
  onClose,
  onNotify,
}) {
  const [mediaMode, setMediaMode] = useState('fondos'); // 'fondos' | 'biblia'
  const [query, setQuery] = useState('sunset sky');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadedIds, setDownloadedIds] = useState(new Set());

  const runSearch = async (term) => {
    const q = String(term || '').trim();
    if (!q) return;
    setLoading(true);
    setError('');
    try {
      const api = window.electronAPI?.searchOnlineMedia;
      if (api) {
        const res = await api(q);
        if (res?.error) {
          setError(res.error);
          setResults([]);
        } else {
          setResults(Array.isArray(res?.items) ? res.items : []);
          if (!res?.items?.length) setError('No se encontraron fondos panorámicos para esa búsqueda.');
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
          }));
        setResults(items);
      }
    } catch (err) {
      setError('Sin conexión a internet o servicio temporalmente no disponible.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch(query);
  }, []);

  const handleDownload = async (item, applyNow = false) => {
    if (!window.electronAPI?.downloadOnlineMedia) {
      onNotify?.('La descarga directa está disponible en la aplicación de escritorio.');
      return;
    }
    setDownloadingId(item.id);
    try {
      const res = await window.electronAPI.downloadOnlineMedia({
        url: item.url,
        title: item.title,
        category: targetCategory === 'Todas' || targetCategory === '🎨 Fondos Sólidos' ? 'Fondos Online' : targetCategory,
        width: item.width,
        height: item.height,
      });
      if (res?.error) {
        onNotify?.('No se pudo descargar la imagen: ' + res.error);
        return;
      }
      if (res?.metadata) onImported?.(res.metadata);
      setDownloadedIds((prev) => new Set(prev).add(item.id));
      if (applyNow && res?.entry) {
        onUseImmediately?.(res.entry);
        onNotify?.('Fondo descargado y aplicado al proyector (disponible offline).');
      } else {
        onNotify?.('Fondo guardado en tu galería local (disponible sin internet).');
      }
    } catch (err) {
      onNotify?.('Error descargando fondo: ' + (err?.message || err));
    } finally {
      setDownloadingId(null);
    }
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
              <h3 className="text-base font-bold text-white">Buscar Fondos HD en Línea</h3>
              <p className="text-[11px] text-zinc-400">
                Imágenes panorámicas 16:9 libres de derechos — se descargan a tu PC para funcionar 100% sin internet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Buscador y categorías rápidas */}
        <div className="p-4 border-b border-white/[0.08] space-y-3 bg-zinc-950/40">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-zinc-900 border border-zinc-800 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setMediaMode('fondos');
                  setQuery('sunset sky');
                  runSearch('sunset sky');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  mediaMode === 'fondos'
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                🌄 Fondos de Proyección HD
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaMode('biblia');
                  setQuery('biblical israel canaan map');
                  runSearch('biblical israel canaan map');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  mediaMode === 'biblia'
                    ? 'bg-amber-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                🗺️ Enseñanza Bíblica (Mapas e Historia)
              </button>
            </div>
            <span className="text-[11px] text-zinc-500">
              {mediaMode === 'biblia'
                ? 'Mapas bíblicos, Tabernáculo, Viajes de Pablo y escenas históricas libres de derechos.'
                : 'Fondos panorámicos 16:9 libres de derechos para alabanzas, Biblia y sermones.'}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query);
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
            {(mediaMode === 'biblia' ? BIBLICAL_TOPICS : PRESET_TOPICS).map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => {
                  setQuery(t.query);
                  runSearch(t.query);
                }}
                className={`px-3 py-1 rounded-full border text-xs transition ${
                  mediaMode === 'biblia'
                    ? 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/25 text-amber-200'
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
              <p className="text-sm">Buscando fondos panorámicos de alta resolución...</p>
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
                return (
                  <div
                    key={item.id}
                    className="group rounded-xl overflow-hidden border border-white/[0.08] bg-zinc-900/60 hover:border-sky-500/50 transition flex flex-col"
                  >
                    <div className="relative aspect-video bg-zinc-950 overflow-hidden">
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      {item.width > 0 && item.height > 0 && (
                        <span
                          className={`absolute top-2 left-2 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono backdrop-blur-md ${
                            isHd
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/30'
                              : 'bg-zinc-950/80 text-zinc-300 border border-zinc-700'
                          }`}
                        >
                          {isHd ? 'HD · ' : ''}{item.width}×{item.height}
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                      <div className="text-xs font-medium text-zinc-200 truncate" title={item.title}>
                        {item.title || 'Fondo panorámico'}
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
                          title="Solo guardar en galería local"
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
