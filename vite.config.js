import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  resolve: {
    extensions: ['.js', '.jsx', '.json']
  },
  build: {
    // La Biblia (~5 MB de texto) se empaqueta en un chunk 'biblia' de ~4.2 MB;
    // el límite se sube para no mostrar el aviso en cada compilación.
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('lucide-react')) return 'icons';
            return 'vendor';
          }
          // Separa la Biblia (JSON estático de ~5 MB, en src/data/biblia) para reducir el chunk principal
          if (id.includes('data/biblia') || id.includes('RVR1960') || id.includes('Spanish.json')) return 'biblia';
        },
      },
    },
  },
})