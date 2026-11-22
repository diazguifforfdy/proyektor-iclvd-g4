// Puente seguro entre el renderer (React) y el proceso principal (Node/Electron).
// Expone únicamente una API blanca y acotada a través de contextBridge,
// sin exponer Node.js ni ipcRenderer directamente al renderer.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // ---------- Proyector: sincronización en tiempo real ----------
  // El operador envía el estado del proyector al proceso principal.
  sendToProjector: (data) => ipcRenderer.send('update-projector', data),

  // El proyector se suscribe a las actualizaciones que reenvía el proceso principal.
  onProjectorUpdate: (callback) => {
    // Evita acumular listeners duplicados (útil con hot-reload / StrictMode).
    ipcRenderer.removeAllListeners('sync-projector');
    ipcRenderer.on('sync-projector', (_event, data) => callback(data));
    return () => ipcRenderer.removeAllListeners('sync-projector');
  },

  // ---------- Canciones (persistencia real en disco) ----------
  listSongs: () => ipcRenderer.invoke('songs/list'),
  saveSongs: (payload) => ipcRenderer.invoke('songs/save', payload),

  // ---------- Imágenes (persistencia real en disco) ----------
  openImageDialog: () => ipcRenderer.invoke('images/open-dialog'),
  listImages: () => ipcRenderer.invoke('images/list'),
  updateImageMetadata: (metadata) => ipcRenderer.invoke('images/update-metadata', metadata),
  deleteImage: (filename) => ipcRenderer.invoke('images/delete', filename),
  generateImage: (payload) => ipcRenderer.invoke('images/generate', payload),

  // ---------- Abrir enlaces externos en el navegador (sin bloquear la app) ----------
  openExternal: (url) => ipcRenderer.invoke('open-external', url),

  // ---------- Abrir / reubicar la ventana del proyector (hot-plug HDMI) ----------
  openProjector: () => ipcRenderer.invoke('projector-open'),

  // ---------- Portabilidad: exportar/importar Lista de Culto y abrir carpeta de datos ----------
  saveSetlist: (data) => ipcRenderer.invoke('setlist/save', data),
  loadSetlist: () => ipcRenderer.invoke('setlist/load'),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),

  // ---------- Auto-updater (electron-updater) ----------
  onUpdateAvailable: (callback) => {
    const listener = (_event, info) => callback(info);
    ipcRenderer.on('update-available', listener);
    return () => ipcRenderer.removeListener('update-available', listener);
  },
  onUpdateDownloaded: (callback) => {
    const listener = (_event, info) => callback(info);
    ipcRenderer.on('update-downloaded', listener);
    return () => ipcRenderer.removeListener('update-downloaded', listener);
  },
  installUpdateNow: () => ipcRenderer.invoke('update-install'),

  // ---------- Mensajes (base de datos SQLite + FTS5) ----------
  mensajes: {
    buscar: (termino) => ipcRenderer.invoke('mensajes:buscar', termino),
    contenido: (mensajeId) => ipcRenderer.invoke('mensajes:contenido', mensajeId),
    lista: (anio) => ipcRenderer.invoke('mensajes:lista', anio),
  },
});
