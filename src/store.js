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

  setlist: [],
  addToSetlist: (item) => set((state) => ({ setlist: [...state.setlist, item] })),
  removeFromSetlist: (index) => set((state) => ({ setlist: state.setlist.filter((_, i) => i !== index) })),
}));
