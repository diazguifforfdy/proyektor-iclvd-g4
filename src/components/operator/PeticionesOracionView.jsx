import React, { useState, useEffect, useMemo } from 'react';
import {
  HeartHandshake,
  Plus,
  Printer,
  Monitor,
  Trash2,
  ClipboardPaste,
  CheckCircle2,
  Wifi,
  Sparkles,
  Check,
} from 'lucide-react';
import { useStore } from '../../store';
import {
  parsePrayerRequestsFromChat,
  buildPrayerCardsPdfHtml,
  detectPrayerCategory,
} from '../../utils/prayerParser';

const STORAGE_KEY = 'vision_iclvd_prayers_v1';
const CATEGORIAS = ['General', 'Salud', 'Familia', 'Trabajo', 'Viaje', 'Agradecimiento'];

function loadLocalPrayers() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function PeticionesOracionView({ remoteActive = false, onNotify }) {
  const { enviarTexto, planServicio } = useStore();

  const [prayers, setPrayers] = useState(loadLocalPrayers);
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('General');
  const [texto, setTexto] = useState('');
  const [origen, setOrigen] = useState('Cabina');

  const [showImportBox, setShowImportBox] = useState(false);
  const [rawChatText, setRawChatText] = useState('');
  const [filterMode, setFilterMode] = useState('pendientes'); // 'pendientes' | 'todas'
  const [exportingPdf, setExportingPdf] = useState(false);

  // Persistir localmente
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prayers));
    } catch {}
  }, [prayers]);

  // Sincronizar con peticiones entrantes por WiFi local (diáconos / ujieres / portal del pastor)
  useEffect(() => {
    const api = window.electronAPI?.remote;
    if (!api) return;
    api.getPrayers?.().then((res) => {
      if (Array.isArray(res?.prayers) && res.prayers.length) {
        setPrayers((prev) => {
          const ids = new Set(prev.map((p) => p.id));
          const incoming = res.prayers.filter((p) => !ids.has(p.id));
          return incoming.length ? [...incoming, ...prev] : prev;
        });
      }
    }).catch(() => {});

    const unsub = api.onPrayer?.((item) => {
      if (!item || !item.id) return;
      setPrayers((prev) => (prev.some((p) => p.id === item.id) ? prev : [item, ...prev]));
      onNotify?.(`🙏 Nueva petición recibida por WiFi de ${item.nombre}`);
    });
    return () => { if (typeof unsub === 'function') unsub(); };
  }, [onNotify]);

  const agregarManual = async (e) => {
    e?.preventDefault();
    const cleanText = texto.trim();
    if (!cleanText) return;
    const detectedCat = categoria === 'General' ? detectPrayerCategory(cleanText) : categoria;
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ts: Date.now(),
      hora: new Date().toTimeString().slice(0, 5),
      nombre: nombre.trim() || 'Hermano/a',
      categoria: detectedCat,
      texto: cleanText,
      origen,
      impresa: false,
      orada: false,
    };
    setPrayers((prev) => [item, ...prev]);
    window.electronAPI?.remote?.addPrayer?.(item).catch?.(() => {});
    setNombre('');
    setTexto('');
    setCategoria('General');
    onNotify?.(`Petición de «${item.nombre}» agregada.`);
  };

  const importarDesdeChat = () => {
    const parsed = parsePrayerRequestsFromChat(rawChatText);
    if (!parsed.length) {
      onNotify?.('No se detectaron peticiones válidas en el texto pegado.');
      return;
    }
    const now = Date.now();
    const hora = new Date(now).toTimeString().slice(0, 5);
    const created = parsed.map((p, idx) => ({
      id: `${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      ts: now + idx,
      hora,
      nombre: p.nombre,
      categoria: p.categoria,
      texto: p.texto,
      origen: p.origen,
      impresa: false,
      orada: false,
    }));
    setPrayers((prev) => [...created, ...prev]);
    setRawChatText('');
    setShowImportBox(false);
    onNotify?.(`Se importaron ${created.length} petición(es) desde chat.`);
  };

  const toggleFlag = (id, key) => {
    setPrayers((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [key]: !p[key] } : p))
    );
  };

  const eliminarUna = (id) => {
    setPrayers((prev) => prev.filter((p) => p.id !== id));
  };

  const limpiarOradas = () => {
    setPrayers((prev) => prev.filter((p) => !p.orada));
    onNotify?.('Peticiones marcadas como oradas limpiadas de la lista.');
  };

  const proyectarPeticion = (p) => {
    enviarTexto(
      `${p.texto}`,
      `Petición de Oración · ${p.nombre}`,
      { etiquetaSeccion: `🙏 ORACIÓN · ${p.categoria.toUpperCase()}`, tipoBitacora: 'otro' }
    );
    onNotify?.(`Proyectando petición de ${p.nombre}.`);
  };

  const proyectarListaReverente = () => {
    const pendientes = prayers.filter((p) => !p.orada).slice(0, 5);
    if (!pendientes.length) {
      onNotify?.('No hay peticiones pendientes para proyectar.');
      return;
    }
    const body = pendientes.map((p) => `• ${p.nombre}: ${p.texto}`).join('\n');
    enviarTexto(body, 'Motivos de Oración del Servicio', {
      etiquetaSeccion: '🙏 TIEMPO DE ORACIÓN',
      tipoBitacora: 'otro',
    });
    onNotify?.(`Proyectando ${pendientes.length} peticiones de oración.`);
  };

  const exportarPdf4PorHoja = async (soloNoImpresas = false) => {
    const subset = soloNoImpresas
      ? prayers.filter((p) => !p.impresa && !p.orada)
      : prayers.filter((p) => !p.orada);

    if (!subset.length) {
      onNotify?.('No hay peticiones pendientes para imprimir en PDF.');
      return;
    }

    const churchTitle = planServicio?.nombreServicio
      ? `${planServicio.nombreServicio} · Peticiones`
      : 'Tabernáculo · Peticiones de Oración';
    const html = buildPrayerCardsPdfHtml(subset, churchTitle);

    if (window.electronAPI?.exportServicePdf) {
      setExportingPdf(true);
      try {
        const res = await window.electronAPI.exportServicePdf({
          html,
          defaultFilename: `Peticiones-Oracion-4xA4-${new Date().toISOString().slice(0, 10)}.pdf`,
          dialogTitle: 'Guardar Peticiones de Oración (A4 en 4 tarjetas)',
          zeroMargins: true,
        });
        if (res?.ok) {
          const printedIds = new Set(subset.map((s) => s.id));
          setPrayers((prev) =>
            prev.map((p) => (printedIds.has(p.id) ? { ...p, impresa: true } : p))
          );
          onNotify?.(`PDF generado (${subset.length} tarjetas, 4 por hoja A4) listo para recortar y entregar al pastor.`);
        } else if (res?.error) {
          onNotify?.('Error generando PDF: ' + res.error);
        }
      } finally {
        setExportingPdf(false);
      }
    } else {
      // Fallback en navegador: abrir ventana de impresión directa
      const win = window.open('', '_blank', 'width=900,height=1100');
      if (win) {
        win.document.write(html);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 300);
      }
    }
  };

  const visiblePrayers = useMemo(() => {
    if (filterMode === 'pendientes') return prayers.filter((p) => !p.orada);
    return prayers;
  }, [prayers, filterMode]);

  const pendientesCount = useMemo(() => prayers.filter((p) => !p.orada).length, [prayers]);
  const noImpresasCount = useMemo(() => prayers.filter((p) => !p.impresa && !p.orada).length, [prayers]);

  return (
    <div className="space-y-4">
      {/* Cabecera y botones de acción principales */}
      <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-950/35 to-zinc-900/70 border border-emerald-500/25 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-300">
              <HeartHandshake size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Peticiones de Oración</h3>
              <p className="text-[11px] text-zinc-400">
                Recibe peticiones desde WhatsApp, Zoom o diáconos por WiFi · Imprime en hoja A4 dividida en 4 tarjetas recortables para el pastor.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 border ${
                remoteActive
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
            >
              <Wifi size={11} />
              {remoteActive ? 'WiFi Diáconos Activo' : 'WiFi Apagado'}
            </span>
            <button
              type="button"
              onClick={() => setShowImportBox((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition ${
                showImportBox
                  ? 'bg-sky-600 border-sky-500 text-white'
                  : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-200'
              }`}
            >
              <ClipboardPaste size={13} /> Pegar de WhatsApp / Zoom
            </button>
            <button
              type="button"
              disabled={exportingPdf || pendientesCount === 0}
              onClick={() => exportarPdf4PorHoja(false)}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-40"
              title="Genera un PDF tamaño A4 dividido en 4 tarjetas recortables (2×2 por hoja) con líneas punteadas"
            >
              <Printer size={13} /> PDF A4 (4 tarjetas/hoja)
            </button>
            {noImpresasCount > 0 && noImpresasCount < pendientesCount && (
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => exportarPdf4PorHoja(true)}
                className="px-2.5 py-1.5 rounded-xl bg-amber-600/25 hover:bg-amber-600/35 border border-amber-500/40 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 transition"
              >
                <Printer size={12} /> Solo nuevas ({noImpresasCount})
              </button>
            )}
          </div>
        </div>

        {/* Importador inteligente desde WhatsApp / Zoom */}
        {showImportBox && (
          <div className="p-3.5 rounded-xl bg-zinc-950/90 border border-sky-500/30 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-sky-200 inline-flex items-center gap-1.5">
                <Sparkles size={13} /> Importador Inteligente de Chat (WhatsApp & Zoom)
              </span>
              <span className="text-[10px] text-zinc-400">
                Pega mensajes copiados directo del chat: detectamos automáticamente nombre, motivo y categoría.
              </span>
            </div>
            <textarea
              rows={4}
              value={rawChatText}
              onChange={(e) => setRawChatText(e.target.value)}
              placeholder={`Ejemplos soportados:\n[19:05, 01/12/2026] Hna. María: Por favor oren por la salud de mi mamá\n19:08:12 From Hno. Carlos to Everyone: Petición por provisión y trabajo\nHno. Luis: Acción de gracias por viaje seguro`}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl p-2.5 text-xs text-white outline-none focus:border-sky-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setShowImportBox(false); setRawChatText(''); }}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={importarDesdeChat}
                disabled={!rawChatText.trim()}
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold disabled:opacity-40"
              >
                Importar Peticiones
              </button>
            </div>
          </div>
        )}

        {/* Formulario rápido de ingreso manual */}
        <form onSubmit={agregarManual} className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-1">
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre del hermano/a..."
            className="md:col-span-3 h-9 bg-zinc-950/80 border border-zinc-700 rounded-xl px-3 text-xs text-white outline-none focus:border-emerald-500"
          />
          <select
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            className="md:col-span-2 h-9 bg-zinc-950/80 border border-zinc-700 rounded-xl px-2 text-xs text-zinc-200 outline-none focus:border-emerald-500"
          >
            {CATEGORIAS.map((c) => (
              <option key={c} value={c} className="bg-zinc-900">{c}</option>
            ))}
          </select>
          <select
            value={origen}
            onChange={(e) => setOrigen(e.target.value)}
            className="md:col-span-2 h-9 bg-zinc-950/80 border border-zinc-700 rounded-xl px-2 text-xs text-zinc-200 outline-none focus:border-emerald-500"
          >
            <option value="Cabina" className="bg-zinc-900">Cabina</option>
            <option value="WhatsApp" className="bg-zinc-900">WhatsApp</option>
            <option value="Zoom" className="bg-zinc-900">Zoom</option>
            <option value="Diáconos" className="bg-zinc-900">Diáconos</option>
          </select>
          <input
            type="text"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Escribe el motivo de oración..."
            className="md:col-span-3 h-9 bg-zinc-950/80 border border-zinc-700 rounded-xl px-3 text-xs text-white outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={!texto.trim()}
            className="md:col-span-2 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition disabled:opacity-40"
          >
            <Plus size={14} /> Agregar
          </button>
        </form>
      </div>

      {/* Barra de filtros y proyección grupal */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-zinc-900 border border-zinc-800 p-0.5">
          <button
            type="button"
            onClick={() => setFilterMode('pendientes')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
              filterMode === 'pendientes' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Pendientes ({pendientesCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('todas')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
              filterMode === 'todas' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Todas ({prayers.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={proyectarListaReverente}
            disabled={pendientesCount === 0}
            className="px-3 py-1.5 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-40"
          >
            <Monitor size={13} /> Proyectar Lista
          </button>
          {prayers.some((p) => p.orada) && (
            <button
              type="button"
              onClick={limpiarOradas}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition"
            >
              Limpiar oradas
            </button>
          )}
        </div>
      </div>

      {/* Lista de tarjetas de peticiones */}
      {visiblePrayers.length === 0 ? (
        <div className="p-8 rounded-2xl bg-zinc-900/40 border border-dashed border-zinc-800 text-center space-y-2">
          <HeartHandshake size={28} className="mx-auto text-zinc-600" />
          <p className="text-sm font-semibold text-zinc-300">No hay peticiones de oración registradas</p>
          <p className="text-xs text-zinc-500">
            Agrega peticiones arriba, pega un bloque de mensajes de WhatsApp o Zoom, o recíbelas en vivo desde los celulares de los diáconos por WiFi.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {visiblePrayers.map((p) => (
            <div
              key={p.id}
              className={`p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2.5 ${
                p.orada
                  ? 'bg-zinc-900/30 border-zinc-800/70 opacity-65'
                  : 'bg-zinc-900/75 border-white/[0.08] hover:border-emerald-500/35'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-white truncate">🙏 {p.nombre}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                      {p.categoria}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                    {p.origen} · {p.hora}
                  </span>
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap">{p.texto}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleFlag(p.id, 'impresa')}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border transition ${
                      p.impresa
                        ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                        : 'bg-zinc-800/70 border-zinc-700 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Printer size={10} /> {p.impresa ? 'Impresa' : 'Sin imprimir'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFlag(p.id, 'orada')}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border transition ${
                      p.orada
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-zinc-800/70 border-zinc-700 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {p.orada ? <CheckCircle2 size={10} /> : <Check size={10} />}
                    {p.orada ? 'Orada' : 'Marcar orada'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => proyectarPeticion(p)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                    title="Proyectar esta petición en la pantalla"
                  >
                    <Monitor size={11} /> Proyectar
                  </button>
                  <button
                    type="button"
                    onClick={() => eliminarUna(p.id)}
                    className="p-1.5 rounded-lg bg-zinc-800 hover:bg-red-500/25 text-zinc-400 hover:text-red-300 transition"
                    title="Quitar petición"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
