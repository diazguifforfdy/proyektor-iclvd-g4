import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  Scissors,
  Download,
  Trash2,
  Radio,
  Monitor,
  Disc,
} from 'lucide-react';

const SEGMENT_PRESETS = [
  'Culto Completo',
  'Alabanzas',
  'Predicación',
  'Oración y Cierre',
  'Testimonios',
];

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (hh > 0) {
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function formatSize(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/ogg;codecs=opus',
    'audio/webm',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export default function ServiceAudioRecorder({ onNotify }) {
  const [sourceMode, setSourceMode] = useState('mic'); // 'mic' | 'system'
  const [recording, setRecording] = useState(false);
  const [currentPartName, setCurrentPartName] = useState('Alabanzas');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [partElapsedSec, setPartElapsedSec] = useState(0);
  const [clips, setClips] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  const streamRef = useRef(null);
  const fullRecorderRef = useRef(null);
  const fullChunksRef = useRef([]);
  const partRecorderRef = useRef(null);
  const partChunksRef = useRef([]);
  const partLabelRef = useRef('Alabanzas');
  const partStartedAtRef = useRef(0);
  const fullStartedAtRef = useRef(0);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      clips.forEach((c) => {
        if (c.url) URL.revokeObjectURL(c.url);
      });
    };
  }, []);

  const finalizeBlobToClip = (chunks, label, durationSec, mimeType) => {
    if (!chunks || !chunks.length) return;
    const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
    if (blob.size < 512) return;
    const url = URL.createObjectURL(blob);
    const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm';
    const slug = String(label || 'audio')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const dateStr = new Date().toISOString().slice(0, 10);
    const clip = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      durationSec: Math.max(1, Math.round(durationSec)),
      sizeBytes: blob.size,
      blob,
      url,
      filename: `${dateStr}-${slug || 'culto'}.${ext}`,
      hora: new Date().toTimeString().slice(0, 5),
    };
    setClips((prev) => [clip, ...prev]);
  };

  const startPartRecorder = (stream, label, mimeType) => {
    partChunksRef.current = [];
    partLabelRef.current = label;
    partStartedAtRef.current = Date.now();
    setPartElapsedSec(0);
    const opts = mimeType ? { mimeType, audioBitsPerSecond: 64000 } : { audioBitsPerSecond: 64000 };
    const rec = new MediaRecorder(stream, opts);
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) partChunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      const dur = (Date.now() - partStartedAtRef.current) / 1000;
      finalizeBlobToClip(partChunksRef.current, partLabelRef.current, dur, mimeType);
      partChunksRef.current = [];
    };
    rec.start(1000);
    partRecorderRef.current = rec;
  };

  const startRecording = async () => {
    setErrorMsg('');
    try {
      let stream;
      if (sourceMode === 'system') {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        const audioTracks = displayStream.getAudioTracks();
        displayStream.getVideoTracks().forEach((t) => t.stop());
        if (!audioTracks.length) {
          throw new Error('No se detectó audio del sistema/Zoom. Intenta con Micrófono o consola.');
        }
        stream = new MediaStream(audioTracks);
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      }

      const mimeType = pickSupportedAudioMime();
      streamRef.current = stream;

      // 1) Grabador maestro: Culto Completo sin cortes
      fullChunksRef.current = [];
      fullStartedAtRef.current = Date.now();
      const opts = mimeType ? { mimeType, audioBitsPerSecond: 64000 } : { audioBitsPerSecond: 64000 };
      const fullRec = new MediaRecorder(stream, opts);
      fullRec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) fullChunksRef.current.push(ev.data);
      };
      fullRec.onstop = () => {
        const dur = (Date.now() - fullStartedAtRef.current) / 1000;
        finalizeBlobToClip(fullChunksRef.current, 'Culto Completo', dur, mimeType);
        fullChunksRef.current = [];
      };
      fullRec.start(1000);
      fullRecorderRef.current = fullRec;

      // 2) Grabador de segmento actual (ej. Alabanzas -> Predicación -> Oración)
      startPartRecorder(stream, currentPartName, mimeType);

      setRecording(true);
      setElapsedSec(0);
      setPartElapsedSec(0);
      timerRef.current = setInterval(() => {
        setElapsedSec((Date.now() - fullStartedAtRef.current) / 1000);
        setPartElapsedSec((Date.now() - partStartedAtRef.current) / 1000);
      }, 500);

      onNotify?.(`🎙️ Grabación iniciada (Culto Completo + Parte «${currentPartName}»).`);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo acceder al micrófono o audio del equipo.');
    }
  };

  const splitToNextPart = (nextLabel) => {
    if (!recording || !streamRef.current) return;
    const label = String(nextLabel || 'Predicación').trim() || 'Segmento';
    const prevName = partLabelRef.current;
    const mimeType = pickSupportedAudioMime();

    if (partRecorderRef.current && partRecorderRef.current.state === 'recording') {
      partRecorderRef.current.stop();
    }
    setCurrentPartName(label);
    setTimeout(() => {
      if (streamRef.current && fullRecorderRef.current?.state === 'recording') {
        startPartRecorder(streamRef.current, label, mimeType);
      }
    }, 150);
    onNotify?.(`✂️ Parte «${prevName}» guardada. Grabando ahora «${label}» (el Culto Completo sigue grabando sin pausa).`);
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (partRecorderRef.current && partRecorderRef.current.state !== 'inactive') {
      try { partRecorderRef.current.stop(); } catch {}
    }
    if (fullRecorderRef.current && fullRecorderRef.current.state !== 'inactive') {
      try { fullRecorderRef.current.stop(); } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRecording(false);
    onNotify?.('⏹️ Grabación finalizada. Tus audios ya están listos para guardar y compartir por WhatsApp.');
  };

  const saveClipForWhatsApp = async (clip) => {
    try {
      if (window.electronAPI?.saveAudioRecording) {
        const ab = await clip.blob.arrayBuffer();
        const bytes = Array.from(new Uint8Array(ab));
        const res = await window.electronAPI.saveAudioRecording({
          audioBytes: bytes,
          defaultFilename: clip.filename,
        });
        if (res?.ok) {
          onNotify?.(`Audio «${clip.label}» guardado y listo para enviar por WhatsApp.`);
        } else if (res?.error) {
          onNotify?.('No se pudo guardar el audio: ' + res.error);
        }
        return;
      }
      // Fallback en navegador
      const a = document.createElement('a');
      a.href = clip.url;
      a.download = clip.filename;
      a.click();
    } catch (err) {
      onNotify?.('Error guardando audio: ' + (err?.message || err));
    }
  };

  const deleteClip = (id) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target?.url) URL.revokeObjectURL(target.url);
      return prev.filter((c) => c.id !== id);
    });
  };

  return (
    <div className="p-4 rounded-2xl bg-zinc-900/65 border border-white/[0.08] space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
              recording
                ? 'bg-red-500/20 border-red-500/45 text-red-400 animate-pulse'
                : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
            }`}
          >
            <Disc size={18} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Grabadora del Culto por Partes (Lista para WhatsApp)</h3>
            <p className="text-[11px] text-zinc-400">
              Graba el culto completo en paralelo y separa automáticamente Alabanzas, Predicación u Oración (~28 MB/hora en Opus).
            </p>
          </div>
        </div>

        {recording && (
          <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-red-950/50 border border-red-500/40">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            <span className="text-xs font-mono font-bold text-red-200">
              Total {formatDuration(elapsedSec)}
            </span>
            <span className="text-[11px] font-mono text-zinc-400">
              · Parte «{currentPartName}»: {formatDuration(partElapsedSec)}
            </span>
          </div>
        )}
      </div>

      {/* Controles de fuente y botones de grabación */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-zinc-950 border border-zinc-800 p-0.5">
          <button
            type="button"
            disabled={recording}
            onClick={() => setSourceMode('mic')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              sourceMode === 'mic' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
            } disabled:opacity-50`}
          >
            <Mic size={12} /> Micrófono / Consola
          </button>
          <button
            type="button"
            disabled={recording}
            onClick={() => setSourceMode('system')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              sourceMode === 'system' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
            } disabled:opacity-50`}
          >
            <Monitor size={12} /> Audio PC / Zoom
          </button>
        </div>

        {!recording ? (
          <>
            <select
              value={currentPartName}
              onChange={(e) => setCurrentPartName(e.target.value)}
              className="h-9 bg-zinc-950 border border-zinc-700 rounded-xl px-2.5 text-xs text-zinc-200 outline-none focus:border-rose-500"
              title="Nombre del primer segmento a grabar"
            >
              {SEGMENT_PRESETS.filter((s) => s !== 'Culto Completo').map((s) => (
                <option key={s} value={s} className="bg-zinc-900">Iniciar con: {s}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={startRecording}
              className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition shadow-lg shadow-rose-600/20"
            >
              <Radio size={14} /> Iniciar Grabación
            </button>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {['Alabanzas', 'Predicación', 'Oración y Cierre'].map((seg) => (
                <button
                  key={seg}
                  type="button"
                  disabled={seg === currentPartName}
                  onClick={() => splitToNextPart(seg)}
                  className="h-9 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-35"
                  title={`Cerrar «${currentPartName}» y comenzar nuevo archivo para «${seg}»`}
                >
                  <Scissors size={12} /> Cortar → {seg}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={stopRecording}
              className="h-9 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition ml-auto"
            >
              <Square size={13} /> Detener Todo
            </button>
          </>
        )}
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-red-950/40 border border-red-500/35 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Lista de grabaciones listas para escuchar y guardar para WhatsApp */}
      {clips.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Audios grabados en esta sesión ({clips.length})
          </div>
          <div className="space-y-2">
            {clips.map((c) => (
              <div
                key={c.id}
                className="p-2.5 rounded-xl bg-zinc-950/75 border border-white/[0.07] flex flex-wrap items-center gap-3"
              >
                <div className="min-w-[150px] flex-1">
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    <span>{c.label}</span>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {formatDuration(c.durationSec)} · {formatSize(c.sizeBytes)}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-500 font-mono truncate">{c.filename}</div>
                </div>

                <audio controls src={c.url} className="h-8 max-w-[230px]" />

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => saveClipForWhatsApp(c)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <Download size={12} /> Guardar para WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteClip(c.id)}
                    className="p-1.5 rounded-lg bg-zinc-800 hover:bg-red-500/25 text-zinc-400 hover:text-red-300 transition"
                    title="Descartar grabación"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
