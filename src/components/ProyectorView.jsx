import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { useStore, PROJECTOR_SYNC_KEYS } from '../store';
import AmbientBackground from './AmbientBackground';

export const PROJECTOR_BROADCAST_CHANNEL = 'vision-iclvd-projector-v1';

function ProjectorClock() {
  const format = () =>
    new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: true });
  const [time, setTime] = useState(format);
  useEffect(() => {
    const id = setInterval(() => setTime(format()), 15000);
    return () => clearInterval(id);
  }, []);
  return <span className="tabular-nums">{time}</span>;
}

export default function ProyectorView() {
  const {
    texto,
    titulo,
    textoSecundario,
    tituloSecundario,
    etiquetaSeccion,
    fondo,
    ambientePreset,
    transicion,
    mostrarBarraInferior,
    isBlackout,
    showText,
    fuente,
    negrita,
    autoSize,
    tamanoLetra,
    mayusculas,
    colorTexto,
    colorSombra,
    paddingSuperior,
    paddingLateral,
    strokeWidth,
    strokeColor,
    alineacionVertical,
    alertaEmergencia,
    iluminacion,
    modoImagen,
    mostrarPieFoto,
    pieFoto,
    velocidadCintillo,
  } = useStore();

  const containerRef = useRef(null);
  const blockRef = useRef(null);
  const textRef = useRef(null);
  const subTextRef = useRef(null);
  const wordMeasureRef = useRef(null);
  const [fontSize, setFontSize] = useState(64);
  const [slideKey, setSlideKey] = useState(0);

  // Dispara animación discreta cuando cambia el contenido proyectado
  useEffect(() => {
    setSlideKey((k) => k + 1);
  }, [texto, textoSecundario, titulo]);

  // Sincronización dual:
  // 1) Offline / Escritorio: Electron IPC nativo
  // 2) Online / Navegador: BroadcastChannel entre pestañas
  useEffect(() => {
    const applyPayload = (data) => {
      if (!data || typeof data !== 'object') return;
      const patch = {};
      for (const k of PROJECTOR_SYNC_KEYS) {
        if (k in data) patch[k] = data[k];
      }
      if (Object.keys(patch).length > 0) {
        useStore.setState(patch);
      }
    };

    let offIpc = null;
    const api = window.electronAPI;
    if (api && typeof api.onProjectorUpdate === 'function') {
      offIpc = api.onProjectorUpdate(applyPayload);
    }

    let bc = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(PROJECTOR_BROADCAST_CHANNEL);
        bc.onmessage = (ev) => {
          const msg = ev.data;
          if (msg && msg.type === 'SYNC_STATE' && msg.payload) {
            applyPayload(msg.payload);
          }
        };
        // Pide el estado actual al operador (útil si el proyector web se abrió después)
        bc.postMessage({ type: 'REQUEST_STATE' });
      } catch { /* ignore */ }
    }

    return () => {
      if (offIpc) offIpc();
      if (bc) {
        try { bc.close(); } catch { /* ignore */ }
      }
    };
  }, []);

  const hasBilingual = Boolean(textoSecundario && String(textoSecundario).trim());

  // Auto-fit corregido: incluye mayusculas, strokeWidth y texto bilingüe (ES + EN)
  useLayoutEffect(() => {
    if (!autoSize) return;
    const container = containerRef.current;
    const block = blockRef.current;
    const el = textRef.current;
    if (!container || !block || !el) return;

    const fit = () => {
      const maxW = container.clientWidth;
      const maxH = container.clientHeight - (mostrarBarraInferior ? 56 : 0);
      const allWords = `${texto || ''} ${hasBilingual ? textoSecundario : ''}`.split(/\s+/).filter(Boolean);
      let palabraMasLarga = '';
      for (const p of allWords) {
        if (p.length > palabraMasLarga.length) palabraMasLarga = p;
      }
      const padX = (paddingLateral / 100) * maxW;
      const contentW = Math.max(200, maxW - 2 * padX);

      const mide = (size) => {
        el.style.fontSize = `${size}px`;
        if (subTextRef.current) {
          subTextRef.current.style.fontSize = `${Math.max(16, Math.round(size * 0.66))}px`;
        }
        if (wordMeasureRef.current && palabraMasLarga) {
          wordMeasureRef.current.style.fontSize = `${size}px`;
          wordMeasureRef.current.style.textTransform = mayusculas ? 'uppercase' : 'none';
          wordMeasureRef.current.textContent = palabraMasLarga;
          if (wordMeasureRef.current.offsetWidth > contentW + 2) return false;
        }
        return block.scrollHeight <= maxH + 2 && block.scrollWidth <= maxW + 2;
      };

      let lo = 18;
      let hi = hasBilingual ? 140 : 220;
      let best = lo;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (mide(mid)) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      setFontSize(best);
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(container);
    window.addEventListener('resize', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [
    texto,
    titulo,
    textoSecundario,
    tituloSecundario,
    hasBilingual,
    showText,
    autoSize,
    paddingSuperior,
    paddingLateral,
    fuente,
    negrita,
    mayusculas,
    strokeWidth,
    mostrarBarraInferior,
  ]);

  const fontSizePx = autoSize ? fontSize : (tamanoLetra || 76);
  const secondaryFontPx = Math.max(18, Math.round(fontSizePx * 0.66));
  const alignItems =
    alineacionVertical === 'top'
      ? 'flex-start'
      : alineacionVertical === 'bottom'
      ? 'flex-end'
      : 'center';
  const backgroundSize =
    modoImagen === 'cover' ? 'cover' : modoImagen === 'fill' ? '100% 100%' : 'contain';

  const transitionClass =
    transicion === 'slide'
      ? 'proj-enter-slide'
      : transicion === 'zoom'
      ? 'proj-enter-zoom'
      : transicion === 'fade'
      ? 'proj-enter-fade'
      : '';

  const isCustomImage = typeof fondo === 'string' && fondo.includes('url(');
  const useAmbient = !isCustomImage && ambientePreset && ambientePreset !== 'ninguno';

  const combinedTitle =
    titulo && tituloSecundario && tituloSecundario !== titulo
      ? `${titulo}  ·  ${tituloSecundario}`
      : titulo;

  return (
    <div
      ref={containerRef}
      onDoubleClick={() => window.electronAPI?.toggleProjectorFullscreen?.()}
      className="relative h-screen w-screen overflow-hidden bg-black select-none flex justify-center proyector-fondo"
      style={{
        background: useAmbient ? '#030507' : fondo,
        backgroundSize,
        color: colorTexto,
        alignItems,
      }}
    >
      {/* Capa de ambiente minimalista (ondas aurora GPU) */}
      {useAmbient && <AmbientBackground preset={ambientePreset} />}

      {/* Atenuador / Dimmer suave */}
      <div
        className="absolute inset-0 bg-black pointer-events-none transition-opacity duration-500"
        style={{ opacity: (100 - (iluminacion ?? 100)) / 100 }}
      />

      {/* Contenido principal proyectado */}
      <div
        ref={blockRef}
        className="relative z-10 w-full text-center break-normal transition-opacity duration-500 ease-out"
        style={{
          opacity: showText && !isBlackout ? 1 : 0,
          padding: `${paddingSuperior}vh ${paddingLateral}vw`,
          paddingBottom: mostrarBarraInferior ? `calc(${paddingSuperior}vh + 3.5rem)` : `${paddingSuperior}vh`,
          fontFamily: fuente,
          color: colorTexto,
        }}
      >
        {/* Medidor oculto para auto-fit exacto */}
        <span
          ref={wordMeasureRef}
          aria-hidden="true"
          style={{
            position: 'absolute',
            visibility: 'hidden',
            whiteSpace: 'nowrap',
            fontFamily: fuente,
            fontWeight: negrita ? 800 : 700,
            letterSpacing: '-0.02em',
            textTransform: mayusculas ? 'uppercase' : 'none',
          }}
        />

        <div key={slideKey} className={transitionClass}>
          {combinedTitle && (
            <h2
              className={`text-[2.6vh] font-semibold opacity-70 mb-[2.2vh] tracking-[0.24em] break-words ${
                mayusculas ? 'uppercase' : ''
              }`}
              style={{ textShadow: `0 2px 14px ${colorSombra}` }}
            >
              {combinedTitle}
            </h2>
          )}

          {/* Texto Principal (Español) */}
          <h1
            ref={textRef}
            style={{
              fontSize: `${fontSizePx}px`,
              lineHeight: hasBilingual ? 1.18 : 1.12,
              fontWeight: negrita ? 800 : 700,
              textShadow: `0 6px 26px ${colorSombra}, 0 0 48px rgba(0,0,0,0.65)`,
              WebkitTextStroke: strokeWidth > 0 ? `${strokeWidth}px ${strokeColor}` : undefined,
            }}
            className={`tracking-tight whitespace-pre-line break-words ${
              mayusculas ? 'uppercase' : ''
            }`}
          >
            {texto}
          </h1>

          {/* Texto Secundario Bilingüe (Inglés debajo) */}
          {hasBilingual && (
            <div className="mt-[2.6vh]">
              <div className="w-20 h-px bg-gradient-to-r from-transparent via-emerald-300/45 to-transparent mx-auto mb-[2.4vh]" />
              <p
                ref={subTextRef}
                style={{
                  fontSize: `${secondaryFontPx}px`,
                  lineHeight: 1.24,
                  fontWeight: 500,
                  textShadow: `0 4px 18px ${colorSombra}, 0 0 36px rgba(0,0,0,0.65)`,
                  WebkitTextStroke:
                    strokeWidth > 0
                      ? `${Math.max(0.5, strokeWidth * 0.6)}px ${strokeColor}`
                      : undefined,
                }}
                className="text-white/80 italic tracking-normal whitespace-pre-line break-words"
              >
                {textoSecundario}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Pie de foto opcional */}
      {!isBlackout && mostrarPieFoto && pieFoto && (
        <div className="absolute bottom-14 left-0 right-0 z-20 text-center px-6">
          <span className="inline-block bg-black/55 backdrop-blur-md border border-white/10 text-white/85 text-sm px-4 py-1.5 rounded-full">
            {pieFoto}
          </span>
        </div>
      )}

      {/* Barra inferior minimalista (estilo escenario/iglesia moderna) */}
      {!isBlackout && mostrarBarraInferior && (
        <div className="absolute bottom-0 left-0 right-0 z-20 px-10 py-4 flex items-center justify-between text-[1.45vh] tracking-[0.2em] uppercase text-white/45 pointer-events-none">
          <span className="truncate max-w-[32%]">
            {etiquetaSeccion || (hasBilingual ? 'ES · EN' : '')}
          </span>
          <span className="text-[1.2vh] tracking-[0.28em] text-white/25 font-medium hidden sm:inline">
            VISION ICLVD
          </span>
          <span className="flex items-center gap-4 truncate max-w-[36%] justify-end">
            {titulo && <span className="truncate text-white/55">{titulo}</span>}
            <ProjectorClock />
          </span>
        </div>
      )}

      {/* Capa de Blackout con fundido suave */}
      <div
        className="absolute inset-0 z-30 bg-black pointer-events-none transition-opacity duration-500 ease-in-out"
        style={{ opacity: isBlackout ? 1 : 0 }}
      />

      {/* Alerta de emergencia (cintillo en vivo) */}
      {alertaEmergencia?.visible && alertaEmergencia?.texto && (
        <div className="fixed bottom-4 left-6 right-6 z-50 overflow-hidden bg-amber-600/95 backdrop-blur-md border border-amber-300/30 text-white rounded-xl shadow-2xl py-3">
          <div className="ticker-marquee" style={{ animationDuration: `${velocidadCintillo ?? 25}s` }}>
            <span className="text-2xl font-bold tracking-wide px-8">
              ⚠️ AVISO: {alertaEmergencia.texto}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
