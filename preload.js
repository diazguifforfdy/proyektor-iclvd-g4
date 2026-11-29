// Puente seguro entre el renderer (React) y el proceso principal (Node/Electron).
// Expone únicamente una API blanca y acotada a través de contextBridge,
// sin exponer Node.js ni ipcRenderer directamente al renderer.

const { contextBridge, ipcRenderer } = require('electron');

// Helper para suscribirse a un canal del updater (retorna función de limpieza)
function onUpdater(channel, callback) {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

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

  // ---------- Abrir / reubicar la ventana del proyector (hot-plug HDMI y multipantalla) ----------
  listDisplays: () => ipcRenderer.invoke('displays:list'),
  openProjector: (opts) => ipcRenderer.invoke('projector-open', opts),
  closeProjector: () => ipcRenderer.invoke('projector:close'),
  getProjectorStatus: () => ipcRenderer.invoke('projector:status'),
  toggleProjectorFullscreen: () => ipcRenderer.invoke('projector:toggle-fullscreen'),
  onProjectorState: (callback) => onUpdater('projector:state', callback),

  // ---------- Biblia bilingüe (inglés offline) ----------
  loadEnglishBible: () => ipcRenderer.invoke('bible/load-english'),
  importEnglishBible: () => ipcRenderer.invoke('bible/import-english'),

  // ---------- Asistente de audio (transcripción Whisper local/nube sin CORS) ----------
  transcribeAudio: (payload) => ipcRenderer.invoke('audio/transcribe', payload),

  // ---------- Portabilidad: exportar/importar Lista de Culto y abrir carpeta de datos ----------
  saveSetlist: (data) => ipcRenderer.invoke('setlist/save', data),
  loadSetlist: () => ipcRenderer.invoke('setlist/load'),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),
  exportBackup: () => ipcRenderer.invoke('backup/export'),
  importBackup: () => ipcRenderer.invoke('backup/import'),
  listFolders: () => ipcRenderer.invoke('folders/list'),
  saveFolders: (folders) => ipcRenderer.invoke('folders/save', folders),

  // ---------- Actualizaciones automáticas (electron-updater, 1 clic) ----------
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  getVersion: () => ipcRenderer.invoke('app:version'),
  onUpdaterAvailable: (callback) => onUpdater('updater:available', callback),
  onUpdaterProgress: (callback) => onUpdater('updater:progress', callback),
  onUpdaterDownloaded: (callback) => onUpdater('updater:downloaded', callback),
  onUpdaterNotAvailable: (callback) => onUpdater('updater:not-available', callback),
  onUpdaterError: (callback) => onUpdater('updater:error', callback),

  // ---------- Mensajes (base de datos SQLite + FTS5) ----------
  mensajes: {
    buscar: (termino) => ipcRenderer.invoke('mensajes:buscar', termino),
    contenido: (mensajeId) => ipcRenderer.invoke('mensajes:contenido', mensajeId),
    lista: (anio) => ipcRenderer.invoke('mensajes:lista', anio),
  },
});
