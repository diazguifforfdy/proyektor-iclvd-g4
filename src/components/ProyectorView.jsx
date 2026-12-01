import React, { useState, useEffect, useRef, useLayoutEffect, useMemo } from 'react';
import { useStore, PROJECTOR_SYNC_KEYS } from '../store';
import BackgroundMediaLayer from './BackgroundMediaLayer';
import { stripChords } from '../utils/chords';

export const PROJECTOR_BROADCAST_CHANNEL = 'vision-iclvd-projector-v1';

function hexToRgba(hex, alpha = 0.85) {
  const clean = String(hex || '#000000').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return `rgba(0,0,0,${alpha})`;
}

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
    tamanoMaximoAuto,
    mayusculas,
    colorTexto,
    colorSombra,
    sombraBlur,
    sombraOpacidad,
    interlineado,
    paddingSuperior,
    paddingLateral,
    strokeWidth,
    strokeColor,
    alineacionVertical,
    alineacionHorizontal,
    aspectRatio,
    mostrarGuiasSeguras,
    alertaEmergencia,
    iluminacion,
    modoImagen,
    mostrarPieFoto,
    pieFoto,
    velocidadCintillo,
  } = useStore();

  const canvasRef = useRef(null);
  const blockRef = useRef(null);
  const animRef = useRef(null);
  const textRef = useRef(null);
  const subTextRef = useRef(null);
  const wordMeasureRef = useRef(null);
  const [fontSize, setFontSize] = useState(48);

  // Limpia cualquier etiqueta de acordes [G], [Am7] antes de proyectar al público
  const textoLimpio = useMemo(() => stripChords(texto || ''), [texto]);
  const textoSecundarioLimpio = useMemo(() => stripChords(textoSecundario || ''), [textoSecundario]);
  const hasBilingual = Boolean(textoSecundarioLimpio && textoSecundarioLimpio.trim());

  // Animación GPU suave sin desmontar el nodo DOM (evita referencias obsoletas en ResizeObserver)
  useEffect(() => {
    const el = animRef.current;
    if (!el || typeof el.animate !== 'function' || transicion === 'none') return;
    try {
      if (transicion === 'slide') {
        el.animate(
          [
            { opacity: 0, transform: 'translate3d(0, 14px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          ],
          { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      } else if (transicion === 'rise') {
        el.animate(
          [
            { opacity: 0, transform: 'translate3d(0, 26px, 0) scale(0.99)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
          ],
          { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
        );
      } else if (transicion === 'blur-in') {
        el.animate(
          [
            { opacity: 0, filter: 'blur(10px)', transform: 'scale(1.015)' },
            { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
          ],
          { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      } else if (transicion === 'zoom') {
        el.animate(
          [
            { opacity: 0, transform: 'scale(0.975)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      } else {
        el.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 340,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        });
      }
    } catch { /* ignore */ }
  }, [textoLimpio, textoSecundarioLimpio, titulo, transicion]);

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

  // Auto-fit blindado: lee refs en vivo, descuenta barra inferior y márgenes de seguridad,
  // evita palabras partidas y restaura el tamaño ganador exacto en el DOM.
  useLayoutEffect(() => {
    if (!autoSize) return;
    let cancelled = false;

    const fit = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      const block = blockRef.current;
      const el = textRef.current;
      if (!canvas || !block || !el) return;

      const maxW = canvas.clientWidth;
      const maxH = canvas.clientHeight;
      if (maxW < 40 || maxH < 40) return;

      const bottomReserve = mostrarBarraInferior ? Math.max(44, Math.round(maxH * 0.08)) : 0;
      const safeH = Math.max(60, maxH - bottomReserve - 10);

      const allWords = `${textoLimpio} ${hasBilingual ? textoSecundarioLimpio : ''}`
        .split(/\s+/)
        .filter(Boolean);
      let palabraMasLarga = '';
      for (const p of allWords) {
        if (p.length > palabraMasLarga.length) palabraMasLarga = p;
      }

      const padX = ((paddingLateral ?? 8) / 100) * maxW;
      const contentW = Math.max(120, maxW - 2 * padX - 8);

      // Techo adaptativo según la altura real de la ventana y preferencia del operador
      const prefMax = Number(tamanoMaximoAuto) || 112;
      const viewportCap = Math.max(36, Math.round(maxH * (hasBilingual ? 0.13 : 0.17)));
      const hiLimit = Math.min(prefMax, viewportCap);

      const applySize = (size) => {
        el.style.fontSize = `${size}px`;
        if (subTextRef.current) {
          subTextRef.current.style.fontSize = `${Math.max(14, Math.round(size * 0.65))}px`;
        }
      };

      const mide = (size) => {
        applySize(size);
        if (wordMeasureRef.current && palabraMasLarga) {
          wordMeasureRef.current.style.fontSize = `${size}px`;
          wordMeasureRef.current.style.textTransform = mayusculas ? 'uppercase' : 'none';
          wordMeasureRef.current.textContent = palabraMasLarga;
          if (wordMeasureRef.current.offsetWidth > contentW) return false;
        }
        return block.scrollHeight <= safeH && block.scrollWidth <= maxW + 1;
      };

      let lo = 14;
      let hi = Math.max(lo, hiLimit);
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

      // Aplica explícitamente el tamaño óptimo en el DOM (incluso si state no cambia)
      applySize(best);
      setFontSize(best);
    };

    fit();
    const rafId = requestAnimationFrame(fit);

    const canvas = canvasRef.current;
    const ro = canvas ? new ResizeObserver(fit) : null;
    if (ro && canvas) ro.observe(canvas);
    window.addEventListener('resize', fit);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(fit).catch(() => {});
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [
    textoLimpio,
    titulo,
    textoSecundarioLimpio,
    tituloSecundario,
    hasBilingual,
    showText,
    autoSize,
    tamanoMaximoAuto,
    interlineado,
    paddingSuperior,
    paddingLateral,
    fuente,
    negrita,
    mayusculas,
    strokeWidth,
    mostrarBarraInferior,
    aspectRatio,
  ]);

  const fontSizePx = autoSize ? fontSize : (tamanoLetra || 64);
  const secondaryFontPx = Math.max(14, Math.round(fontSizePx * 0.65));
  const lineH = Number(interlineado) || 1.18;

  const alignItems =
    alineacionVertical === 'top'
      ? 'flex-start'
      : alineacionVertical === 'bottom'
      ? 'flex-end'
      : 'center';

  const textAlign =
    alineacionHorizontal === 'left'
      ? 'left'
      : alineacionHorizontal === 'right'
      ? 'right'
      : 'center';

  const combinedTitle =
    titulo && tituloSecundario && tituloSecundario !== titulo
      ? `${titulo}  ·  ${tituloSecundario}`
      : titulo;

  const blurPx = Number(sombraBlur ?? 22);
  const shadowAlpha = Math.max(0, Math.min(1, Number(sombraOpacidad ?? 85) / 100));
  const shadowPrimary = hexToRgba(colorSombra, shadowAlpha);
  const shadowHalo = `rgba(0,0,0,${(shadowAlpha * 0.65).toFixed(2)})`;
  const computedTextShadow =
    blurPx > 0 || shadowAlpha > 0
      ? `0 ${Math.round(blurPx * 0.25)}px ${blurPx}px ${shadowPrimary}, 0 0 ${Math.round(blurPx * 1.9)}px ${shadowHalo}`
      : 'none';

  // Contenedor con relación de aspecto forzada (16:9 / 4:3) o pantalla completa automática
  const canvasStyle =
    aspectRatio === '16:9'
      ? { aspectRatio: '16 / 9', maxWidth: '100vw', maxHeight: '100vh', width: 'min(100vw, calc(100vh * 16 / 9))', height: 'min(100vh, calc(100vw * 9 / 16))' }
      : aspectRatio === '4:3'
      ? { aspectRatio: '4 / 3', maxWidth: '100vw', maxHeight: '100vh', width: 'min(100vw, calc(100vh * 4 / 3))', height: 'min(100vh, calc(100vw * 3 / 4))' }
      : { width: '100%', height: '100%' };

  return (
    <div
      onDoubleClick={() => window.electronAPI?.toggleProjectorFullscreen?.()}
      className="relative h-screen w-screen overflow-hidden bg-black select-none flex items-center justify-center"
    >
      <div
        ref={canvasRef}
        className="relative overflow-hidden flex justify-center bg-black"
        style={{
          ...canvasStyle,
          color: colorTexto,
          alignItems,
        }}
      >
        {/* Capa de fondo inteligente: Ambiente Aurora, Color Sólido, Imagen (Cover/Smart Blur) o Video en Bucle */}
        <BackgroundMediaLayer
          fondo={fondo}
          ambientePreset={ambientePreset}
          modoImagen={modoImagen}
        />

        {/* Atenuador / Dimmer suave */}
        <div
          className="absolute inset-0 bg-black pointer-events-none transition-opacity duration-500"
          style={{ opacity: (100 - (iluminacion ?? 100)) / 100 }}
        />

        {/* Guías visuales de Área Segura (calibración de proyectores físicos) */}
        {mostrarGuiasSeguras && (
          <div className="absolute inset-0 z-40 pointer-events-none">
            <div
              className="absolute border border-dashed border-amber-400/55"
              style={{ inset: '5%' }}
            >
              <span className="absolute top-1 left-2 text-[10px] font-mono text-amber-300/80 uppercase tracking-widest">
                Safe Action 5%
              </span>
            </div>
            <div
              className="absolute border border-dashed border-emerald-400/60"
              style={{ inset: '10%' }}
            >
              <span className="absolute top-1 left-2 text-[10px] font-mono text-emerald-300/80 uppercase tracking-widest">
                Safe Title 10%
              </span>
            </div>
          </div>
        )}

        {/* Contenido principal proyectado */}
        <div
          ref={blockRef}
          className="relative z-10 w-full box-border break-normal transition-opacity duration-500 ease-out"
          style={{
            opacity: showText && !isBlackout ? 1 : 0,
            paddingTop: `${paddingSuperior ?? 7}%`,
            paddingLeft: `${paddingLateral ?? 8}%`,
            paddingRight: `${paddingLateral ?? 8}%`,
            paddingBottom: mostrarBarraInferior
              ? `calc(${paddingSuperior ?? 7}% + 2.8rem)`
              : `${paddingSuperior ?? 7}%`,
            fontFamily: fuente,
            color: colorTexto,
            textAlign,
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

          <div ref={animRef}>
            {combinedTitle && (
              <h2
                className={`font-semibold opacity-70 mb-[2%] tracking-[0.22em] break-words ${
                  mayusculas ? 'uppercase' : ''
                }`}
                style={{
                  fontSize: `${Math.max(13, Math.round(fontSizePx * 0.34))}px`,
                  textShadow: `0 2px 14px ${shadowPrimary}`,
                }}
              >
                {combinedTitle}
              </h2>
            )}

            {/* Texto Principal (Español, acordes limpiados) */}
            <h1
              ref={textRef}
              style={{
                fontSize: `${fontSizePx}px`,
                lineHeight: hasBilingual ? Math.max(1.12, lineH) : lineH,
                fontWeight: negrita ? 800 : 700,
                textShadow: computedTextShadow,
                WebkitTextStroke: strokeWidth > 0 ? `${strokeWidth}px ${strokeColor}` : undefined,
              }}
              className={`tracking-tight whitespace-pre-line break-words ${
                mayusculas ? 'uppercase' : ''
              }`}
            >
              {textoLimpio}
            </h1>

            {/* Texto Secundario Bilingüe (Inglés debajo) */}
            {hasBilingual && (
              <div className="mt-[2.4%]">
                <div
                  className={`w-20 h-px bg-gradient-to-r from-transparent via-emerald-300/45 to-transparent mb-[2%] ${
                    textAlign === 'left' ? 'mr-auto' : textAlign === 'right' ? 'ml-auto' : 'mx-auto'
                  }`}
                />
                <p
                  ref={subTextRef}
                  style={{
                    fontSize: `${secondaryFontPx}px`,
                    lineHeight: Math.max(1.18, lineH + 0.06),
                    fontWeight: 500,
                    textShadow: computedTextShadow,
                    WebkitTextStroke:
                      strokeWidth > 0
                        ? `${Math.max(0.5, strokeWidth * 0.6)}px ${strokeColor}`
                        : undefined,
                  }}
                  className="text-white/80 italic tracking-normal whitespace-pre-line break-words"
                >
                  {textoSecundarioLimpio}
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

        {/* Barra inferior minimalista */}
        {!isBlackout && mostrarBarraInferior && (
          <div className="absolute bottom-0 left-0 right-0 z-20 px-8 py-3 flex items-center justify-between text-[clamp(10px,1.45vh,15px)] tracking-[0.2em] uppercase text-white/45 pointer-events-none">
            <span className="truncate max-w-[32%]">
              {etiquetaSeccion || (hasBilingual ? 'ES · EN' : '')}
            </span>
            <span className="text-[clamp(9px,1.2vh,13px)] tracking-[0.28em] text-white/25 font-medium hidden sm:inline">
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
          <div className="absolute bottom-4 left-6 right-6 z-50 overflow-hidden bg-amber-600/95 backdrop-blur-md border border-amber-300/30 text-white rounded-xl shadow-2xl py-3">
            <div className="ticker-marquee" style={{ animationDuration: `${velocidadCintillo ?? 25}s` }}>
              <span className="text-2xl font-bold tracking-wide px-8">
                ⚠️ AVISO: {alertaEmergencia.texto}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
