import React, { useState, useEffect, useRef } from 'react';
import {
  Megaphone, Type, Trash2, MessageSquare, Send, Clock, Play, Pause, RotateCcw,
  Wifi, Users, Music, BookOpen,
} from 'lucide-react';
import { useStore } from '../../store';

const QUICK_CUES = {
  todos: [
    'Listos para iniciar el culto',
    '1 minuto para entrar',
    'Todo bien en cabina',
  ],
  musicos: [
    'Subir 1 tono',
    'Pasar a adoración suave',
    'Repetimos el coro una vez más',
    'Cambio de alabanza en lista',
  ],
  pastor: [
    'Quedan 10 minutos',
    'Quedan 5 minutos',
    'Versículo listo en pantalla',
    'Micrófono listo',
  ],
};

const CHANNEL_LABELS = {
  todos: { label: 'Todos', color: 'emerald', icon: Users },
  musicos: { label: 'Músicos', color: 'amber', icon: Music },
  pastor: { label: 'Pastor', color: 'sky', icon: BookOpen },
};

// Consola Compacta de Servicio:
// Columna 1: Cintillo rápido + Títulos/Notas + Cronómetro de Púlpito
// Columna 2: Chat Interno en Red Local WiFi (Cabina <-> Músicos <-> Pastor, sin interrumpir la pantalla)
export default function ConsolaAlertas({ remoteActive = false, onOpenRemoteSettings }) {
  const {
    alertaEmergencia, setAlertaEmergencia, enviarTexto, velocidadCintillo,
    stageTimer, setStageTimer, setEstado,
  } = useStore();

  const alerta = alertaEmergencia || { visible: false, texto: '' };
  const [cintilloTexto, setCintilloTexto] = useState('');
  const [tituloSermon, setTituloSermon] = useState('');
  const [subtituloSermon, setSubtituloSermon] = useState('');
  const [notas, setNotas] = useState([]);
  const [nuevaNota, setNuevaNota] = useState('');

  // Chat interno por áreas (Intercom WiFi)
  const [chatChannel, setChatChannel] = useState('todos');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef(null);

  const chips = [
    'Vehículo mal estacionado',
    'Apagar luces de vehículo',
    'Padres pasar a cunas',
    'Reunión de directiva al terminar',
  ];

  // Cargar historial y suscribirse a mensajes nuevos del chat interno LAN
  useEffect(() => {
    const api = window.electronAPI?.remote;
    if (!api) return;
    api.getChatHistory?.().then((res) => {
      if (Array.isArray(res?.messages)) setChatMessages(res.messages);
    }).catch(() => {});

    const unsub = api.onChatMessage?.((msg) => {
      if (!msg) return;
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg].slice(-120);
      });
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatChannel]);

  const agregarNota = () => {
    const n = nuevaNota.trim();
    if (!n) return;
    setNotas((prev) => [...prev, n]);
    setNuevaNota('');
  };

  const enviarMensajeChat = async (customText) => {
    const text = String(customText !== undefined ? customText : chatInput).trim();
    if (!text) return;
    const api = window.electronAPI?.remote;
    if (api?.sendChat) {
      await api.sendChat({
        from: 'Cabina',
        fromRole: 'cabina',
        channel: chatChannel,
        text,
      });
    } else {
      // Fallback en modo navegador
      const now = Date.now();
      setChatMessages((prev) => [
        ...prev,
        {
          id: String(now),
          ts: now,
          hora: new Date(now).toTimeString().slice(0, 5),
          from: 'Cabina',
          fromRole: 'cabina',
          channel: chatChannel,
          text,
        },
      ]);
    }
    if (customText === undefined) setChatInput('');
  };

  const limpiarChat = async () => {
    await window.electronAPI?.remote?.clearChat?.();
    setChatMessages([]);
  };

  const mensajesVisibles = chatMessages.filter(
    (m) => chatChannel === 'todos' || m.channel === chatChannel || m.channel === 'todos' || m.channel === 'cabina'
  );

  // Cronómetro de púlpito rápido
  const timerSec = stageTimer?.remainingSec ?? stageTimer?.durationSec ?? 1800;
  const mins = Math.floor(timerSec / 60);
  const secs = timerSec % 60;
  const setTimerPreset = (minutes) => {
    setStageTimer({
      running: false,
      durationSec: minutes * 60,
      remainingSec: minutes * 60,
      endsAt: null,
      label: 'Predicación',
    });
  };
  const toggleTimer = () => {
    if (stageTimer?.running) {
      const rem = stageTimer.endsAt
        ? Math.max(0, Math.round((stageTimer.endsAt - Date.now()) / 1000))
        : timerSec;
      setStageTimer({ running: false, remainingSec: rem, endsAt: null });
    } else {
      const rem = timerSec > 0 ? timerSec : (stageTimer?.durationSec || 1800);
      setStageTimer({ running: true, remainingSec: rem, endsAt: Date.now() + rem * 1000 });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* ============ COLUMNA IZQUIERDA (7 cols): CINTILLO + TÍTULOS/NOTAS + CRONÓMETRO ============ */}
      <div className="lg:col-span-7 space-y-4">
        {/* Cintillo rápido en vivo */}
        <div className="bg-zinc-900/50 border border-white/[0.08] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-100 flex items-center gap-2">
              <Megaphone size={14} className="text-amber-400" /> Cintillo rápido en pantalla
            </h3>
            {alerta.visible && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse" /> EN VIVO
              </span>
            )}
          </div>

          <div className="flex gap-2">
            <input
              value={cintilloTexto}
              onChange={(e) => setCintilloTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && cintilloTexto.trim()) {
                  setAlertaEmergencia({ visible: true, texto: cintilloTexto });
                }
              }}
              placeholder="Escribe un aviso discreto (ej. Placa ABC-123, padres pasar a cunas)..."
              className="flex-1 h-9 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              onClick={() => setAlertaEmergencia({ visible: true, texto: cintilloTexto })}
              className="px-3.5 h-9 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition shrink-0"
            >
              Proyectar
            </button>
            {alerta.visible && (
              <button
                onClick={() => setAlertaEmergencia({ visible: false, texto: '' })}
                className="px-3 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition shrink-0"
              >
                Ocultar
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {chips.map((c) => (
              <button
                key={c}
                onClick={() => setCintilloTexto(c)}
                className="px-2.5 py-1 rounded-full bg-zinc-800/80 border border-zinc-700/80 text-[11px] text-zinc-300 hover:bg-zinc-700 hover:text-white transition"
              >
                {c}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-2 text-[11px] text-zinc-400">
              <span>{velocidadCintillo ?? 25}s</span>
              <input
                type="range"
                min={10}
                max={60}
                step={5}
                value={velocidadCintillo ?? 25}
                onChange={(e) => setEstado({ velocidadCintillo: Number(e.target.value) })}
                className="w-20 accent-amber-500"
                title="Duración del recorrido del cintillo"
              />
            </div>
          </div>
        </div>

        {/* Títulos y notas de predicación */}
        <div className="bg-zinc-900/50 border border-white/[0.08] rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-100 flex items-center gap-2">
            <Type size={14} className="text-sky-400" /> Títulos, Temas y Puntos del Sermón
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              value={tituloSermon}
              onChange={(e) => setTituloSermon(e.target.value)}
              placeholder="Título del sermón (ej. FE PERFECTA)"
              className="sm:col-span-6 h-9 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
            />
            <input
              value={subtituloSermon}
              onChange={(e) => setSubtituloSermon(e.target.value)}
              placeholder="Subtítulo / Predicador"
              className="sm:col-span-4 h-9 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              onClick={() => enviarTexto(tituloSermon, subtituloSermon, { etiquetaSeccion: 'SERMÓN' })}
              className="sm:col-span-2 h-9 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition"
            >
              Proyectar
            </button>
          </div>

          <div className="border-t border-white/[0.06] pt-3 space-y-2">
            <div className="flex gap-2">
              <input
                value={nuevaNota}
                onChange={(e) => setNuevaNota(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') agregarNota(); }}
                placeholder="Añadir punto o nota rápida del mensaje..."
                className="flex-1 h-9 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
              />
              <button
                onClick={agregarNota}
                className="px-3.5 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold transition"
              >
                + Añadir
              </button>
            </div>
            {notas.length === 0 ? (
              <p className="text-[11px] text-zinc-500 italic">Sin puntos aún. Añade frases clave para proyectarlas con 1 clic.</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                {notas.map((n, i) => (
                  <div key={i} className="flex items-center gap-2 bg-zinc-950/70 border border-white/[0.06] rounded-lg px-2.5 py-1.5">
                    <span className="text-[11px] text-sky-400 font-mono font-bold w-4 shrink-0">{i + 1}</span>
                    <span className="flex-1 min-w-0 text-xs text-zinc-200 truncate">{n}</span>
                    <button
                      onClick={() => enviarTexto(n, tituloSermon || 'Nota', { etiquetaSeccion: `Punto ${i + 1}` })}
                      className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-sky-600 text-[11px] font-semibold text-zinc-200 hover:text-white transition shrink-0"
                    >
                      Proyectar
                    </button>
                    <button
                      onClick={() => setNotas(notas.filter((_, j) => j !== i))}
                      className="text-zinc-500 hover:text-red-400 shrink-0"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Cronómetro de Púlpito (solo visible en Atril y Portal Pastor) */}
        <div className="bg-zinc-900/50 border border-white/[0.08] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300">
              <Clock size={16} />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-100">Cronómetro de Púlpito / Atril</div>
              <div className="text-[11px] text-zinc-400">Visible solo en tablets de músicos y Portal del Pastor</div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-lg font-bold text-emerald-300 tabular-nums px-2">
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </span>
            {[15, 30, 45].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTimerPreset(m)}
                className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold text-zinc-300 transition"
              >
                {m}m
              </button>
            ))}
            <button
              type="button"
              onClick={toggleTimer}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                stageTimer?.running
                  ? 'bg-amber-600 hover:bg-amber-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {stageTimer?.running ? <><Pause size={12} /> Pausar</> : <><Play size={12} /> Iniciar</>}
            </button>
            <button
              type="button"
              onClick={() => setTimerPreset(Math.max(5, Math.round((stageTimer?.durationSec || 1800) / 60)))}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition"
              title="Reiniciar"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* ============ COLUMNA DERECHA (5 cols): CHAT INTERNO WIFI POR ÁREAS (INTERCOM) ============ */}
      <div className="lg:col-span-5 bg-zinc-900/60 border border-emerald-500/20 rounded-2xl flex flex-col overflow-hidden h-[540px]">
        <div className="px-4 py-3 border-b border-white/[0.08] bg-emerald-500/[0.06] flex items-center justify-between gap-2 shrink-0">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-200 flex items-center gap-2">
              <MessageSquare size={14} className="text-emerald-400" /> Intercom Interno WiFi
            </h3>
            <p className="text-[10px] text-zinc-400 mt-0.5">
              Mensajes privados a celulares, Atril y Pastor (nunca salen al público)
            </p>
          </div>
          {chatMessages.length > 0 && (
            <button
              type="button"
              onClick={limpiarChat}
              className="text-[10px] text-zinc-400 hover:text-red-300 px-2 py-1 rounded bg-white/[0.04] transition"
              title="Limpiar chat del servicio"
            >
              Limpiar
            </button>
          )}
        </div>

        {/* Aviso si WiFi está apagado */}
        {!remoteActive && (
          <div className="px-3.5 py-2 bg-amber-500/10 border-b border-amber-500/25 flex items-center justify-between gap-2 text-[11px] text-amber-200 shrink-0">
            <span className="flex items-center gap-1.5">
              <Wifi size={12} /> Activa WiFi para chatear con celulares y tablets.
            </span>
            {onOpenRemoteSettings && (
              <button
                type="button"
                onClick={onOpenRemoteSettings}
                className="px-2 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/35 font-bold text-amber-100 transition shrink-0"
              >
                Activar
              </button>
            )}
          </div>
        )}

        {/* Selector de área / canal */}
        <div className="grid grid-cols-3 gap-1 p-2 border-b border-white/[0.06] bg-zinc-950/50 shrink-0">
          {Object.entries(CHANNEL_LABELS).map(([id, meta]) => {
            const Icon = meta.icon;
            const active = chatChannel === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setChatChannel(id)}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                  active
                    ? 'bg-emerald-600 text-white shadow'
                    : 'bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800'
                }`}
              >
                <Icon size={12} /> {meta.label}
              </button>
            );
          })}
        </div>

        {/* Mensajes rápidos de 1 toque */}
        <div className="px-3 py-2 border-b border-white/[0.06] flex flex-wrap gap-1 shrink-0 bg-zinc-950/30">
          {(QUICK_CUES[chatChannel] || QUICK_CUES.todos).map((cue) => (
            <button
              key={cue}
              type="button"
              onClick={() => enviarMensajeChat(cue)}
              className="px-2 py-0.5 rounded-full bg-white/[0.05] hover:bg-emerald-500/20 border border-white/[0.08] hover:border-emerald-500/40 text-[10px] text-zinc-300 hover:text-emerald-200 transition"
            >
              {cue}
            </button>
          ))}
        </div>

        {/* Feed de mensajes */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
          {mensajesVisibles.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500 px-4">
              <MessageSquare size={26} className="opacity-25 mb-2" />
              <p className="text-xs font-medium text-zinc-400">Sin mensajes en este canal</p>
              <p className="text-[11px] text-zinc-500 mt-1">
                Escribe un aviso abajo o usa los botones rápidos para comunicarte con músicos, director o pastor sin interrumpir el culto.
              </p>
            </div>
          ) : (
            mensajesVisibles.map((m) => {
              const isBooth = m.fromRole === 'cabina';
              const chTag = CHANNEL_LABELS[m.channel]?.label || 'Todos';
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isBooth ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3 py-2 text-xs space-y-1 ${
                      isBooth
                        ? 'bg-emerald-600/25 border border-emerald-500/35 text-emerald-50'
                        : 'bg-zinc-800/90 border border-white/[0.08] text-zinc-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[10px] opacity-75">
                      <span className="font-bold">{m.from}</span>
                      <span className="px-1.5 py-0.2 rounded bg-black/30 uppercase">{chTag}</span>
                      <span className="ml-auto font-mono">{m.hora}</span>
                    </div>
                    <div className="leading-relaxed break-words">{m.text}</div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Barra de envío */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            enviarMensajeChat();
          }}
          className="p-2.5 border-t border-white/[0.08] bg-zinc-950/60 flex gap-2 shrink-0"
        >
          <input
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={`Mensaje a ${CHANNEL_LABELS[chatChannel]?.label || 'Todos'}...`}
            className="flex-1 h-9 bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white placeholder-zinc-500 outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={!chatInput.trim()}
            className="px-3.5 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 transition disabled:opacity-40"
          >
            <Send size={13} />
          </button>
        </form>
      </div>
    </div>
  );
}
