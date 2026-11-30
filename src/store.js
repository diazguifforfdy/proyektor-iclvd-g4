import { create } from 'zustand';

// Persistencia de la Lista de Culto en localStorage (manejo seguro de JSON).
// La clave se mantiene como 'proyektor_setlist' por compatibilidad con datos
// guardados por versiones anteriores de la aplicación.
const SETLIST_KEY = 'proyektor_setlist';
const PREFS_KEY = 'iclvd_projector_prefs_v1';
const PLAN_KEY = 'iclvd_service_plan_v1';

const cargarJson = (key, fallback) => {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : fallback;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const guardarJson = (key, value) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch { /* almacenamiento no disponible */ }
};

export const DEFAULT_STYLE_PREFS = {
  fuente: 'Montserrat, sans-serif',
  negrita: true,
  autoSize: true,
  tamanoLetra: 64,
  tamanoMaximoAuto: 112,
  mayusculas: true,
  colorTexto: '#ffffff',
  colorSombra: '#000000',
  sombraBlur: 22,
  sombraOpacidad: 85,
  interlineado: 1.18,
  paddingSuperior: 7,
  paddingLateral: 8,
  strokeWidth: 0,
  strokeColor: '#000000',
  alineacionVertical: 'center',
  alineacionHorizontal: 'center',
  iluminacion: 100,
  modoImagen: 'cover',
  mostrarPieFoto: false,
  velocidadCintillo: 25,
  modoBilingue: false,
  ambientePreset: 'aurora-esmeralda',
  transicion: 'fade',
  mostrarBarraInferior: true,
  aspectRatio: 'auto', // 'auto' | '16:9' | '4:3'
  mostrarGuiasSeguras: false,
  modoVentanaProyector: 'pip', // 'pip' | 'ventana'
};

const PERSISTED_PREF_KEYS = Object.keys(DEFAULT_STYLE_PREFS);

const cargarPrefs = () => {
  const parsed = cargarJson(PREFS_KEY, {});
  return parsed && typeof parsed === 'object' ? parsed : {};
};

const guardarPrefs = (state) => {
  const out = {};
  for (const k of PERSISTED_PREF_KEYS) {
    if (state[k] !== undefined) out[k] = state[k];
  }
  guardarJson(PREFS_KEY, out);
};

const savedPrefs = cargarPrefs();
const savedSetlist = (() => {
  const list = cargarJson(SETLIST_KEY, []);
  return Array.isArray(list) ? list : [];
})();
const savedPlan = (() => {
  const plan = cargarJson(PLAN_KEY, {});
  return {
    horaInicio: plan?.horaInicio || '19:00',
    nombreServicio: plan?.nombreServicio || 'Servicio General',
    notasGenerales: plan?.notasGenerales || '',
  };
})();

// Lista única y compartida de campos sincronizados entre Operador y Proyector (IPC + BroadcastChannel)
export const PROJECTOR_SYNC_KEYS = [
  'texto', 'titulo', 'textoSecundario', 'tituloSecundario', 'etiquetaSeccion',
  'fondo', 'ambientePreset', 'transicion', 'mostrarBarraInferior', 'modoBilingue',
  'isBlackout', 'showText', 'fuente', 'negrita', 'autoSize', 'tamanoLetra', 'tamanoMaximoAuto',
  'mayusculas', 'colorTexto', 'colorSombra', 'sombraBlur', 'sombraOpacidad', 'interlineado',
  'paddingSuperior', 'paddingLateral', 'strokeWidth', 'strokeColor',
  'alineacionVertical', 'alineacionHorizontal', 'aspectRatio', 'mostrarGuiasSeguras',
  'alertaEmergencia', 'iluminacion', 'modoImagen', 'mostrarPieFoto', 'pieFoto', 'velocidadCintillo',
];

export function extractProjectorPayload(state) {
  const payload = {};
  for (const key of PROJECTOR_SYNC_KEYS) {
    payload[key] = state[key];
  }
  return payload;
}

