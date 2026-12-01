import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic, MicOff, MonitorSpeaker, Sparkles, ChevronDown, ChevronUp,
  BookOpen, FileText, Play, ListPlus, Settings2, Trash2, Send, Volume2, Radio,
  Music, Zap,
} from 'lucide-react';
import { detectBibleReferences, extractSermonTopics } from './sermonDetector';
import { detectSungSong, detectActiveStanzaIndex } from './autoFollowEngine';
import { getEnglishBookName, getEnglishVerseAsync } from '../biblia/bilingualBible';
import { suggestBible } from '../../searchBible';

const AUDIO_CFG_KEY = 'iclvd_live_audio_cfg_v1';

function loadAudioConfig() {
  try {
    const raw = window.localStorage.getItem(AUDIO_CFG_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveAudioConfig(cfg) {
  try {
    window.localStorage.setItem(AUDIO_CFG_KEY, JSON.stringify(cfg));
  } catch { /* ignore */ }
}

export default function LiveAudioAssistant({
  bibliaData = [],
  allSongs = [],
  activeSongStanzas = [],
  activeStanzaIndex = -1,
  modoBilingue = false,
  onProjectVerse,
  onProjectQuote,
  onSelectSong,
  onSelectStanza,
  onAddToSetlist,
  onTranscriptChunk,
  onNotify,
}) {
  const savedCfg = loadAudioConfig() || {};
  const [expanded, setExpanded] = useState(false);
  const [showConfig, setShowConfig] = useState(false);

  // Modo del asistente: 'sugerir' (Copiloto seguro) | 'auto-biblia' | 'auto-culto' (Biblia + estrofas auto)
  const [autoMode, setAutoMode] = useState(savedCfg.autoMode || 'sugerir');

  // Fuente de audio y motor de transcripción
  const [sourceMode, setSourceMode] = useState(savedCfg.sourceMode || 'system'); // 'system' (Zoom/PC loopback) | 'mic'
  const [sttMode, setSttMode] = useState(savedCfg.sttMode || 'webspeech'); // 'webspeech' | 'whisper'
  const [whisperEndpoint, setWhisperEndpoint] = useState(savedCfg.whisperEndpoint || 'http://127.0.0.1:8080/inference');
  const [whisperApiKey, setWhisperApiKey] = useState(savedCfg.whisperApiKey || '');
  const [whisperModel, setWhisperModel] = useState(savedCfg.whisperModel || 'whisper-1');
  const [language, setLanguage] = useState(savedCfg.language || 'es');
  const [audioDevices, setAudioDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState(savedCfg.selectedDeviceId || '');

  // Estado de escucha en vivo
  const [listening, setListening] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [statusText, setStatusText] = useState('En espera');
  const [transcript, setTranscript] = useState('');
  const [manualInput, setManualInput] = useState('');

  // Sugerencias discretas
  const [topics, setTopics] = useState([]);
  const [bibleSuggestions, setBibleSuggestions] = useState([]);
  const [messageSuggestions, setMessageSuggestions] = useState([]);
  const [songSuggestions, setSongSuggestions] = useState([]);

  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(null);
  const speechRef = useRef(null);
  const recorderTimerRef = useRef(null);
  const activeRecorderRef = useRef(null);
  const peakEnergyRef = useRef(0);
  const listeningRef = useRef(false);
  const lastQueryRef = useRef('');
  const lastAutoVerseRef = useRef('');
  const lastAutoStanzaTsRef = useRef(0);

  useEffect(() => {
    saveAudioConfig({
      autoMode,
      sourceMode,
      sttMode,
      whisperEndpoint,
      whisperApiKey,
      whisperModel,
      language,
      selectedDeviceId,
    });
  }, [autoMode, sourceMode, sttMode, whisperEndpoint, whisperApiKey, whisperModel, language, selectedDeviceId]);

  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const list = await navigator.mediaDevices.enumerateDevices();
      setAudioDevices(list.filter((d) => d.kind === 'audioinput'));
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    refreshDevices();
  }, [refreshDevices]);

  // Analiza la transcripción acumulada (últimos ~450 caracteres) para detectar citas, alabanzas, estrofas y tema
  const analyzeTranscript = useCallback(async (fullText) => {
    const recent = String(fullText || '').slice(-450);
    if (!recent.trim()) return;

    // 1) Referencias bíblicas explícitas (100% offline, instantáneo)
    const explicitRefs = detectBibleReferences(recent, bibliaData);

    // 1b) Modo Automático Bíblico: proyecta sola la última cita explícita de alta confianza
    if ((autoMode === 'auto-biblia' || autoMode === 'auto-culto') && explicitRefs.length > 0 && onProjectVerse) {
      const latest = explicitRefs[explicitRefs.length - 1];
      if (latest && latest.ref && latest.ref !== lastAutoVerseRef.current) {
        lastAutoVerseRef.current = latest.ref;
        let enText = '';
        let enRef = '';
        if (modoBilingue) {
          try {
            enText = await getEnglishVerseAsync(latest.book, latest.chapter, latest.verse);
            enRef = `${getEnglishBookName(latest.book)} ${latest.chapter}:${latest.verse}`;
          } catch { /* ignore */ }
        }
        onProjectVerse(latest.text, latest.ref, enText, enRef);
        onNotify?.(`⚡ Auto Biblia proyectó: ${latest.ref}`);
      }
    }

    // 2) Detección de Alabanza cantada en vivo ("¿Qué está cantando el director?")
    if (Array.isArray(allSongs) && allSongs.length > 0) {
      const detectedSongs = detectSungSong(recent, allSongs, 3);
      setSongSuggestions(detectedSongs);
    }

    // 2b) Auto-Follow de estrofas en la canción activa (solo en modo 'auto-culto')
    if (
      autoMode === 'auto-culto' &&
      Array.isArray(activeSongStanzas) &&
      activeSongStanzas.length > 1 &&
      onSelectStanza
    ) {
      const now = Date.now();
      if (now - lastAutoStanzaTsRef.current >= 2600) {
        const match = detectActiveStanzaIndex(recent, activeSongStanzas, activeStanzaIndex);
        if (match && match.index !== activeStanzaIndex) {
          lastAutoStanzaTsRef.current = now;
          onSelectStanza(match.index);
          onNotify?.(`🎵 Auto-Estrofa avanzó a la diapositiva ${match.index + 1}`);
        }
      }
    }

    // 3) Extracción de temas/palabras clave del sermón
    const { keywords, query } = extractSermonTopics(recent, 5);
    setTopics(keywords);

    // 4) Si no hubo cita exacta, busca versículos temáticos en el índice local de la Biblia
    let combinedVerses = [...explicitRefs];
    if (query && combinedVerses.length < 4) {
      try {
        const semantic = suggestBible(query, 4) || [];
        for (const v of semantic) {
          const ref = `${v.libro} ${v.capitulo}:${v.numero}`;
          if (!combinedVerses.some((e) => e.ref === ref)) {
            combinedVerses.push({
              book: v.libro,
              chapter: v.capitulo,
              verse: v.numero,
              text: v.texto,
              ref,
              confidence: 'tema',
            });
          }
        }
      } catch { /* ignore */ }
    }
    setBibleSuggestions(combinedVerses.slice(0, 5));

    // 5) Consulta discreta a mensajes.db (FTS5) cuando cambia el tema
    if (query && query !== lastQueryRef.current && window.electronAPI?.mensajes?.buscar) {
      lastQueryRef.current = query;
      try {
        const res = await window.electronAPI.mensajes.buscar(query);
        if (Array.isArray(res)) {
          setMessageSuggestions(res.slice(0, 4));
        }
      } catch { /* ignore */ }
    }
  }, [bibliaData, allSongs, activeSongStanzas, activeStanzaIndex, autoMode, modoBilingue, onProjectVerse, onSelectStanza, onNotify]);

  useEffect(() => {
    if (!transcript.trim()) return;
    const t = setTimeout(() => analyzeTranscript(transcript), 350);
    return () => clearTimeout(t);
  }, [transcript, analyzeTranscript]);

  const stopListening = useCallback(() => {
    listeningRef.current = false;
    setListening(false);
    setAudioLevel(0);
    setStatusText('En espera');

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recorderTimerRef.current) {
      clearInterval(recorderTimerRef.current);
      recorderTimerRef.current = null;
    }
    if (activeRecorderRef.current) {
      try { activeRecorderRef.current.stop(); } catch { /* ignore */ }
      activeRecorderRef.current = null;
    }
    if (speechRef.current) {
      try { speechRef.current.onend = null; speechRef.current.stop(); } catch { /* ignore */ }
      speechRef.current = null;
    }
    if (audioCtxRef.current) {
      try { audioCtxRef.current.close(); } catch { /* ignore */ }
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => stopListening, [stopListening]);

  // Inicia el ciclo de chunks para Whisper (Local Offline o API en nube)
  const startWhisperLoop = useCallback((audioStream) => {
    if (!window.MediaRecorder) {
      setStatusText('MediaRecorder no soportado');
      return;
    }
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';

    const recordChunk = () => {
      if (!listeningRef.current || !audioStream.active) return;
      const chunks = [];
      let mr;
      try {
        mr = new MediaRecorder(audioStream, { mimeType });
      } catch {
        mr = new MediaRecorder(audioStream);
      }
      activeRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      mr.onstop = async () => {
        // VAD ligero: si hubo silencio total en el bloque, evita enviar audio vacío
        if (peakEnergyRef.current < 4 || chunks.length === 0) return;
        peakEnergyRef.current = 0;

        try {
          const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
          const ab = await blob.arrayBuffer();
          const audioBytes = new Uint8Array(ab);

          if (window.electronAPI?.transcribeAudio) {
            const res = await window.electronAPI.transcribeAudio({
              audioBytes,
              mimeType: blob.type,
              endpoint: whisperEndpoint,
              apiKey: whisperApiKey,
              model: whisperModel,
              language,
            });
            if (res && res.ok && res.text) {
              const chunk = String(res.text).trim();
              setTranscript((prev) => `${prev} ${chunk}`.trim().slice(-1500));
              if (onTranscriptChunk && chunk) onTranscriptChunk(chunk);
              setStatusText('Escuchando y analizando');
            } else if (res && res.error) {
              setStatusText(res.error);
            }
          }
        } catch (err) {
          setStatusText('Sin conexión a servidor Whisper');
        }
      };

      mr.start();
      setTimeout(() => {
        if (mr.state === 'recording') {
          try { mr.stop(); } catch { /* ignore */ }
        }
      }, 5500);
    };

    recordChunk();
    recorderTimerRef.current = setInterval(recordChunk, 6000);
  }, [whisperEndpoint, whisperApiKey, whisperModel, language, onTranscriptChunk]);

  // Inicia Web Speech API (reconocimiento continuo en vivo)
  const startWebSpeech = useCallback(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setStatusText('Web Speech no disponible: usa modo Whisper o entrada manual');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = language === 'en' ? 'en-US' : 'es-ES';
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event) => {
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalChunk += ' ' + event.results[i][0].transcript;
        }
      }
      if (finalChunk.trim()) {
        const chunk = finalChunk.trim();
        setTranscript((prev) => `${prev} ${chunk}`.trim().slice(-1500));
        if (onTranscriptChunk) onTranscriptChunk(chunk);
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'network') {
        setStatusText('Web Speech requiere internet (cambia a Whisper local para modo offline)');
      } else if (e.error !== 'no-speech') {
        setStatusText(`Audio activo (${e.error})`);
      }
    };
    rec.onend = () => {
      if (listeningRef.current) {
        try { rec.start(); } catch { /* ignore */ }
      }
    };
    speechRef.current = rec;
    try {
      rec.start();
    } catch { /* ignore */ }
  }, [language]);

  const startListening = async () => {
    try {
      setStatusText('Conectando audio...');
      let rawStream;

      if (sourceMode === 'system') {
        // Captura audio del sistema / Zoom vía WASAPI loopback en Electron
        rawStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        // Descarta la pista de video de inmediato para consumir 0% GPU/CPU
        rawStream.getVideoTracks().forEach((vt) => {
          vt.stop();
          rawStream.removeTrack(vt);
        });
        if (rawStream.getAudioTracks().length === 0) {
          throw new Error('No se recibió pista de audio del sistema. Verifica que Zoom o el PC esté reproduciendo audio.');
        }
      } else {
        const audioConstraint = selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : true;
        rawStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint, video: false });
      }

      streamRef.current = rawStream;
      listeningRef.current = true;
      setListening(true);
      refreshDevices();

      // Analizador de nivel de señal (VU meter discreto)
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(rawStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!listeningRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = Math.min(100, Math.round((sum / dataArray.length) * 1.4));
        if (avg > peakEnergyRef.current) peakEnergyRef.current = avg;
        setAudioLevel(avg);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);

      if (sttMode === 'whisper') {
        setStatusText(sourceMode === 'system' ? 'Escuchando PC / Zoom (Whisper)' : 'Escuchando Mic (Whisper)');
        startWhisperLoop(rawStream);
      } else {
        setStatusText(sourceMode === 'system' ? 'Audio PC / Zoom conectado' : 'Escuchando Micrófono');
        startWebSpeech();
      }
      setExpanded(true);
    } catch (err) {
      stopListening();
      const msg = err?.message || 'No se pudo iniciar la captura de audio.';
      setStatusText(msg);
      if (onNotify) onNotify(msg);
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const val = manualInput.trim();
    if (!val) return;
    setTranscript((prev) => `${prev} ${val}`.trim().slice(-1500));
    setManualInput('');
  };

  const handleProjectSuggestedVerse = async (v) => {
    let enText = '';
    let enRef = '';
    if (modoBilingue) {
      enText = await getEnglishVerseAsync(v.book, v.chapter, v.verse);
      enRef = `${getEnglishBookName(v.book)} ${v.chapter}:${v.verse}`;
    }
    if (onProjectVerse) {
      onProjectVerse(v.text, v.ref, enText, enRef);
    }
  };

  const handleProjectMessageQuote = (m) => {
    const cleanSnippet = String(m.snippet || m.titulo || '').replace(/\[\[|\]\]/g, '').trim();
    const title = `${m.codigo || ''} ${m.titulo || ''}${m.numero ? ` (Párr. ${m.numero})` : ''}`.trim();
    if (onProjectQuote) onProjectQuote(cleanSnippet, title);
  };

  const totalSuggestions = bibleSuggestions.length + messageSuggestions.length + songSuggestions.length;

  return (
    <div className="border-t border-white/[0.07] bg-[#090d14]/95 backdrop-blur-xl transition-all">
      {/* Barra discreta compacta */}
      <div className="px-5 py-2 flex items-center gap-3 text-xs">
        <button
          onClick={listening ? stopListening : startListening}
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg font-semibold transition border ${
            listening
              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
              : 'bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:bg-white/[0.08] hover:text-white'
          }`}
          title="Conectar al audio del PC/Zoom o micrófono para sugerencias y modo automático"
        >
          {listening ? <Radio size={14} className="animate-pulse text-emerald-400" /> : <MonitorSpeaker size={14} className="text-emerald-400" />}
          <span>{listening ? 'Escuchando Culto' : 'Asistente Audio (Zoom/PC)'}</span>
        </button>

        {/* Selector de Modo: Copiloto (Sugerir) | Auto Biblia | Auto Culto */}
        <div
          className="inline-flex items-center rounded-lg bg-white/[0.04] border border-white/[0.08] p-0.5 shrink-0"
          title="Elige si el asistente solo sugiere, proyecta citas bíblicas automáticamente o también sigue estrofas"
        >
          {[
            ['sugerir', 'Copiloto'],
            ['auto-biblia', 'Auto Biblia'],
            ['auto-culto', 'Auto Culto'],
          ].map(([modeId, label]) => (
            <button
              key={modeId}
              type="button"
              onClick={() => {
                setAutoMode(modeId);
                onNotify?.(
                  modeId === 'sugerir'
                    ? 'Modo Copiloto: sugiere alabanzas y versículos para proyectar con 1 clic.'
                    : modeId === 'auto-biblia'
                    ? '⚡ Auto Biblia activo: proyectará citas bíblicas explícitas al escucharlas.'
                    : '⚡ Auto Culto activo: proyecta citas bíblicas y avanza estrofas de la alabanza activa.'
                );
              }}
              className={`px-2 py-1 rounded-md text-[10px] font-bold transition inline-flex items-center gap-1 ${
                autoMode === modeId
                  ? modeId === 'sugerir'
                    ? 'bg-zinc-700 text-white'
                    : 'bg-amber-500/25 text-amber-200 border border-amber-500/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {modeId !== 'sugerir' && <Zap size={10} />}
              {label}
            </button>
          ))}
        </div>

        {/* VU meter discreto */}
        {listening && (
          <div className="flex items-center gap-1.5" title={`Nivel de señal: ${audioLevel}%`}>
            <Volume2 size={13} className="text-emerald-400/80" />
            <div className="w-20 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-75"
                style={{ width: `${audioLevel}%` }}
              />
            </div>
          </div>
        )}

        {/* Temas detectados en vivo */}
        <div className="flex-1 flex items-center gap-2 min-w-0 overflow-hidden">
          {topics.length > 0 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <Sparkles size={13} className="text-teal-400 shrink-0" />
              <span className="text-[11px] text-zinc-500 shrink-0">Tema:</span>
              {topics.map((t) => (
                <span key={t} className="px-2 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/25 text-teal-300 text-[11px] capitalize shrink-0">
                  {t}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-[11px] text-zinc-500 truncate">{statusText}</span>
          )}
        </div>

        {/* Badge de sugerencias listas */}
        {totalSuggestions > 0 && !expanded && (
          <button
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/25 transition shrink-0"
          >
            <Sparkles size={12} /> {totalSuggestions} sugerencias
          </button>
        )}

        <button
          onClick={() => setShowConfig((v) => !v)}
          className={`p-1.5 rounded-lg border transition ${showConfig ? 'bg-white/10 border-white/20 text-white' : 'border-transparent text-zinc-400 hover:text-white hover:bg-white/5'}`}
          title="Configurar fuente de audio (Zoom / Micrófono / Whisper)"
        >
          <Settings2 size={14} />
        </button>

        <button
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition"
          title={expanded ? 'Contraer asistente' : 'Expandir sugerencias'}
        >
          {expanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      </div>

      {/* Panel de configuración de Audio / Zoom / STT */}
      {showConfig && (
        <div className="px-5 py-3 border-t border-white/[0.06] bg-black/30 flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2 text-zinc-400">
            <span>Fuente:</span>
            <select
              value={sourceMode}
              onChange={(e) => setSourceMode(e.target.value)}
              disabled={listening}
              className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1 text-zinc-200"
            >
              <option value="system">Audio del PC / Zoom (Loopback)</option>
              <option value="mic">Micrófono / Interfaz / Cable Virtual</option>
            </select>
          </label>

          {sourceMode === 'mic' && (
            <label className="flex items-center gap-2 text-zinc-400">
              <span>Dispositivo:</span>
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                disabled={listening}
                className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1 text-zinc-200 max-w-[200px]"
              >
                <option value="">Predeterminado</option>
                {audioDevices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Entrada de audio ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex items-center gap-2 text-zinc-400">
            <span>Motor voz:</span>
            <select
              value={sttMode}
              onChange={(e) => setSttMode(e.target.value)}
              disabled={listening}
              className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1 text-zinc-200"
            >
              <option value="webspeech">Web Speech (Online rápido)</option>
              <option value="whisper">Whisper (Local Offline o API Zoom)</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-zinc-400">
            <span>Idioma:</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              disabled={listening}
              className="bg-zinc-900 border border-white/10 rounded-lg px-2 py-1 text-zinc-200"
            >
              <option value="es">Español</option>
              <option value="en">English</option>
            </select>
          </label>

          {sttMode === 'whisper' && (
            <>
              <input
                type="text"
                value={whisperEndpoint}
                onChange={(e) => setWhisperEndpoint(e.target.value)}
                placeholder="URL Whisper (ej. http://127.0.0.1:8080/inference o Groq/OpenAI)"
                className="flex-1 min-w-[240px] bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1 text-zinc-200"
              />
              <input
                type="password"
                value={whisperApiKey}
                onChange={(e) => setWhisperApiKey(e.target.value)}
                placeholder="API Key (opcional para local)"
                className="w-40 bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1 text-zinc-200"
              />
              <input
                type="text"
                value={whisperModel}
                onChange={(e) => setWhisperModel(e.target.value)}
                placeholder="Modelo (ej. whisper-1 / whisper-large-v3)"
                className="w-36 bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1 text-zinc-200"
              />
            </>
          )}
        </div>
      )}

      {/* Drawer expandido de sugerencias discretas */}
      {expanded && (
        <div className="px-5 py-3 border-t border-white/[0.06] space-y-3 max-h-64 overflow-y-auto custom-scrollbar">
          {/* Transcripción + entrada rápida */}
          <div className="flex items-center gap-2">
            <form onSubmit={handleManualSubmit} className="flex-1 flex items-center gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Escribe o dicta frase del pastor (ej: 'Juan 3 16' o 'la fe perfecta') para sugerencias instantáneas..."
                className="flex-1 h-8 bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 text-xs text-zinc-200 placeholder-zinc-500 focus:border-emerald-500/60"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-white text-xs font-semibold transition"
              >
                <Send size={12} /> Analizar
              </button>
            </form>
            {transcript && (
              <button
                onClick={() => { setTranscript(''); setTopics([]); setBibleSuggestions([]); setMessageSuggestions([]); lastQueryRef.current = ''; }}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/20 text-zinc-400 hover:text-red-300 transition"
                title="Limpiar contexto del sermón"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>

          {transcript && (
            <p className="text-[11px] text-zinc-400 bg-white/[0.02] border border-white/[0.05] rounded-lg px-3 py-1.5 line-clamp-2 italic">
              “{transcript.slice(-260)}”
            </p>
          )}

          {/* Alabanzas detectadas en vivo (cambio de última hora) */}
          {songSuggestions.length > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-500/[0.08] border border-amber-500/30 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
                <Music size={12} /> Alabanza detectada en vivo (¿cambió el canto?)
              </div>
              <div className="flex flex-wrap gap-2">
                {songSuggestions.map((item, idx) => (
                  <div
                    key={`${item.song.titulo}-${idx}`}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-950/70 border border-amber-500/25 text-xs"
                  >
                    <span className="font-bold text-amber-100 truncate max-w-[200px]">{item.song.titulo}</span>
                    <span className="text-[10px] font-mono text-amber-300/80">{item.confidence}%</span>
                    {onSelectSong && (
                      <button
                        type="button"
                        onClick={() => onSelectSong(item.song, false)}
                        className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-semibold transition"
                      >
                        Abrir
                      </button>
                    )}
                    {onSelectSong && (
                      <button
                        type="button"
                        onClick={() => onSelectSong(item.song, true)}
                        className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold transition"
                      >
                        Proyectar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Columnas de sugerencias discretas: Versículos | Citas de Mensajes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Versículos sugeridos */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-400/90">
                <BookOpen size={12} /> Versículos sugeridos {modoBilingue ? '(ES + EN)' : ''}
              </div>
              {bibleSuggestions.length === 0 ? (
                <p className="text-[11px] text-zinc-500 py-2">
                  Esperando referencias bíblicas o tema del sermón...
                </p>
              ) : (
                bibleSuggestions.map((v) => (
                  <div
                    key={v.ref}
                    className="group flex items-start gap-2 p-2 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-emerald-500/40 transition"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-zinc-100">{v.ref}</span>
                        <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-bold ${v.confidence === 'exacta' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-teal-500/15 text-teal-300'}`}>
                          {v.confidence}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">{v.text}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleProjectSuggestedVerse(v)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-white text-[10px] font-bold transition"
                        title="Proyectar versículo ahora"
                      >
                        <Play size={10} /> Proyectar
                      </button>
                      {onAddToSetlist && (
                        <button
                          onClick={() => onAddToSetlist({ tipo: 'biblia', titulo: v.ref, subtitulo: v.text.slice(0, 60), data: { libro: v.book, capitulo: v.chapter, versiculo: v.verse, texto: v.text } })}
                          className="p-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-300 transition"
                          title="Agregar a lista de culto"
                        >
                          <ListPlus size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Citas de los Mensajes sugeridas */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-teal-400/90">
                <FileText size={12} /> Citas de Mensajes relacionadas
              </div>
              {messageSuggestions.length === 0 ? (
                <p className="text-[11px] text-zinc-500 py-2">
                  Las citas relacionadas de mensajes.db aparecerán aquí discretamente.
                </p>
              ) : (
                messageSuggestions.map((m, i) => (
                  <div
                    key={`${m.mensaje_id || m.id}-${m.numero || i}`}
                    className="flex items-start gap-2 p-2 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-teal-500/40 transition"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-zinc-100 truncate">
                        {m.codigo ? `${m.codigo} · ` : ''}{m.titulo}
                        {m.numero ? ` (Párr. ${m.numero})` : ''}
                      </div>
                      {m.snippet && (
                        <p className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">
                          {String(m.snippet).replace(/\[\[|\]\]/g, '')}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => handleProjectMessageQuote(m)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-600/80 hover:bg-teal-500 text-white text-[10px] font-bold transition shrink-0"
                      title="Proyectar cita ahora"
                    >
                      <Play size={10} /> Proyectar
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
