import { create } from 'zustand';

export const useStore = create((set) => ({
  texto: 'Bienvenidos',
  titulo: '',
  fondo: 'linear-gradient(to bottom right, #000000, #1e293b)',
  isBlackout: false,
  showText: true,

  // Opciones de estilo de proyección (panel ⚙️)
  fuente: 'Montserrat, sans-serif',
  negrita: false,
  autoSize: true,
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

  // Lista de Culto dinámica (setlist)
  listaCulto: [],
  agregarAListaCulto: (item) => set((state) => ({
    listaCulto: [...state.listaCulto, { ...item, id: item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }],
  })),
  quitarDeListaCulto: (id) => set((state) => ({ listaCulto: state.listaCulto.filter((it) => it.id !== id) })),
  moverItemListaCulto: (id, direccion) => set((state) => {
    const idx = state.listaCulto.findIndex((it) => it.id === id);
    if (idx === -1) return {};
    const nuevoIdx = idx + direccion;
    if (nuevoIdx < 0 || nuevoIdx >= state.listaCulto.length) return {};
    const lista = [...state.listaCulto];
    const [item] = lista.splice(idx, 1);
    lista.splice(nuevoIdx, 0, item);
    return { listaCulto: lista };
  }),
  vaciarListaCulto: () => set({ listaCulto: [] }),

  // Alerta de emergencia (ticker en vivo sobre el proyector)
  alertaEmergencia: { visible: false, texto: '' },
  setAlertaEmergencia: (alerta) => set((state) => ({
    alertaEmergencia: typeof alerta === 'function'
      ? { ...state.alertaEmergencia, ...alerta(state.alertaEmergencia) }
      : { ...state.alertaEmergencia, ...alerta },
  })),
}));
