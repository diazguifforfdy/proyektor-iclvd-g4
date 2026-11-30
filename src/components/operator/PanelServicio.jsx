import React, { useMemo } from 'react';
import {
  Type, Monitor, ListMusic, ChevronUp, ChevronDown, Trash2, Maximize2, Wifi, Clock,
} from 'lucide-react';
import { useStore } from '../../store';
import AmbientBackground from '../AmbientBackground';
import { tipoLabelLista, tipoBadgeClassLista } from '../../utils/songUtils';
import { stripChords } from '../../utils/chords';

function addMinutes(hhmm, deltaMin) {
  const [hStr, mStr] = String(hhmm || '19:00').split(':');
  const total = ((parseInt(hStr, 10) || 19) * 60 + (parseInt(mStr, 10) || 0) + deltaMin) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function PanelServicio({
  onActivarItem = null,
  proyectorAbierto = false,
  onToggleProyector = null,
  remoteActive = false,
  remoteClientsCount = 0,
  onOpenRemoteSettings = null,
  onOpenPlanTab = null,
}) {
  const {
    texto, titulo, textoSecundario, tituloSecundario, etiquetaSeccion, fondo,
    ambientePreset, mostrarBarraInferior, isBlackout, showText, toggleText, mayusculas,
    alineacionHorizontal, mostrarGuiasSeguras,
    listaCulto, planServicio, quitarDeListaCulto, moverItemListaCulto, vaciarListaCulto,
    reemplazarListaCulto, modoImagen, iluminacion, alertaEmergencia, velocidadCintillo,
  } = useStore();

  const guardarLista = async () => {
    if (!window.electronAPI?.saveSetlist) return;
    const res = await window.electronAPI.saveSetlist(listaCulto);
    if (res && res.error) window.alert('No se pudo guardar la lista: ' + res.error);
  };

  const cargarLista = async () => {
    if (!window.electronAPI?.loadSetlist) return;
    const res = await window.electronAPI.loadSetlist();
    if (!res) return;
    if (res.error) { window.alert('No se pudo cargar la lista: ' + res.error); return; }
    if (res.canceled) return;
    reemplazarListaCulto(res.data || []);
  };

  const textoLimpio = useMemo(() => stripChords(texto || ''), [texto]);
  const textoSecLimpio = useMemo(() => stripChords(textoSecundario || ''), [textoSecundario]);

  const isCustomImage = typeof fondo === 'string' && fondo.includes('url(');
  const useAmbient = !isCustomImage && ambientePreset && ambientePreset !== 'ninguno';
  const combinedTitle =
    titulo && tituloSecundario && tituloSecundario !== titulo
      ? `${titulo} · ${tituloSecundario}`
      : titulo;

  // Horarios acumulados del cronograma
  const scheduleSlots = useMemo(() => {
    let acc = 0;
    const start = planServicio?.horaInicio || '19:00';
    return listaCulto.map((it) => {
      const slot = addMinutes(start, acc);
      acc += Number(it.duracionMin) || 5;
      return slot;
    });
  }, [listaCulto, planServicio?.horaInicio]);

  const textAlignClass =
    alineacionHorizontal === 'left'
      ? 'text-left'
      : alineacionHorizontal === 'right'
      ? 'text-right'
      : 'text-center';

  return (
    <>
      {/* Vista previa en tiempo real */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isBlackout ? 'bg-red-500' : 'bg-emerald-400 animate-pulse'}`} />
            Vista previa en tiempo real
          </h3>
          <div className="flex items-center gap-1">
            {proyectorAbierto && window.electronAPI?.toggleProjectorFullscreen && (
              <button
                onClick={() => window.electronAPI.toggleProjectorFullscreen()}
                title="Alternar pantalla completa del proyector (F11)"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <Maximize2 size={14} />
              </button>
            )}
            <button
              onClick={toggleText}
              title={showText ? 'Ocultar texto' : 'Mostrar texto'}
              className={`p-1.5 rounded-lg transition-colors ${showText ? 'text-emerald-400 bg-emerald-400/10' : 'text-zinc-500 hover:text-zinc-300'}`}
            >
              <Type size={15} />
            </button>
          </div>
        </div>

        <div className="aspect-video w-full bg-black border border-white/[0.09] rounded-xl shadow-2xl overflow-hidden relative flex flex-col justify-center items-center p-3 text-center">
          <div
            className="absolute inset-0 flex flex-col justify-center items-center p-3 preview-fondo"
            style={{
              background: useAmbient ? '#030507' : fondo,
              backgroundSize: modoImagen === 'cover' ? 'cover' : modoImagen === 'fill' ? '100% 100%' : 'contain',
            }}
          >
            {useAmbient && <AmbientBackground preset={ambientePreset} preview />}
            {mostrarGuiasSeguras && (
              <div className="absolute inset-0 z-20 pointer-events-none">
                <div className="absolute border border-dashed border-amber-400/50" style={{ inset: '5%' }} />
                <div className="absolute border border-dashed border-emerald-400/55" style={{ inset: '10%' }} />
              </div>
            )}
            {!isBlackout && showText && (
              <div className={`relative z-10 w-full break-words px-2 ${textAlignClass}`}>
                {combinedTitle && (
                  <div className="text-[9px] opacity-65 mb-1 uppercase tracking-[0.2em] text-white break-words">
                    {combinedTitle}
                  </div>
                )}
                <div className={`text-xs md:text-sm leading-snug font-extrabold text-white drop-shadow break-words line-clamp-4 ${mayusculas ? 'uppercase' : ''}`}>
                  {textoLimpio}
                </div>
                {textoSecLimpio && (
                  <>
                    <div className="w-8 h-px bg-emerald-300/40 mx-auto my-1.5" />
                    <div className="text-[10px] leading-snug text-white/75 italic break-words line-clamp-3">
                      {textoSecLimpio}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {!isBlackout && mostrarBarraInferior && (
            <div className="absolute bottom-1 left-2.5 right-2.5 z-10 flex items-center justify-between text-[7px] uppercase tracking-widest text-white/40 pointer-events-none">
              <span className="truncate max-w-[40%]">{etiquetaSeccion || (textoSecLimpio ? 'ES · EN' : '')}</span>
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
          {isBlackout && (
            <div className="absolute inset-0 z-20 bg-black flex items-center justify-center text-[10px] font-bold text-red-500 uppercase tracking-widest">
              Pantalla a Negro
            </div>
          )}
        </div>

        {/* Botón principal Proyectar */}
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

        {/* Indicador rápido de Control Remoto WiFi */}
        {onOpenRemoteSettings && (
          <button
            type="button"
            onClick={onOpenRemoteSettings}
            className={`w-full py-2 px-3 rounded-xl text-[11px] font-semibold inline-flex items-center justify-between transition border ${
              remoteActive
                ? 'bg-amber-500/10 border-amber-500/35 text-amber-200 hover:bg-amber-500/20'
                : 'bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Wifi size={13} className={remoteActive ? 'text-amber-400' : 'text-zinc-500'} />
              {remoteActive ? 'Control Móvil / Atril Activo' : 'Conectar Celular / Tablet (WiFi)'}
            </span>
            <span className="text-[10px] font-mono opacity-80">
              {remoteActive ? `${remoteClientsCount} disp.` : 'QR →'}
            </span>
          </button>
        )}
      </div>

      {/* Lista de Culto (Setlist + Horario) */}
      <div className="bg-white/[0.025] rounded-2xl p-4 border border-white/[0.07] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenPlanTab}
            className="text-xs font-bold text-zinc-200 hover:text-emerald-300 uppercase flex items-center gap-2 transition"
            title="Abrir Plan de Servicio completo"
          >
            <ListMusic size={14} /> Lista de Culto
          </button>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-zinc-500 font-mono">{listaCulto.length}</span>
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
              <div key={item.id} className="bg-zinc-900/80 p-2.5 rounded-xl border border-zinc-800 hover:border-zinc-700 transition">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-amber-300/80 shrink-0 flex items-center gap-0.5">
                    <Clock size={9} className="opacity-60" />{scheduleSlots[i]}
                  </span>
                  <button
                    onClick={() => onActivarItem && onActivarItem(item)}
                    className="flex-1 min-w-0 text-left"
                    title="Cargar en el visor central"
                  >
                    <span className="block text-xs font-medium text-zinc-200 truncate">{item.titulo}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 min-w-0">
                      <span className={`shrink-0 text-[9px] font-bold uppercase tracking-wide rounded px-1.5 py-0.5 ${tipoBadgeClassLista(item.tipo)}`}>{tipoLabelLista(item.tipo)}</span>
                      {item.responsable && <span className="text-[10px] text-emerald-300/80 truncate">{item.responsable}</span>}
                      {!item.responsable && item.subtitulo && <span className="text-[10px] text-zinc-500 truncate">{item.subtitulo}</span>}
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button onClick={() => moverItemListaCulto(item.id, -1)} disabled={i === 0} className="p-1 rounded text-zinc-400 hover:text-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed" title="Subir"><ChevronUp size={13} /></button>
                    <button onClick={() => moverItemListaCulto(item.id, 1)} disabled={i === listaCulto.length - 1} className="p-1 rounded text-zinc-400 hover:text-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed" title="Bajar"><ChevronDown size={13} /></button>
                    <button onClick={() => quitarDeListaCulto(item.id)} className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-700/50" title="Eliminar"><Trash2 size={13} /></button>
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
