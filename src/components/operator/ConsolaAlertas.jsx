import React, { useState } from 'react';
import { Megaphone, Type, Trash2 } from 'lucide-react';
import { useStore } from '../../store';

// Consola de Servicio: cintillo de alertas en vivo + títulos/notas de predicación
export default function ConsolaAlertas() {
  const { alertaEmergencia, setAlertaEmergencia, enviarTexto, velocidadCintillo, setEstado } = useStore();
  const alerta = alertaEmergencia || { visible: false, texto: '' };
  const [cintilloTexto, setCintilloTexto] = useState('');
  const [tituloSermon, setTituloSermon] = useState('');
  const [subtituloSermon, setSubtituloSermon] = useState('');
  const [notas, setNotas] = useState([]);
  const [nuevaNota, setNuevaNota] = useState('');

  const chips = [
    'Vehículo mal estacionado',
    'Apagar luces de vehículo',
    'Padres pasar a cunas',
    'Reunión de directiva al terminar',
  ];

  const agregarNota = () => {
    const n = nuevaNota.trim();
    if (!n) return;
    setNotas((prev) => [...prev, n]);
    setNuevaNota('');
  };

  return (
    <div className="space-y-6">
      {/* SECCIÓN 1: Cintillo rápido en vivo */}
      <div className="bg-zinc-800/40 border border-zinc-800 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
          <Megaphone size={16} className="text-amber-400" /> Cintillo rápido en vivo
        </h3>
        <input
          value={cintilloTexto}
          onChange={(e) => setCintilloTexto(e.target.value)}
          placeholder="Escribe el aviso de emergencia..."
          className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
        />
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button
              key={c}
              onClick={() => setCintilloTexto(c)}
              className="px-3 py-1.5 rounded-full bg-zinc-800/70 border border-zinc-700 text-xs text-zinc-300 hover:bg-zinc-700 hover:text-white transition"
            >
              {c}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-xs text-zinc-400">
          <span className="font-semibold text-zinc-300">Completar recorrido en: {velocidadCintillo ?? 25}s</span>
          <input
            type="range"
            min={10}
            max={60}
            step={5}
            value={velocidadCintillo ?? 25}
            onChange={(e) => setEstado({ velocidadCintillo: Number(e.target.value) })}
            className="w-40 accent-amber-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setAlertaEmergencia({ visible: true, texto: cintilloTexto })}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold transition"
          >
            {alerta.visible ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-200 animate-pulse" />
                EN PANTALLA
              </>
            ) : (
              'Proyectar Cintillo'
            )}
          </button>
          <button
            onClick={() => setAlertaEmergencia({ visible: false, texto: '' })}
            className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm font-semibold transition"
          >
            Ocultar Cintillo
          </button>
        </div>
        {alerta.visible && (
          <p className="text-xs text-amber-300">Cintillo activo: «{alerta.texto}»</p>
        )}
      </div>

      {/* SECCIÓN 2: Títulos y temas de predicación */}
      <div className="bg-zinc-800/40 border border-zinc-800 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
          <Type size={16} className="text-blue-400" /> Títulos y temas de predicación
        </h3>
        <input
          value={tituloSermon}
          onChange={(e) => setTituloSermon(e.target.value)}
          placeholder="Título del sermón..."
          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
        />
        <input
          value={subtituloSermon}
          onChange={(e) => setSubtituloSermon(e.target.value)}
          placeholder="Subtítulo / Predicador..."
          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
        />
        <button
          onClick={() => enviarTexto(tituloSermon, subtituloSermon, { etiquetaSeccion: 'SERMÓN' })}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition"
        >
          Proyectar Título
        </button>

        <div className="border-t border-zinc-800 pt-4 space-y-2">
          <div className="flex gap-2">
            <input
              value={nuevaNota}
              onChange={(e) => setNuevaNota(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') agregarNota(); }}
              placeholder="Añadir punto o nota rápida..."
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
            />
            <button
              onClick={agregarNota}
              className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-semibold transition"
            >
              +
            </button>
          </div>
          {notas.length === 0 ? (
            <p className="text-xs text-zinc-500 italic">Sin notas. Añade puntos rápidos del mensaje.</p>
          ) : (
            notas.map((n, i) => (
              <div key={i} className="flex items-center gap-2 bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2">
                <span className="text-xs text-zinc-400 font-bold w-4 shrink-0">{i + 1}</span>
                <span className="flex-1 min-w-0 text-sm text-zinc-200 truncate">{n}</span>
                <button
                  onClick={() => enviarTexto(n, tituloSermon || 'Nota', { etiquetaSeccion: `Punto ${i + 1}` })}
                  className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-blue-600 text-xs font-semibold text-zinc-300 hover:text-white transition shrink-0"
                >
                  Proyectar
                </button>
                <button
                  onClick={() => setNotas(notas.filter((_, j) => j !== i))}
                  className="text-zinc-500 hover:text-red-400 shrink-0"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
