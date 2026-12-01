import React, { useState } from 'react';
import {
  Monitor,
  BookOpen,
  Image as ImageIcon,
  Wifi,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  X,
  Users,
  ExternalLink,
  Keyboard,
} from 'lucide-react';

export const ONBOARDING_STORAGE_KEY = 'vision_iclvd_onboarding_v1_done';
const WHATSAPP_COMMUNITY_URL = 'https://chat.whatsapp.com/Hb0SN4NYKJA4rhl8GTOTOX';

const STEPS = [
  {
    id: 'bienvenida',
    badge: 'Paso 1 de 5 · Inicio Rápido',
    title: '¡Bienvenido a Vision ICLVD!',
    subtitle: 'Proyección ministerial diseñada para servir a tu iglesia con excelencia y 100% sin Internet.',
    icon: Monitor,
    accent: 'emerald',
    tips: [
      {
        title: 'Conecta el cable HDMI antes de abrir',
        desc: 'En Windows presiona las teclas Win + P y elige «Extender». Así tu laptop controla la cabina y el proyector muestra solo la presentación.',
      },
      {
        title: 'Un clic en «Proyector» arriba a la derecha',
        desc: 'Si tienes una pantalla externa conectada, Vision ICLVD abrirá automáticamente la ventana en pantalla completa en el proyector del auditorio.',
      },
      {
        title: '¿Ensayando sin proyector conectado?',
        desc: 'El botón «Proyector» abrirá una ventana flotante (Mini PiP) para que puedas probar todo cómodamente en tu misma pantalla.',
      },
    ],
  },
  {
    id: 'palabra',
    badge: 'Paso 2 de 5 · Alabanzas, Biblia y Mensajes',
    title: 'Todo listo en milisegundos durante el culto',
    subtitle: 'Usa la barra lateral izquierda para cambiar al instante entre secciones sin perder la vista previa.',
    icon: BookOpen,
    accent: 'sky',
    tips: [
      {
        title: 'Alabanzas e Himnarios + Editor de Acordes',
        desc: 'Busca cualquier canto por título o letra. Al editar una alabanza puedes colocar notas musicales haciendo clic directo sobre cada palabra.',
      },
      {
        title: 'Biblia RVR1960 y Modo Bilingüe (ES + EN)',
        desc: 'Navega por libro, capítulo y versículo o activa «Bilingüe ES + EN» para proyectar español arriba e inglés debajo.',
      },
      {
        title: '1.183 Mensajes únicos indexados offline (FTS5)',
        desc: 'Escribe cualquier palabra o frase exacta en la pestaña Mensajes para encontrar párrafos al instante sin conexión a Internet.',
      },
    ],
  },
  {
    id: 'multimedia',
    badge: 'Paso 3 de 5 · Multimedia y Ambientes',
    title: 'Fondos siempre nítidos, sin bordes negros',
    subtitle: 'Ahora los Ambientes Dinámicos, Fondos Sólidos, Fotos y Videos en Bucle viven juntos en Multimedia.',
    icon: ImageIcon,
    accent: 'amber',
    tips: [
      {
        title: 'Smart Blur y Cubrir 16:9',
        desc: 'Si subes una foto pequeña o vertical, «Smart Blur» rellena los bordes con desenfoque elegante automáticamente.',
      },
      {
        title: 'Ambientes Dinámicos sin bloqueos',
        desc: 'En la sección Multimedia elige «Ambientes Dinámicos» (Aurora, Noche Profunda, Ámbar…) y se activarán al instante quitando cualquier imagen previa.',
      },
      {
        title: 'Arrastra y suelta o fija un fondo del culto',
        desc: 'Arrastra fotos o videos (.mp4 / .webm) desde tu PC, o usa «Quitar Fondo» para volver a pantalla negra limpia en un clic.',
      },
    ],
  },
  {
    id: 'wifi',
    badge: 'Paso 4 de 5 · Ecosistema WiFi Local',
    title: 'Conecta celulares, tablets y al Pastor sin instalar apps',
    subtitle: 'Haz clic en «WiFi» en la barra superior para generar 3 códigos QR en tu red local del templo.',
    icon: Wifi,
    accent: 'indigo',
    tips: [
      {
        title: 'Control Remoto desde el celular',
        desc: 'Cambia estrofas, avanza versículos o activa Blackout desde cualquier lugar del auditorio.',
      },
      {
        title: 'Modo Atril a Pantalla Completa para músicos',
        desc: 'Escanea el QR del Atril en una tablet o iPad: muestra la letra gigante con acordes y mantiene la pantalla encendida (Wake Lock).',
      },
      {
        title: 'Portal del Pastor (/pastor)',
        desc: 'El predicador puede buscar versículos o citas de los 1.183 mensajes desde su laptop y enviarlos directo a tu Lista de Culto.',
      },
    ],
  },
  {
    id: 'tips',
    badge: 'Paso 5 de 5 · Tips de Oro para el Domingo',
    title: 'Atajos clave, Resumen PDF y Comunidad',
    subtitle: 'Pequeños hábitos que harán tus cultos fluidos, ordenados y sin contratiempos.',
    icon: Keyboard,
    accent: 'emerald',
    tips: [
      {
        title: 'Atajos rápidos en cabina',
        desc: 'Presiona B para pantalla negra (Blackout), F11 o doble clic en el proyector para pantalla completa, y flechas ↑/↓ para avanzar.',
      },
      {
        title: 'Resumen Automático en PDF y WhatsApp',
        desc: 'Al finalizar el servicio, pulsa «Resumen» arriba para descargar un PDF A4 con las alabanzas y citas proyectadas o copiarlo para WhatsApp.',
      },
      {
        title: 'Respaldo .zip y Comunidad Oficial',
        desc: 'En Ajustes → Acerca de puedes respaldar tus cantos en un archivo .zip y unirte a nuestra Comunidad de WhatsApp para recibir mini cursos.',
      },
    ],
  },
];

