import React, { useMemo } from 'react';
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
 */
export default function BackgroundMediaLayer({
  fondo,
  ambientePreset,
  modoImagen = 'cover',
  preview = false,
}) {
  const parsed = useMemo(() => parseFondo(fondo), [fondo]);
  const useAmbient = parsed.kind === 'solid' && ambientePreset && ambientePreset !== 'ninguno';

  if (useAmbient) {
    return (
      <div className="absolute inset-0 bg-[#030507] pointer-events-none overflow-hidden">
        <AmbientBackground preset={ambientePreset} preview={preview} />
      </div>
    );
  }

  if (parsed.kind === 'solid') {
    return (
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: parsed.cssBackground }}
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
      {parsed.kind === 'video' ? (
        <>
          {isSmartBlur && (
            <video
              key={`blur-${parsed.mediaUrl}`}
              src={parsed.mediaUrl}
              autoPlay
              loop
              muted
              playsInline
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
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-60 saturate-125"
            />
          )}
          <img
            src={parsed.mediaUrl}
            alt=""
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
