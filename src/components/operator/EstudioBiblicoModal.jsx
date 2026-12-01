import React, { useState, useEffect } from 'react';
import {
  BookOpen, FileText, X, Search, Sparkles, ListPlus, Play, Plus, Trash2, Bookmark, Loader2,
} from 'lucide-react';
import { useStore } from '../../store';

const STUDY_NOTES_KEY = 'vision_iclvd_pastor_study_v1';

function loadStudyOutline() {
  try {
    const raw = window.localStorage.getItem(STUDY_NOTES_KEY);
    return raw ? JSON.parse(raw) : { titulo: 'Bosquejo de Estudio', items: [] };
  } catch {
    return { titulo: 'Bosquejo de Estudio', items: [] };
  }
}

export default function EstudioBiblicoModal({
  initialBook = 'Juan',
  initialChapter = 3,
  initialVerse = 16,
  initialVerseText = '',
  onClose,
  onNotify,
}) {
  const enviarTexto = useStore((s) => s.enviarTexto);
  const agregarAListaCulto = useStore((s) => s.agregarAListaCulto);

  const [query, setQuery] = useState(`${initialBook} ${initialChapter}`);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [outline, setOutline] = useState(loadStudyOutline);
  const [noteInput, setNoteInput] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(STUDY_NOTES_KEY, JSON.stringify(outline));
    } catch {}
  }, [outline]);

  const buscarConexiones = async (q) => {
    const term = String(q || '').trim();
    if (!term) return;
    if (!window.electronAPI?.mensajes?.buscar) {
      setMatches([]);
      return;
    }
    setLoading(true);
    try {
      const res = await window.electronAPI.mensajes.buscar(term);
      setMatches(Array.isArray(res) ? res.slice(0, 30) : []);
    } catch {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    buscarConexiones(query);
  }, []);

  const addItemToOutline = (item) => {
    setOutline((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          ...item,
        },
      ],
    }));
    onNotify?.('Agregado al bosquejo de estudio.');
  };

  const removeOutlineItem = (id) => {
    setOutline((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== id),
    }));
  };

  const enviarBosquejoACulto = () => {
    if (!outline.items.length) {
      onNotify?.('Tu bosquejo está vacío.');
      return;
    }
    outline.items.forEach((it) => {
      agregarAListaCulto({
        tipo: it.tipo || 'mensaje',
        titulo: it.titulo,
        subtitulo: it.subtitulo || 'Estudio Pastoral',
        data: { texto: it.texto, tituloProyectado: it.titulo },
      });
    });
    onNotify?.(`${outline.items.length} elemento(s) enviados a la Lista de Culto.`);
  };

  const cleanSnippet = (s) => String(s || '').replace(/\[\[|\]\]/g, '');

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[86vh] bg-[#0b0f17] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-white/[0.08] bg-gradient-to-r from-emerald-500/10 via-transparent to-sky-500/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-300">
              <BookOpen size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Estudio Bíblico &amp; Conexiones con Folletos
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                  100% Offline
                </span>
              </h2>
              <p className="text-[11px] text-zinc-400">
                Descubre en qué folletos y párrafos se cita un pasaje bíblico y arma tu bosquejo para el culto.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Cuerpo en 2 columnas */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden min-h-0">
          {/* Izquierda (7 cols): Pasaje actual + Conexiones en Folletos */}
          <div className="lg:col-span-7 border-r border-white/[0.08] flex flex-col overflow-hidden">
            {initialVerseText && (
              <div className="p-4 border-b border-white/[0.08] bg-emerald-500/[0.05] space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                    📖 Pasaje Base: {initialBook} {initialChapter}:{initialVerse}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        addItemToOutline({
                          tipo: 'biblia',
                          titulo: `${initialBook} ${initialChapter}:${initialVerse}`,
                          subtitulo: 'Escritura Base',
                          texto: initialVerseText,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                    >
                      <Bookmark size={11} /> Al Bosquejo
                    </button>
                    <button
                      type="button"
                      onClick={() => enviarTexto(initialVerseText, `${initialBook} ${initialChapter}:${initialVerse}`, { etiquetaSeccion: 'BIBLIA' })}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                    >
                      <Play size={11} /> Proyectar
                    </button>
                  </div>
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">{initialVerseText}</p>
              </div>
            )}

            {/* Buscador de conexiones */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                buscarConexiones(query);
              }}
              className="p-3.5 border-b border-white/[0.08] flex gap-2 shrink-0 bg-zinc-950/40"
            >
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar cita o tema en los folletos (ej. Hebreos 11, Apocalipsis 10, fe perfecta)..."
                  className="w-full h-9 bg-zinc-900 border border-zinc-700 rounded-xl pl-9 pr-3 text-xs text-white outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="px-4 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                {loading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                Conectar
              </button>
            </form>

            {/* Resultados de Folletos relacionados */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 custom-scrollbar">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Folletos y Párrafos Relacionados ({matches.length})
              </div>
              {loading ? (
                <div className="py-12 text-center text-zinc-400 text-xs">
                  <Loader2 size={22} className="animate-spin mx-auto mb-2 text-emerald-400" />
                  Buscando conexiones en los folletos...
                </div>
              ) : matches.length === 0 ? (
                <div className="py-12 text-center text-zinc-500 text-xs">
                  No se encontraron menciones directas para «{query}». Prueba con solo el nombre del libro (ej. «{initialBook}») o una palabra clave del versículo.
                </div>
              ) : (
                matches.map((r, i) => {
                  const text = cleanSnippet(r.snippet || r.titulo);
                  const refTitle = `${r.codigo || ''} ${r.titulo || ''}${r.numero ? ` (Párr. ${r.numero})` : ''}`.trim();
                  return (
                    <div
                      key={`${r.id || r.mensaje_id}-${i}`}
                      className="p-3 rounded-xl bg-zinc-900/60 border border-white/[0.07] hover:border-emerald-500/35 transition space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-emerald-200">{r.titulo}</span>
                          <span className="ml-2 text-[10px] font-mono text-zinc-400">
                            {r.codigo || ''} {r.numero ? `· Párr. ${r.numero}` : ''} · {r.fecha || ''}
                          </span>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              addItemToOutline({
                                tipo: 'mensaje',
                                titulo: refTitle,
                                subtitulo: r.fecha || 'Folleto',
                                texto: text,
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-semibold inline-flex items-center gap-1 transition"
                          >
                            <Plus size={11} /> Bosquejo
                          </button>
                          <button
                            type="button"
                            onClick={() => enviarTexto(text, refTitle, { etiquetaSeccion: r.numero ? `Párr. ${r.numero}` : 'MENSAJE' })}
                            className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold transition"
                          >
                            Proyectar
                          </button>
                        </div>
                      </div>
                      {r.snippet && (
                        <p className="text-xs text-zinc-300 leading-relaxed">{text}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Derecha (5 cols): Cuaderno / Bosquejo de Estudio del Pastor */}
          <div className="lg:col-span-5 flex flex-col overflow-hidden bg-zinc-950/50">
            <div className="p-4 border-b border-white/[0.08] space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <FileText size={14} /> Bosquejo del Pastor ({outline.items.length})
                </span>
                <button
                  type="button"
                  onClick={enviarBosquejoACulto}
                  disabled={!outline.items.length}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition disabled:opacity-40"
                >
                  <ListPlus size={13} /> Enviar a Lista de Culto
                </button>
              </div>
              <input
                value={outline.titulo}
                onChange={(e) => setOutline((prev) => ({ ...prev, titulo: e.target.value }))}
                placeholder="Título del estudio o predicación..."
                className="w-full h-9 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs font-semibold text-white outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
              {outline.items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500 px-4">
                  <Bookmark size={28} className="opacity-25 mb-2" />
                  <p className="text-xs font-medium text-zinc-400">Tu bosquejo de estudio está vacío</p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Agrega versículos, citas conectadas de folletos o escribe notas personales abajo para preparar el culto.
                  </p>
                </div>
              ) : (
                outline.items.map((it, idx) => (
                  <div
                    key={it.id}
                    className="p-3 rounded-xl bg-zinc-900/70 border border-white/[0.07] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-zinc-100 truncate">
                        {idx + 1}. {it.titulo}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => enviarTexto(it.texto, it.titulo, { etiquetaSeccion: it.subtitulo || 'ESTUDIO' })}
                          className="px-2 py-0.5 rounded bg-emerald-600/20 hover:bg-emerald-600 text-emerald-200 hover:text-white text-[10px] font-bold transition"
                        >
                          Proyectar
                        </button>
                        <button
                          type="button"
                          onClick={() => removeOutlineItem(it.id)}
                          className="p-1 text-zinc-500 hover:text-red-400"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-zinc-300 leading-relaxed line-clamp-3">{it.texto}</p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!noteInput.trim()) return;
                addItemToOutline({
                  tipo: 'nota',
                  titulo: outline.titulo || 'Nota de Estudio',
                  subtitulo: 'Nota Pastoral',
                  texto: noteInput.trim(),
                });
                setNoteInput('');
              }}
              className="p-3 border-t border-white/[0.08] flex gap-2 shrink-0 bg-zinc-950/70"
            >
              <input
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Escribir nota o punto personal del estudio..."
                className="flex-1 h-9 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-white outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="px-3.5 h-9 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition"
              >
                + Nota
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
