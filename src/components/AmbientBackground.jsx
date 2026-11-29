import React from 'react';

export const AMBIENT_PRESETS = [
  {
    id: 'aurora-esmeralda',
    nombre: 'Aurora Esmeralda',
    swatch: 'linear-gradient(135deg, #030708 0%, #064e3b 55%, #0d9488 100%)',
    base: 'radial-gradient(ellipse 90% 70% at 50% 10%, rgba(16, 120, 96, 0.36) 0%, rgba(4, 24, 24, 0.85) 55%, #030507 100%)',
    wave1: 'radial-gradient(ellipse 68% 42% at 32% 24%, rgba(20, 184, 166, 0.34), rgba(6, 95, 70, 0.14) 55%, transparent 78%)',
    wave2: 'radial-gradient(ellipse 58% 36% at 72% 38%, rgba(16, 185, 129, 0.28), rgba(13, 148, 136, 0.10) 58%, transparent 80%)',
  },
  {
    id: 'noche-profunda',
    nombre: 'Noche Profunda',
    swatch: 'linear-gradient(135deg, #05070d 0%, #1e293b 60%, #334155 100%)',
    base: 'radial-gradient(ellipse 90% 70% at 50% 15%, rgba(51, 65, 85, 0.35) 0%, rgba(10, 15, 28, 0.9) 60%, #03050a 100%)',
    wave1: 'radial-gradient(ellipse 65% 40% at 35% 28%, rgba(148, 163, 184, 0.20), transparent 75%)',
    wave2: 'radial-gradient(ellipse 55% 35% at 70% 42%, rgba(99, 102, 241, 0.18), transparent 78%)',
  },
  {
    id: 'azul-celestial',
    nombre: 'Azul Celestial',
    swatch: 'linear-gradient(135deg, #030712 0%, #1d4ed8 60%, #0284c7 100%)',
    base: 'radial-gradient(ellipse 90% 70% at 50% 12%, rgba(29, 78, 216, 0.34) 0%, rgba(7, 16, 36, 0.9) 58%, #02050c 100%)',
    wave1: 'radial-gradient(ellipse 68% 42% at 30% 24%, rgba(56, 189, 248, 0.26), transparent 76%)',
    wave2: 'radial-gradient(ellipse 60% 38% at 74% 38%, rgba(59, 130, 246, 0.24), transparent 78%)',
  },
  {
    id: 'ambar-calido',
    nombre: 'Ámbar Cálido',
    swatch: 'linear-gradient(135deg, #090604 0%, #78350f 55%, #d97706 100%)',
    base: 'radial-gradient(ellipse 90% 70% at 50% 15%, rgba(180, 83, 9, 0.30) 0%, rgba(24, 14, 7, 0.9) 58%, #060403 100%)',
    wave1: 'radial-gradient(ellipse 66% 40% at 34% 25%, rgba(245, 158, 11, 0.24), transparent 76%)',
    wave2: 'radial-gradient(ellipse 58% 36% at 72% 40%, rgba(217, 119, 6, 0.20), transparent 78%)',
  },
  {
    id: 'vino-suave',
    nombre: 'Vino Suave',
    swatch: 'linear-gradient(135deg, #090407 0%, #881337 60%, #be123c 100%)',
    base: 'radial-gradient(ellipse 90% 70% at 50% 15%, rgba(159, 18, 57, 0.30) 0%, rgba(26, 8, 16, 0.92) 58%, #070305 100%)',
    wave1: 'radial-gradient(ellipse 65% 40% at 32% 24%, rgba(225, 29, 72, 0.22), transparent 76%)',
    wave2: 'radial-gradient(ellipse 56% 36% at 70% 42%, rgba(190, 24, 93, 0.20), transparent 78%)',
  },
  {
    id: 'ninguno',
    nombre: 'Sin Ambiente',
    swatch: 'linear-gradient(135deg, #09090b 0%, #18181b 100%)',
    base: null,
    wave1: null,
    wave2: null,
  },
];

export default function AmbientBackground({ preset = 'aurora-esmeralda', preview = false }) {
  if (!preset || preset === 'ninguno') return null;
  const cfg = AMBIENT_PRESETS.find((p) => p.id === preset) || AMBIENT_PRESETS[0];
  if (!cfg || !cfg.base) return null;

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none" aria-hidden="true">
      {/* Base atmosférica profunda */}
      <div className="absolute inset-0" style={{ background: cfg.base }} />

      {/* Onda aurora 1 (movimiento orgánico GPU muy sutil) */}
      <div
        className={`absolute -inset-[20%] ambient-wave-1 ${preview ? 'opacity-90' : 'opacity-100'}`}
        style={{
          background: cfg.wave1,
          filter: preview ? 'blur(18px)' : 'blur(64px)',
        }}
      />

      {/* Onda aurora 2 (contramovimiento lento) */}
      <div
        className={`absolute -inset-[20%] ambient-wave-2 ${preview ? 'opacity-85' : 'opacity-100'}`}
        style={{
          background: cfg.wave2,
          filter: preview ? 'blur(22px)' : 'blur(78px)',
        }}
      />

      {/* Viñeta cinematográfica suave para maximizar legibilidad del texto */}
      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse 80% 75% at 50% 48%, transparent 38%, rgba(0,0,0,0.62) 100%)',
        }}
      />
    </div>
  );
}
