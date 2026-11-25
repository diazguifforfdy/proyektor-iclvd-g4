import { create } from 'zustand';

// Persistencia de la Lista de Culto en localStorage (manejo seguro de JSON).
// La clave se mantiene como 'proyektor_setlist' por compatibilidad con datos
// guardados por versiones anteriores de la aplicación.
const SETLIST_KEY = 'proyektor_setlist';
const cargarSetlist = () => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SETLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
};
const guardarSetlist = (lista) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETLIST_KEY, JSON.stringify(lista));
  } catch (err) { /* almacenamiento no disponible */ }
};

export const useStore = create((set) => ({
  texto: 'Dios te bendiga, eres Bienvenido',
  titulo: '',
  fondo: 'linear-gradient(to bottom right, #000000, #1e293b)',
  isBlackout: false,
  showText: true,

  // Opciones de estilo de proyección (panel ⚙️)
  fuente: 'Montserrat, sans-serif',
  negrita: false,
  autoSize: true,
  tamanoLetra: 64,   // tamaño manual de fuente (px) cuando autoSize está desactivado
  mayusculas: true,
  colorTexto: '#ffffff',
  colorSombra: '#000000',
  paddingSuperior: 6,
  paddingLateral: 6,

  // Contorno de texto (stroke) y alineación vertical del proyector
  strokeWidth: 0,
  strokeColor: '#000000',
  alineacionVertical: 'center',

  setEstado: (nuevoEstado) => {
    set((state) => {
      const actualizacion = typeof nuevoEstado === 'function' ? nuevoEstado(state) : nuevoEstado;
      return { ...state, ...actualizacion };
    });
  },

  enviarTexto: (texto, nuevoTitulo = '') => {
    set({ texto, titulo: nuevoTitulo, showText: true, isBlackout: false });
  },

  setFondo: (fondo) => {
    set({ fondo, isBlackout: false });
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
  iluminacion: 100,
  modoImagen: 'cover',   // 'cover' | 'contain' | 'fill'
  mostrarPieFoto: false,
  pieFoto: '',
  velocidadCintillo: 25,
}));