function openExternal(url) {
  if (typeof window !== 'undefined' && window.electronAPI?.openExternal) {
    window.electronAPI.openExternal(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export default function OnboardingModal({ onClose, onJumpToTab }) {
  const [stepIdx, setStepIdx] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(true);

  const step = STEPS[stepIdx];
  const Icon = step.icon;
  const isLast = stepIdx === STEPS.length - 1;

  const finish = () => {
    if (dontShowAgain) {
      try {
        window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'done');
      } catch {}
    }
    onClose?.();
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={finish}
    >
      <div
        className="w-full max-w-2xl bg-[#0d121c] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-5 border-b border-white/[0.08] bg-gradient-to-r from-emerald-500/10 via-transparent to-amber-500/10 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.1] flex items-center justify-center shrink-0 p-1.5">
              {stepIdx === 0 ? (
                <img src="./icon.png" alt="Vision ICLVD" className="w-full h-full object-contain" />
              ) : (
                <Icon size={24} className="text-emerald-300" />
              )}
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-300">
                <Sparkles size={12} /> {step.badge}
              </span>
              <h2 className="text-lg font-bold text-white leading-tight mt-0.5">{step.title}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={finish}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition"
            title="Cerrar guía"
          >
            <X size={18} />
          </button>
        </div>

        {/* Barra de progreso interactiva */}
        <div className="px-6 pt-3 pb-1 flex gap-1.5">
          {STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIdx(idx)}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                idx === stepIdx
                  ? 'bg-emerald-400'
                  : idx < stepIdx
                  ? 'bg-emerald-600/60'
                  : 'bg-white/[0.08] hover:bg-white/[0.16]'
              }`}
              title={s.title}
            />
          ))}
        </div>

        {/* Cuerpo del paso */}
        <div className="p-6 overflow-y-auto custom-scrollbar space-y-4">
          <p className="text-sm text-zinc-300 leading-relaxed">{step.subtitle}</p>

          <div className="space-y-3">
            {step.tips.map((tip, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] flex items-start gap-3.5"
              >
                <div className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-zinc-100">{tip.title}</h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">{tip.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {stepIdx === 2 && onJumpToTab && (
            <button
              type="button"
              onClick={() => {
                onJumpToTab('images');
                finish();
              }}
              className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-4"
            >
              Ir ahora a Multimedia y Ambientes →
            </button>
          )}

          {isLast && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Users size={18} className="text-emerald-300 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-emerald-100">Comunidad Oficial Vision ICLVD</div>
                  <div className="text-[11px] text-emerald-200/80">
                    Recibe mini cursos, novedades y soporte junto a operadores de otras iglesias.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openExternal(WHATSAPP_COMMUNITY_URL)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
              >
                Unirme por WhatsApp <ExternalLink size={12} />
              </button>
            </div>
          )}
        </div>

        {/* Pie de navegación */}
        <div className="px-6 py-4 border-t border-white/[0.08] bg-white/[0.02] flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="accent-emerald-500"
            />
            No volver a mostrar automáticamente
          </label>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold transition"
              >
                <ChevronLeft size={14} /> Anterior
              </button>
            )}
            {!isLast ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-600/20"
              >
                Siguiente <ChevronRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-600/25"
              >
                <CheckCircle2 size={14} /> ¡Empezar a proyectar!
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
