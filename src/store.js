import { create } from 'zustand';

// Persistencia de la Lista de Culto en localStorage (manejo seguro de JSON).
// La clave se mantiene como 'proyektor_setlist' por compatibilidad con datos
// guardados por versiones anteriores de la aplicación.
const SETLIST_KEY = 'proyektor_setlist';
const PREFS_KEY = 'iclvd_projector_prefs_v1';

const cargarSetlist = () => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SETLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const guardarSetlist = (lista) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETLIST_KEY, JSON.stringify(lista));
  } catch { /* almacenamiento no disponible */ }
};

const PERSISTED_PREF_KEYS = [
  'fuente', 'negrita', 'autoSize', 'tamanoLetra', 'mayusculas',
  'colorTexto', 'colorSombra', 'paddingSuperior', 'paddingLateral',
  'strokeWidth', 'strokeColor', 'alineacionVertical', 'iluminacion',
  'modoImagen', 'mostrarPieFoto', 'velocidadCintillo',
  'modoBilingue', 'ambientePreset', 'transicion', 'mostrarBarraInferior',
];

const cargarPrefs = () => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const guardarPrefs = (state) => {
  if (typeof window === 'undefined') return;
  try {
    const out = {};
    for (const k of PERSISTED_PREF_KEYS) {
      if (state[k] !== undefined) out[k] = state[k];
    }
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(out));
  } catch { /* almacenamiento no disponible */ }
};

const savedPrefs = cargarPrefs();

// Lista única y compartida de campos sincronizados entre Operador y Proyector (IPC + BroadcastChannel)
export const PROJECTOR_SYNC_KEYS = [
  'texto', 'titulo', 'textoSecundario', 'tituloSecundario', 'etiquetaSeccion',
  'fondo', 'ambientePreset', 'transicion', 'mostrarBarraInferior', 'modoBilingue',
  'isBlackout', 'showText', 'fuente', 'negrita', 'autoSize', 'tamanoLetra',
  'mayusculas', 'colorTexto', 'colorSombra', 'paddingSuperior', 'paddingLateral',
  'strokeWidth', 'strokeColor', 'alineacionVertical', 'alertaEmergencia',
  'iluminacion', 'modoImagen', 'mostrarPieFoto', 'pieFoto', 'velocidadCintillo',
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
  fondo: '#05090b',
  isBlackout: false,
  showText: true,

  // Opciones de estilo de proyección (panel Estilos)
  fuente: savedPrefs.fuente ?? 'Montserrat, sans-serif',
  negrita: savedPrefs.negrita ?? true,
  autoSize: savedPrefs.autoSize ?? true,
  tamanoLetra: savedPrefs.tamanoLetra ?? 64,
  mayusculas: savedPrefs.mayusculas ?? true,
  colorTexto: savedPrefs.colorTexto ?? '#ffffff',
  colorSombra: savedPrefs.colorSombra ?? '#000000',
  paddingSuperior: savedPrefs.paddingSuperior ?? 7,
  paddingLateral: savedPrefs.paddingLateral ?? 8,

  // Contorno de texto (stroke) y alineación vertical del proyector
  strokeWidth: savedPrefs.strokeWidth ?? 0,
  strokeColor: savedPrefs.strokeColor ?? '#000000',
  alineacionVertical: savedPrefs.alineacionVertical ?? 'center',

  // Nuevo: Modo bilingüe (ES arriba / EN abajo) y Diseño minimalista con ambiente
  modoBilingue: savedPrefs.modoBilingue ?? false,
  ambientePreset: savedPrefs.ambientePreset ?? 'aurora-esmeralda', // 'aurora-esmeralda' | 'noche-profunda' | 'ambar-calido' | 'azul-celestial' | 'vino-suave' | 'ninguno'
  transicion: savedPrefs.transicion ?? 'fade', // 'fade' | 'slide' | 'zoom' | 'none'
  mostrarBarraInferior: savedPrefs.mostrarBarraInferior ?? true,

  setEstado: (nuevoEstado) => {
    set((state) => {
      const actualizacion = typeof nuevoEstado === 'function' ? nuevoEstado(state) : nuevoEstado;
      const next = { ...state, ...actualizacion };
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
      showText: true,
      isBlackout: false,
    });
  },

  setFondo: (fondo) => {
    set((state) => {
      // Si el usuario elige una imagen o color personalizado, desactiva el preset ambiental
      // para que se vea limpio el fondo elegido (a menos que vuelva a activar un ambiente)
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

  // Lista de Culto dinámica (setlist) con persistencia automática en localStorage
  listaCulto: cargarSetlist(),
  agregarAListaCulto: (item) => set((state) => {
    const listaCulto = [...state.listaCulto, { ...item, id: item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }];
    guardarSetlist(listaCulto);
    return { listaCulto };
  }),
  quitarDeListaCulto: (id) => set((state) => {
    const listaCulto = state.listaCulto.filter((it) => it.id !== id);
    guardarSetlist(listaCulto);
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
    guardarSetlist(lista);
    return { listaCulto: lista };
  }),
  vaciarListaCulto: () => {
    guardarSetlist([]);
    set({ listaCulto: [] });
  },

  // Reemplaza toda la lista (usado al importar un respaldo desde archivo)
  reemplazarListaCulto: (items) => {
    const lista = (Array.isArray(items) ? items : []).map((it, i) => ({
      ...it,
      id: it && it.id ? it.id : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${i}`
    }));
    guardarSetlist(lista);
    set({ listaCulto: lista });
  },

  // Alerta de emergencia (ticker en vivo sobre el proyector)
  alertaEmergencia: { visible: false, texto: '' },
  setAlertaEmergencia: (alerta) => set((state) => ({
    alertaEmergencia: typeof alerta === 'function'
      ? { ...state.alertaEmergencia, ...alerta(state.alertaEmergencia) }
      : { ...state.alertaEmergencia, ...alerta },
  })),

  // Iluminación (dimmer) y ajuste de imagen del proyector
  iluminacion: savedPrefs.iluminacion ?? 100,
  modoImagen: savedPrefs.modoImagen ?? 'cover',   // 'cover' | 'contain' | 'fill'
  mostrarPieFoto: savedPrefs.mostrarPieFoto ?? false,
  pieFoto: '',
  velocidadCintillo: savedPrefs.velocidadCintillo ?? 25,
}));