export const useStore = create((set) => ({
  texto: 'Dios te bendiga, eres Bienvenido',
  titulo: '',
  textoSecundario: '',
  tituloSecundario: '',
  etiquetaSeccion: '',
  // Metadatos adicionales para Stage Display / Atril de Músicos y Control Remoto
  textoConAcordes: '',
  tonoActual: '',
  siguienteTexto: '',
  siguienteEtiqueta: '',
  fondo: '#05090b',
  isBlackout: false,
  showText: true,

  // Opciones de estilo de proyección (panel Ajustes)
  fuente: savedPrefs.fuente ?? DEFAULT_STYLE_PREFS.fuente,
  negrita: savedPrefs.negrita ?? DEFAULT_STYLE_PREFS.negrita,
  autoSize: savedPrefs.autoSize ?? DEFAULT_STYLE_PREFS.autoSize,
  tamanoLetra: savedPrefs.tamanoLetra ?? DEFAULT_STYLE_PREFS.tamanoLetra,
  tamanoMaximoAuto: savedPrefs.tamanoMaximoAuto ?? DEFAULT_STYLE_PREFS.tamanoMaximoAuto,
  mayusculas: savedPrefs.mayusculas ?? DEFAULT_STYLE_PREFS.mayusculas,
  colorTexto: savedPrefs.colorTexto ?? DEFAULT_STYLE_PREFS.colorTexto,
  colorSombra: savedPrefs.colorSombra ?? DEFAULT_STYLE_PREFS.colorSombra,
  sombraBlur: savedPrefs.sombraBlur ?? DEFAULT_STYLE_PREFS.sombraBlur,
  sombraOpacidad: savedPrefs.sombraOpacidad ?? DEFAULT_STYLE_PREFS.sombraOpacidad,
  interlineado: savedPrefs.interlineado ?? DEFAULT_STYLE_PREFS.interlineado,
  paddingSuperior: savedPrefs.paddingSuperior ?? DEFAULT_STYLE_PREFS.paddingSuperior,
  paddingLateral: savedPrefs.paddingLateral ?? DEFAULT_STYLE_PREFS.paddingLateral,

  strokeWidth: savedPrefs.strokeWidth ?? DEFAULT_STYLE_PREFS.strokeWidth,
  strokeColor: savedPrefs.strokeColor ?? DEFAULT_STYLE_PREFS.strokeColor,
  alineacionVertical: savedPrefs.alineacionVertical ?? DEFAULT_STYLE_PREFS.alineacionVertical,
  alineacionHorizontal: savedPrefs.alineacionHorizontal ?? DEFAULT_STYLE_PREFS.alineacionHorizontal,
  aspectRatio: savedPrefs.aspectRatio ?? DEFAULT_STYLE_PREFS.aspectRatio,
  mostrarGuiasSeguras: savedPrefs.mostrarGuiasSeguras ?? DEFAULT_STYLE_PREFS.mostrarGuiasSeguras,
  modoVentanaProyector: savedPrefs.modoVentanaProyector ?? DEFAULT_STYLE_PREFS.modoVentanaProyector,

  modoBilingue: savedPrefs.modoBilingue ?? DEFAULT_STYLE_PREFS.modoBilingue,
  ambientePreset: savedPrefs.ambientePreset ?? DEFAULT_STYLE_PREFS.ambientePreset,
  transicion: savedPrefs.transicion ?? DEFAULT_STYLE_PREFS.transicion,
  mostrarBarraInferior: savedPrefs.mostrarBarraInferior ?? DEFAULT_STYLE_PREFS.mostrarBarraInferior,

  iluminacion: savedPrefs.iluminacion ?? DEFAULT_STYLE_PREFS.iluminacion,
  modoImagen: savedPrefs.modoImagen ?? DEFAULT_STYLE_PREFS.modoImagen,
  mostrarPieFoto: savedPrefs.mostrarPieFoto ?? DEFAULT_STYLE_PREFS.mostrarPieFoto,
  pieFoto: '',
  velocidadCintillo: savedPrefs.velocidadCintillo ?? DEFAULT_STYLE_PREFS.velocidadCintillo,

  setEstado: (nuevoEstado) => {
    set((state) => {
      const actualizacion = typeof nuevoEstado === 'function' ? nuevoEstado(state) : nuevoEstado;
      const next = { ...state, ...actualizacion };
      guardarPrefs(next);
      return next;
    });
  },

  resetEstilos: () => {
    set((state) => {
      const next = { ...state, ...DEFAULT_STYLE_PREFS };
      guardarPrefs(next);
      return next;
    });
  },

  enviarTexto: (texto, nuevoTitulo = '', opciones = {}) => {
    const opts = opciones && typeof opciones === 'object' ? opciones : {};
    set({
      texto,
      titulo: nuevoTitulo,
      textoSecundario: opts.textoSecundario || '',
      tituloSecundario: opts.tituloSecundario || '',
      etiquetaSeccion: opts.etiquetaSeccion || '',
      textoConAcordes: opts.textoConAcordes !== undefined ? opts.textoConAcordes : texto,
      tonoActual: opts.tonoActual || '',
      siguienteTexto: opts.siguienteTexto || '',
      siguienteEtiqueta: opts.siguienteEtiqueta || '',
      showText: true,
      isBlackout: false,
    });
  },

  setFondo: (fondo) => {
    set((state) => {
      const isCustomImage = typeof fondo === 'string' && fondo.includes('url(');
      const next = {
        ...state,
        fondo,
        isBlackout: false,
        ...(isCustomImage ? { ambientePreset: 'ninguno' } : {}),
      };
      if (isCustomImage) guardarPrefs(next);
      return next;
    });
  },

  toggleBlackout: () => set((state) => ({ isBlackout: !state.isBlackout })),
  toggleText: () => set((state) => ({ showText: !state.showText })),

  // Lista de Culto / Plan de Servicio con horarios, duración y responsables
  listaCulto: savedSetlist,
  planServicio: savedPlan,

  setPlanServicio: (patch) => set((state) => {
    const planServicio = { ...state.planServicio, ...patch };
    guardarJson(PLAN_KEY, planServicio);
    return { planServicio };
  }),

  agregarAListaCulto: (item) => set((state) => {
    const defaultDuracion = item.tipo === 'alabanza' ? 5 : item.tipo === 'mensaje' ? 35 : item.tipo === 'biblia' ? 3 : 10;
    const listaCulto = [
      ...state.listaCulto,
      {
        duracionMin: defaultDuracion,
        responsable: '',
        notas: '',
        ...item,
        id: item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      },
    ];
    guardarJson(SETLIST_KEY, listaCulto);
    return { listaCulto };
  }),

  actualizarItemListaCulto: (id, patch) => set((state) => {
    const listaCulto = state.listaCulto.map((it) => (it.id === id ? { ...it, ...patch } : it));
    guardarJson(SETLIST_KEY, listaCulto);
    return { listaCulto };
  }),

  quitarDeListaCulto: (id) => set((state) => {
    const listaCulto = state.listaCulto.filter((it) => it.id !== id);
    guardarJson(SETLIST_KEY, listaCulto);
    return { listaCulto };
  }),

  moverItemListaCulto: (id, direccion) => set((state) => {
    const idx = state.listaCulto.findIndex((it) => it.id === id);
    if (idx === -1) return {};
    const nuevoIdx = idx + direccion;
    if (nuevoIdx < 0 || nuevoIdx >= state.listaCulto.length) return {};
    const lista = [...state.listaCulto];
    const [item] = lista.splice(idx, 1);
    lista.splice(nuevoIdx, 0, item);
    guardarJson(SETLIST_KEY, lista);
    return { listaCulto: lista };
  }),

  vaciarListaCulto: () => {
    guardarJson(SETLIST_KEY, []);
    set({ listaCulto: [] });
  },

  reemplazarListaCulto: (items) => {
    const lista = (Array.isArray(items) ? items : []).map((it, i) => ({
      duracionMin: it?.duracionMin ?? 5,
      responsable: it?.responsable ?? '',
      notas: it?.notas ?? '',
      ...it,
      id: it && it.id ? it.id : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${i}`,
    }));
    guardarJson(SETLIST_KEY, lista);
    set({ listaCulto: lista });
  },

  // Temporizador de escenario / predicación (visible en cabina y en Stage Display remoto)
  stageTimer: {
    running: false,
    durationSec: 1800,
    remainingSec: 1800,
    label: 'Predicación',
    endsAt: null,
  },
  setStageTimer: (patch) => set((state) => ({
    stageTimer: typeof patch === 'function' ? patch(state.stageTimer) : { ...state.stageTimer, ...patch },
  })),

  // Alerta de emergencia (ticker en vivo sobre el proyector)
  alertaEmergencia: { visible: false, texto: '' },
  setAlertaEmergencia: (alerta) => set((state) => ({
    alertaEmergencia: typeof alerta === 'function'
      ? { ...state.alertaEmergencia, ...alerta(state.alertaEmergencia) }
      : { ...state.alertaEmergencia, ...alerta },
  })),
}));
