import React, { useMemo, useState, useEffect } from 'react';
import AmbientBackground from './AmbientBackground';
import { parseFondo } from '../utils/mediaUtils';

/**
 * Capa de fondo profesional compartida entre el Proyector en vivo y la Vista Previa.
 * Resuelve definitivamente el problema de imágenes pequeñas/verticales que dejaban
 * vacíos negros, soportando:
 *   - cover: escala al 100% cubriendo toda la pantalla 16:9 sin bordes negros.
 *   - smart-blur: fondo desenfocado al 100% + imagen/video nítido centrado (estilo broadcast).
 *   - contain: imagen completa sin recortar.
 *   - fill: estira para llenar el marco.
 *   - video loops: reproducción fluida, silenciosa y continua (.mp4, .webm, .mov).
 *   - fallback limpio sin icono de imagen rota si algún archivo no carga.
 */
export default function BackgroundMediaLayer({
  fondo,
  ambientePreset,
  modoImagen = 'cover',
  preview = false,
}) {
  const parsed = useMemo(() => parseFondo(fondo), [fondo]);
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    setMediaError(false);
  }, [parsed.mediaUrl]);

  const hasValidMedia = Boolean(parsed.mediaUrl) && !mediaError && parsed.kind !== 'solid';
  const useAmbient = !hasValidMedia && ambientePreset && ambientePreset !== 'ninguno';

  if (useAmbient) {
    return (
      <div className="absolute inset-0 bg-[#030507] pointer-events-none overflow-hidden">
        <AmbientBackground preset={ambientePreset} preview={preview} />
      </div>
    );
  }

  if (!hasValidMedia) {
    return (
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: parsed.kind === 'solid' ? parsed.cssBackground : '#05090b' }}
      />
    );
  }

  const objectFitClass =
    modoImagen === 'fill'
      ? 'object-fill'
      : modoImagen === 'contain'
      ? 'object-contain'
      : 'object-cover';

  const isSmartBlur = modoImagen === 'smart-blur';

  return (
    <div className="absolute inset-0 bg-black pointer-events-none overflow-hidden">
      {parsed.kind === 'youtube' && parsed.youtubeId ? (
        <iframe
          key={`yt-${parsed.youtubeId}-${preview ? 'prev' : parsed.muted ? 'm1' : 'm0'}`}
          src={`https://www.youtube-nocookie.com/embed/${parsed.youtubeId}?autoplay=1&mute=${preview || parsed.muted ? 1 : 0}&controls=0&rel=0&modestbranding=1&playsinline=1&loop=1&playlist=${parsed.youtubeId}`}
          title="Video de YouTube en Proyección"
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 w-full h-full border-0"
          style={
            parsed.muted
              ? { transform: 'scale(1.06)', pointerEvents: 'none' }
              : { pointerEvents: preview ? 'none' : 'auto' }
          }
        />
      ) : parsed.kind === 'video' ? (
        <>
          {isSmartBlur && (
            <video
              key={`blur-${parsed.mediaUrl}`}
              src={parsed.mediaUrl}
              autoPlay
              loop
              muted
              playsInline
              onError={() => setMediaError(true)}
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-55"
            />
          )}
          <video
            key={`main-${parsed.mediaUrl}`}
            src={parsed.mediaUrl}
            autoPlay
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className={`absolute inset-0 w-full h-full ${isSmartBlur ? 'object-contain' : objectFitClass}`}
          />
        </>
      ) : (
        <>
          {isSmartBlur && (
            <img
              src={parsed.mediaUrl}
              alt=""
              aria-hidden="true"
              onError={() => setMediaError(true)}
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-60 saturate-125"
            />
          )}
          <img
            src={parsed.mediaUrl}
            alt=""
            onError={() => setMediaError(true)}
            className={`absolute inset-0 w-full h-full ${isSmartBlur ? 'object-contain drop-shadow-2xl' : objectFitClass}`}
            style={{ imageRendering: 'auto' }}
          />
        </>
      )}

      {/* Velo oscuro sutil para máxima legibilidad cuando el medio se usa como fondo de letras */}
      {parsed.hasDarkVeil && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.58) 50%, rgba(0,0,0,0.52) 100%)',
          }}
        />
      )}
    </div>
  );
}
