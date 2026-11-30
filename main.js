const { app, BrowserWindow, screen, ipcMain, dialog, protocol, utilityProcess, shell, session, desktopCapturer, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');
const AdmZip = require('adm-zip');
const { RemoteServer } = require('./remote-server');

// Extensiones de imagen permitidas (validación de seguridad en respaldos y cargas)
const ALLOWED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp']);

// Escritura atómica asíncrona: escribe en archivo temporal y renombra,
// evitando corrupción de JSON ante apagones y sin bloquear el event loop en vivo.
async function writeFileAtomic(filePath, content) {
  const dir = path.dirname(filePath);
  await fs.promises.mkdir(dir, { recursive: true });
  const tmpPath = `${filePath}.${Date.now()}-${Math.random().toString(36).slice(2, 7)}.tmp`;
  await fs.promises.writeFile(tmpPath, content, 'utf8');
  try {
    await fs.promises.rename(tmpPath, filePath);
  } catch (err) {
    // Fallback en Windows si el destino está momentáneamente bloqueado
    await fs.promises.copyFile(tmpPath, filePath);
    await fs.promises.unlink(tmpPath).catch(() => {});
  }
}

// Conserva la carpeta de datos del usuario (canciones, imágenes, configuración)
// aunque la app se renombró de "Proyektor ICLVD" a "Vision ICLVD".
// Se fuerza la ruta original para no perder los datos ya guardados.
app.setPath('userData', path.join(app.getPath('appData'), 'proyector-web-iclvd'));

// Manejo global de errores no capturados en el proceso principal:
// se registran en consola para evitar cierres silenciosos.
process.on('uncaughtException', (err) => {
  console.error('[main] uncaughtException:', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[main] unhandledRejection:', reason);
});

let mainWindow;
let projectorWindow;
let lastProjectorState = null;

// Registra un esquema seguro para servir las imágenes locales al renderer.
// Debe ejecutarse antes de app.whenReady().
protocol.registerSchemesAsPrivileged([
  { scheme: 'iclvd-img', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

// Sirve archivos de assets/images/ vía iclvd-img://local/<archivo>
function registerImageProtocol() {
  protocol.handle('iclvd-img', async (request) => {
    try {
      const url = new URL(request.url);
      const filename = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      // Evita path traversal (../)
      const safe = path.basename(filename);
      const full = path.join(imagesDir, safe);
      if (!full.startsWith(imagesDir)) {
        return new Response('Forbidden', { status: 403 });
      }
      const data = await fs.promises.readFile(full);
      const ext = path.extname(full).toLowerCase();
      const mime = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.webp': 'image/webp',
        '.svg': 'image/svg+xml',
        '.bmp': 'image/bmp',
      }[ext] || 'application/octet-stream';
      return new Response(data, { headers: { 'Content-Type': mime } });
    } catch (err) {
      return new Response('Not found', { status: 404 });
    }
  });
}

function createWindows() {
  // 1. VENTANA DEL OPERADOR (La que tú controlas)
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: "Vision ICLVD - Panel del Operador",
    show: false,
    backgroundColor: "#0f172a",
    autoHideMenuBar: true, // oculta la barra de menú nativa (File/Edit/View) en producción
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Carga del build empaquetado (dist/index.html)
  const distIndex = path.join(__dirname, 'dist', 'index.html');

  // Try to load dev server, retry a few times, then fallback to built dist
  async function tryLoadURL(win, url, attempts = 5, delayMs = 800) {
    for (let i = 0; i < attempts; i++) {
      try {
        await win.loadURL(url);
        return true;
      } catch (err) {
        console.warn(`Load attempt ${i + 1} failed:`, err?.message || err);
        // small delay before retry
        await new Promise(res => setTimeout(res, delayMs));
      }
    }
    return false;
  }

  // Try dev server across a range of ports (useful if dev script picks next free port)
  async function tryLoadDevRange(win, startPort = 5173, endPort = 5199, attemptsPerPort = 3, delayMs = 600) {
    for (let p = startPort; p <= endPort; p++) {
      const url = `http://127.0.0.1:${p}`;
      try {
        const ok = await tryLoadURL(win, url, attemptsPerPort, delayMs);
        if (ok) return true;
      } catch (e) {
        // continue to next port
      }
    }
    return false;
  }

  // En producción carga directamente dist/index.html: sin probar el dev server,
  // lo que evitaba arranques lentos y la ventana en about:blank (Quirks Mode).
  if (app.isPackaged) {
    if (fs.existsSync(distIndex)) {
      mainWindow.loadFile(distIndex);
    } else {
      mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<h2>No se encontró dist/index.html.</h2><p>Reinstala la aplicación.</p>'));
    }
  } else {
    (async () => {
      // Prefer explicit port written by start-dev.js (if present)
      const devPortFile = path.join(__dirname, '.dev_port');
      let ok = false;
      if (fs.existsSync(devPortFile)) {
        try {
          const content = fs.readFileSync(devPortFile, 'utf8').trim();
          const p = Number(content);
          if (!Number.isNaN(p)) {
            ok = await tryLoadURL(mainWindow, `http://127.0.0.1:${p}`, 5, 700);
          }
        } catch (e) {
          // ignore and fall back to range probe
        }
      }
      if (!ok) {
        ok = await tryLoadDevRange(mainWindow, 5173, 5199, 4, 700);
      }
      if (!ok) {
        if (fs.existsSync(distIndex)) {
          mainWindow.loadFile(distIndex);
        } else {
          // If no dist, show a friendly error page
          mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<h2>Dev server no disponible y no se encontró build.</h2><p>Ejecuta <code>npm run dev</code> o construye la app.</p>'));
        }
      }
    })();
  }
  mainWindow.webContents?.on('dom-ready', async () => {
    if (app.isPackaged) return;
    try {
      const bodyText = await mainWindow.webContents.executeJavaScript('document.body.innerText.slice(0,400)');
      const childCount = await mainWindow.webContents.executeJavaScript('document.body.children.length');
      console.log('[renderer dom-ready] body length', (bodyText || '').length, 'children', childCount);
      console.log('[renderer dom-ready] body preview:', bodyText);

      // Additional DOM layout check: compute bounding rects for left aside and middle section and detect overlap
      try {
        const layoutInfo = await mainWindow.webContents.executeJavaScript(`(() => {
          const left = document.querySelector('aside');
          const middle = document.querySelector('section');
          function rect(el){ if(!el) return null; const r = el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,left:r.left,top:r.top,right:r.right,bottom:r.bottom}; }
          const lr = rect(left);
          const mr = rect(middle);
          const overlaps = lr && mr ? !(lr.right <= mr.left || lr.left >= mr.right || lr.bottom <= mr.top || lr.top >= mr.bottom) : false;
          return { left: lr, middle: mr, overlaps };
        })()`);
        console.log('[renderer layout] overlap check:', layoutInfo && layoutInfo.overlaps ? 'OVERLAP_DETECTED' : 'no-overlap', layoutInfo);
      } catch (e) {
        console.error('Error computing layout info:', e);
      }
    } catch (e) {
      console.error('Error reading renderer DOM:', e);
    }
  });
  // Forward renderer console logs to main process for easier debugging
  mainWindow.webContents?.on('console-message', (event, level, message, line, sourceId) => {
    if (app.isPackaged) return;
    console.log(`[renderer console] [level ${level}] ${message} (${sourceId}:${line})`);
  });
  mainWindow.webContents?.on('did-fail-load', (e, errorCode, errorDescription, validatedURL) => {
    console.error('[renderer] did-fail-load', errorCode, errorDescription, validatedURL);
  });
  mainWindow.webContents?.on('crashed', () => {
    console.error('[renderer] crashed');
  });
  
  // La ventana del proyector ya NO se abre automáticamente al iniciar.
  // Se abre/cierra con el botón "Proyector" (projector-open / projector:close).

  // Si cierras la ventana del operador, se cierra toda la aplicación
  mainWindow.on('closed', () => {
    if (projectorWindow && !projectorWindow.isDestroyed()) {
      projectorWindow.close();
    }
    app.quit();
  });

  // Muestra la ventana solo cuando el contenido está listo (evita about:blank / destello blanco)
  mainWindow.once('ready-to-show', () => {
    try { mainWindow.show(); mainWindow.focus(); } catch (e) {}
  });
}

// --- Imagenes: carpeta y handlers IPC ---
// En producción (app empaquetada) los datos modificables se guardan en userData;
// resources/app.asar es de solo lectura en Windows tras instalar.
const userDataRoot = app.getPath('userData');
const assetsRoot = app.isPackaged ? path.join(userDataRoot, 'assets') : path.join(__dirname, 'assets');
const imagesDir = path.join(assetsRoot, 'images');
const metadataFile = path.join(imagesDir, 'images.json');
const songsDir = path.join(assetsRoot, 'songs');
const songsFile = path.join(songsDir, 'songs.json');
const foldersFile = path.join(assetsRoot, 'folders.json');
const bibleDir = path.join(assetsRoot, 'bible');
const englishBibleFile = path.join(bibleDir, 'english-bible.json');
const userMensajesDbPath = path.join(userDataRoot, 'data', 'mensajes.db');

// Resuelve la ubicación de mensajes.db en orden de prioridad:
//   1) Copia válida en userData/data/mensajes.db (importada por el usuario)
//   2) Copia empaquetada en resources/data/mensajes.db (instalador Windows)
//   3) Copia local de desarrollo ./data/mensajes.db
function resolveMensajesDbPath() {
  const candidates = app.isPackaged
    ? [
        userMensajesDbPath,
        path.join(process.resourcesPath, 'data', 'mensajes.db'),
        path.join(__dirname, 'data', 'mensajes.db'),
      ]
    : [
        path.join(__dirname, 'data', 'mensajes.db'),
        userMensajesDbPath,
      ];

  for (const p of candidates) {
    try {
      if (fs.existsSync(p) && fs.statSync(p).size > 100 * 1024) {
        return p;
      }
    } catch { /* probar siguiente */ }
  }
  return candidates[app.isPackaged ? 1 : 0];
}

function ensureAppDirs() {
  try {
    fs.mkdirSync(imagesDir, { recursive: true });
    fs.mkdirSync(songsDir, { recursive: true });

    // Seed: en empaquetado, copiar assets empaquetados (app.asar) a userData la primera vez
    if (app.isPackaged) {
      const bundledImages = path.join(__dirname, 'assets', 'images');
      const bundledMeta = path.join(bundledImages, 'images.json');
      if (!fs.existsSync(metadataFile) && fs.existsSync(bundledMeta)) {
        try {
          const meta = JSON.parse(fs.readFileSync(bundledMeta, 'utf8')) || [];
          fs.writeFileSync(metadataFile, JSON.stringify(meta, null, 2));
          for (const entry of (Array.isArray(meta) ? meta : [])) {
            const src = path.join(bundledImages, entry.filename);
            const dst = path.join(imagesDir, entry.filename);
            if (fs.existsSync(src) && !fs.existsSync(dst)) {
              fs.copyFileSync(src, dst);
            }
          }
        } catch (e) {
          console.warn('No se pudo sembrar imágenes empaquetadas:', e);
        }
      }
      const bundledSongs = path.join(__dirname, 'assets', 'songs', 'songs.json');
      if (!fs.existsSync(songsFile) && fs.existsSync(bundledSongs)) {
        try { fs.copyFileSync(bundledSongs, songsFile); } catch (e) {
          console.warn('No se pudo sembrar canciones empaquetadas:', e);
        }
      }

      // Solo limpia copias corruptas/vacías (< 100 KB) en userData; conserva bases válidas importadas.
      if (fs.existsSync(userMensajesDbPath)) {
        try {
          const sz = fs.statSync(userMensajesDbPath).size;
          if (sz < 100 * 1024) {
            fs.rmSync(userMensajesDbPath, { force: true });
            console.log('[limpieza] copia parcial/corrupta de mensajes.db eliminada:', userMensajesDbPath);
          }
        } catch (e) {
          console.warn('No se pudo verificar mensajes.db en userData:', e);
        }
      }
    }

    if (!fs.existsSync(metadataFile)) {
      fs.writeFileSync(metadataFile, JSON.stringify([]));
    }
    if (!fs.existsSync(songsFile)) {
      fs.writeFileSync(songsFile, JSON.stringify([]));
    }
  } catch (err) {
    console.error('Error creando carpeta de datos:', err);
  }
}

ensureAppDirs();

// --- Proyector: retransmite el estado del operador a la ventana del proyector ---
ipcMain.on('update-projector', (_event, data) => {
  lastProjectorState = data;
  if (projectorWindow && !projectorWindow.isDestroyed()) {
    projectorWindow.webContents.send('sync-projector', data);
  }
});

ipcMain.handle('images/open-dialog', async () => {
  const res = await dialog.showOpenDialog({
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }
    ]
  });

  if (res.canceled || !res.filePaths.length) return [];

  const added = [];
  const metadata = JSON.parse(fs.readFileSync(metadataFile, 'utf8')) || [];

  for (const fp of res.filePaths) {
    try {
      const base = path.basename(fp);
      const unique = `${Date.now()}-${base}`;
      const dest = path.join(imagesDir, unique);
      fs.copyFileSync(fp, dest);
      const entry = { filename: unique, path: dest, category: 'Papelería', tags: [] };
      metadata.unshift(entry);
      added.push(entry);
    } catch (err) {
      console.error('Error copiando archivo', fp, err);
    }
  }

  await writeFileAtomic(metadataFile, JSON.stringify(metadata, null, 2));
  return metadata;
});

ipcMain.handle('images/list', async () => {
  try {
    const raw = await fs.promises.readFile(metadataFile, 'utf8');
    const metadata = JSON.parse(raw) || [];
    return metadata;
  } catch (err) {
    return [];
  }
});

ipcMain.handle('images/update-metadata', async (event, metadata) => {
  try {
    await writeFileAtomic(metadataFile, JSON.stringify(metadata, null, 2));
    return { ok: true };
  } catch (err) {
    console.error('Error guardando metadata', err);
    return { ok: false, error: String(err) };
  }
});

ipcMain.handle('images/delete', async (event, filename) => {
  try {
    // Sanitiza el nombre: solo el base (bloquea path traversal)
    const safe = path.basename(String(filename || ''));
    if (safe) {
      const full = path.join(imagesDir, safe);
      if (full.startsWith(imagesDir) && fs.existsSync(full)) {
        try { await fs.promises.unlink(full); } catch (err) {
          console.warn('No se pudo borrar el archivo del disco', full, err);
        }
      }
    }
    const raw = await fs.promises.readFile(metadataFile, 'utf8');
    const metadata = JSON.parse(raw) || [];
    const next = metadata.filter((m) => m.filename !== filename);
    await writeFileAtomic(metadataFile, JSON.stringify(next, null, 2));
    return next;
  } catch (err) {
    console.error('Error eliminando imagen', err);
    return null;
  }
});

// Simple stub to support external AI image generation endpoints.
// Configure IMAGE_API_URL and IMAGE_API_KEY in environment or modify to your provider.
ipcMain.handle('images/generate', async (event, { prompt, category }) => {
  const apiUrl = process.env.IMAGE_API_URL || null;
  const apiKey = process.env.IMAGE_API_KEY || null;
  if (!apiUrl) return { error: 'no_api_configured' };

  try {
    // Use global fetch (Node 18+) to call the endpoint
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
      },
      body: JSON.stringify({ prompt })
    });

    if (!resp.ok) {
      const text = await resp.text();
      return { error: 'api_error', detail: text };
    }

    const result = await resp.json();
    // Expect result.image as data URL or base64
    let imageData = result.image || result.data || null;
    if (!imageData) return { error: 'no_image_returned' };

    // If data URL, strip prefix
    let base64;
    if (imageData.startsWith('data:')) {
      base64 = imageData.split(',')[1];
    } else {
      base64 = imageData; // assume pure base64
    }

    const buffer = Buffer.from(base64, 'base64');
    const filename = `${Date.now()}-ai.png`;
    const dest = path.join(imagesDir, filename);
    fs.writeFileSync(dest, buffer);

    const metadata = JSON.parse(fs.readFileSync(metadataFile, 'utf8')) || [];
    const entry = { filename, path: dest, category: category || 'AI', tags: [prompt] };
    metadata.unshift(entry);
    fs.writeFileSync(metadataFile, JSON.stringify(metadata, null, 2));
    return { ok: true, entry };
  } catch (err) {
    console.error('Error generando imagen', err);
    return { error: String(err) };
  }
});

// --- Canciones: handlers IPC ---
ipcMain.handle('songs/list', async () => {
  try {
    const data = fs.readFileSync(songsFile, 'utf8');
    const parsed = JSON.parse(data);

    if (Array.isArray(parsed)) {
      return { songs: parsed, songbooks: [], deleted: [], hidden: [] };
    }

    if (parsed && typeof parsed === 'object') {
      return {
        songs: Array.isArray(parsed.songs) ? parsed.songs : [],
        songbooks: Array.isArray(parsed.songbooks) ? parsed.songbooks : [],
        deleted: Array.isArray(parsed.deleted) ? parsed.deleted : [],
        hidden: Array.isArray(parsed.hidden) ? parsed.hidden : []
      };
    }

    return { songs: [], songbooks: [], deleted: [], hidden: [] };
  } catch (err) {
    return { songs: [], songbooks: [], deleted: [], hidden: [] };
  }
});

ipcMain.handle('songs/save', async (event, payload) => {
  try {
    const normalized = { songs: [], songbooks: [], deleted: [], hidden: [] };
    if (Array.isArray(payload)) {
      normalized.songs = payload;
    } else if (payload && typeof payload === 'object') {
      normalized.songs = Array.isArray(payload.songs) ? payload.songs : [];
      normalized.songbooks = Array.isArray(payload.songbooks) ? payload.songbooks : [];
      normalized.deleted = Array.isArray(payload.deleted) ? payload.deleted : [];
      normalized.hidden = Array.isArray(payload.hidden) ? payload.hidden : [];
    }

    await writeFileAtomic(songsFile, JSON.stringify(normalized, null, 2));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

// --- Mensajes: consultas SQLite en un proceso worker aislado (utilityProcess) ---
// Si SQLite/WASM falla, el worker muere de forma aislada pero la ventana principal sigue viva.
let mensajesWorker = null;
let mensajesWorkerReady = false;
let mensajesWorkerStartPromise = null;
let mensajesRequestId = 0;
const mensajesPending = new Map();

function unwrapMessage(m) {
  if (m && typeof m === 'object' && 'data' in m && !('type' in m)) return m.data;
  return m;
}

function stopMensajesWorker() {
  mensajesWorkerReady = false;
  mensajesWorkerStartPromise = null;
  if (mensajesWorker) {
    try { mensajesWorker.kill(); } catch {}
    mensajesWorker = null;
  }
}

function startMensajesWorker() {
  if (mensajesWorker && mensajesWorkerReady) return Promise.resolve();
  if (mensajesWorkerStartPromise) return mensajesWorkerStartPromise;

  const activeDbPath = resolveMensajesDbPath();
  if (!fs.existsSync(activeDbPath)) {
    return Promise.reject(new Error('No se encontró la base de datos de mensajes (mensajes.db). Puedes importarla desde el botón en pantalla.'));
  }

  mensajesWorkerStartPromise = new Promise((resolve, reject) => {
    let settled = false;
    const finishResolve = () => {
      if (settled) return;
      settled = true;
      mensajesWorkerReady = true;
      resolve();
    };
    const finishReject = (err) => {
      if (settled) return;
      settled = true;
      mensajesWorkerReady = false;
      mensajesWorkerStartPromise = null;
      reject(err);
    };

    let worker;
    try {
      worker = utilityProcess.fork(path.join(__dirname, 'mensajes-worker.js'), [], {
        serviceName: 'mensajes-worker',
        stdio: 'inherit',
        env: { ...process.env, ICLVD_DB_PATH: activeDbPath }
      });
    } catch (err) {
      return finishReject(err);
    }
    mensajesWorker = worker;

    const rejectAll = (err) => {
      mensajesWorkerReady = false;
      mensajesWorkerStartPromise = null;
      mensajesPending.forEach((p) => p.reject(err));
      mensajesPending.clear();
    };

    worker.on('exit', (code) => {
      console.error('[mensajes-worker] terminó con código', code);
      if (mensajesWorker === worker) mensajesWorker = null;
      const err = new Error('El proceso de mensajes terminó inesperadamente (código ' + code + '). Reintenta.');
      rejectAll(err);
      finishReject(err);
    });

    worker.on('message', (raw) => {
      const msg = unwrapMessage(raw);
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'ready') {
        if (msg.error) {
          finishReject(new Error(msg.error));
        } else {
          finishResolve();
        }
      } else if (msg.type === 'result') {
        const pending = mensajesPending.get(msg.id);
        if (pending) {
          mensajesPending.delete(msg.id);
          if (msg.ok) pending.resolve(msg.data);
          else pending.reject(new Error(msg.error || 'Error en la consulta de mensajes.'));
        }
      }
    });

    // Timeout amplio (25s) porque cargar ~216 MB en SQLite WASM puede tomar varios segundos en equipos de cabina
    setTimeout(() => {
      if (!mensajesWorkerReady && !settled) {
        if (mensajesWorker === worker) {
          try { worker.kill(); } catch {}
          mensajesWorker = null;
        }
        const err = new Error('El proceso de mensajes tardó demasiado en iniciar. Haz clic en Reintentar.');
        rejectAll(err);
        finishReject(err);
      }
    }, 25000);
  });

  return mensajesWorkerStartPromise;
}

async function consultarMensajes(op, payload) {
  await startMensajesWorker();
  if (!mensajesWorker || !mensajesWorkerReady) {
    throw new Error('El proceso de mensajes no está disponible.');
  }
  const id = ++mensajesRequestId;
  return new Promise((resolve, reject) => {
    mensajesPending.set(id, { resolve, reject });
    mensajesWorker.postMessage({ type: 'request', id, op, payload });
    setTimeout(() => {
      if (mensajesPending.has(id)) {
        mensajesPending.delete(id);
        reject(new Error('Tiempo de espera agotado en la consulta de mensajes.'));
      }
    }, 20000);
  });
}

ipcMain.handle('mensajes:status', async () => {
  const p = resolveMensajesDbPath();
  let exists = false;
  let sizeMB = 0;
  try {
    if (fs.existsSync(p)) {
      const sz = fs.statSync(p).size;
      exists = sz > 100 * 1024;
      sizeMB = Number((sz / (1024 * 1024)).toFixed(1));
    }
  } catch {}
  return { exists, ready: mensajesWorkerReady, path: p, sizeMB };
});

ipcMain.handle('mensajes:reload', async () => {
  try {
    stopMensajesWorker();
    await startMensajesWorker();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('mensajes:import-db', async () => {
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Seleccionar base de datos de mensajes (mensajes.db)',
      properties: ['openFile'],
      filters: [{ name: 'Base SQLite de Mensajes (*.db)', extensions: ['db', 'sqlite', 'sqlite3'] }],
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };

    const src = res.filePaths[0];
    // Valida cabecera SQLite3 antes de copiar
    const fd = await fs.promises.open(src, 'r');
    const header = Buffer.alloc(16);
    try {
      await fd.read(header, 0, 16, 0);
    } finally {
      await fd.close();
    }
    if (!header.toString('utf8').startsWith('SQLite format 3')) {
      return { error: 'El archivo seleccionado no es una base de datos SQLite válida.' };
    }

    stopMensajesWorker();
    await fs.promises.mkdir(path.dirname(userMensajesDbPath), { recursive: true });
    await fs.promises.copyFile(src, userMensajesDbPath);
    await startMensajesWorker();
    return { ok: true, path: userMensajesDbPath };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('mensajes:buscar', async (event, termino) => {
  try {
    const t = String(termino || '').trim();
    if (!t) return [];
    return await consultarMensajes('buscar', t);
  } catch (err) {
    console.error('mensajes:buscar error:', err);
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('mensajes:contenido', async (event, mensajeId) => {
  try {
    return await consultarMensajes('contenido', mensajeId);
  } catch (err) {
    console.error('mensajes:contenido error:', err);
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('mensajes:lista', async (event, anio) => {
  try {
    return await consultarMensajes('lista', anio);
  } catch (err) {
    console.error('mensajes:lista error:', err);
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('open-external', async (event, url) => {
  try {
    const target = String(url || '');
    if (!/^https?:\/\//i.test(target)) return { error: 'URL no permitida' };
    await shell.openExternal(target);
    return { ok: true };
  } catch (err) {
    console.error('open-external error:', err);
    return { error: err.message || String(err) };
  }
});

// --- Servidor WiFi Local (Control Remoto Móvil/Tablet + Stage Display con Acordes) ---
const remoteServer = new RemoteServer({
  onCommand: (cmd) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('remote:command', cmd);
    }
  },
  onClientsChange: (clients) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('remote:clients', clients);
    }
  },
});

ipcMain.handle('remote:start', async (_event, opts) => {
  try {
    return await remoteServer.start(opts || {});
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('remote:stop', async () => {
  try {
    return await remoteServer.stop();
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('remote:status', async () => {
  try {
    return await remoteServer.getStatus();
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('remote:set-pin', async (_event, pin) => {
  try {
    remoteServer.setPin(pin);
    return await remoteServer.getStatus();
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.on('remote:sync-state', (_event, payload) => {
  if (remoteServer.running && payload && typeof payload === 'object') {
    remoteServer.updateState(payload);
  }
});

// Notifica al renderer el estado real (abierta/cerrada) de la ventana del proyector.
function sendProjectorState() {
  const open = !!(projectorWindow && !projectorWindow.isDestroyed());
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('projector:state', { open });
  }
}

// Lista los monitores conectados para selector multipantalla
ipcMain.handle('displays:list', async () => {
  const primary = screen.getPrimaryDisplay();
  return screen.getAllDisplays().map((d, idx) => ({
    id: d.id,
    label: d.label || (d.id === primary.id ? 'Pantalla Principal' : `Monitor Externo ${idx}`),
    isPrimary: d.id === primary.id,
    width: d.bounds.width,
    height: d.bounds.height,
    x: d.bounds.x,
    y: d.bounds.y,
  }));
});

// Abre o reubica la ventana del proyector en el monitor elegido (o externo HDMI, con modo PiP compacto en 1 pantalla)
async function abrirProyector(displayId = null, allowWindowed = false, windowMode = 'pip') {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  let target = null;
  if (displayId != null) {
    target = displays.find((d) => String(d.id) === String(displayId)) || null;
  }
  if (!target) {
    target = displays.find((d) => d.id !== primary.id) || displays.find((d) => d.bounds.x !== 0 || d.bounds.y !== 0) || null;
  }

  let windowedMode = false;
  if (!target) {
    if (!allowWindowed) {
      return { error: 'No se detectó un monitor externo (HDMI). Conéctalo o activa la vista en ventana.', noExternal: true };
    }
    target = primary;
    windowedMode = true;
  }

  const isTargetPrimary = target.id === primary.id;
  if (isTargetPrimary && !windowedMode && displays.length === 1) {
    windowedMode = true;
  }

  const usePip = windowedMode && windowMode === 'pip';
  const work = target.workArea || target.bounds;
  const winW = usePip ? Math.min(560, Math.round(work.width * 0.36)) : (windowedMode ? Math.min(1120, Math.round(work.width * 0.68)) : target.bounds.width);
  const winH = usePip ? Math.round((winW * 9) / 16) : (windowedMode ? Math.round((winW * 9) / 16) : target.bounds.height);

  if (!projectorWindow || projectorWindow.isDestroyed()) {
    projectorWindow = new BrowserWindow({
      width: winW,
      height: winH,
      title: 'Vision ICLVD - Proyector',
      autoHideMenuBar: true,
      backgroundColor: '#000000',
      alwaysOnTop: usePip,
      icon: path.join(__dirname, "build", "icon.png"),
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') },
    });

    // Sincroniza el estado cuando la ventana del proyector se cierre (por cualquier vía)
    projectorWindow.on('closed', () => {
      projectorWindow = null;
      sendProjectorState();
    });

    // Permite alternar pantalla completa con F11 o salir con Escape en modo ventana
    projectorWindow.webContents?.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'F11') {
        event.preventDefault();
        if (projectorWindow && !projectorWindow.isDestroyed()) {
          projectorWindow.setFullScreen(!projectorWindow.isFullScreen());
        }
      } else if (input.type === 'keyDown' && input.key === 'Escape') {
        if (projectorWindow && !projectorWindow.isDestroyed() && projectorWindow.isFullScreen()) {
          projectorWindow.setFullScreen(false);
        }
      }
    });

    // Reenvía el estado actual (EN VIVO) cuando el proyector termine de cargar
    projectorWindow.webContents?.on('did-finish-load', () => {
      if (lastProjectorState) {
        setTimeout(() => {
          if (projectorWindow && !projectorWindow.isDestroyed()) {
            projectorWindow.webContents.send('sync-projector', lastProjectorState);
          }
        }, 200);
      }
    });

    if (app.isPackaged) {
      const projDist = path.join(__dirname, 'dist', 'index.html');
      if (fs.existsSync(projDist)) projectorWindow.loadFile(projDist, { hash: '/projector' });
    } else {
      let ok = false;
      const devPortFile = path.join(__dirname, '.dev_port');
      if (fs.existsSync(devPortFile)) {
        try {
          const p = Number(fs.readFileSync(devPortFile, 'utf8').trim());
          if (!Number.isNaN(p)) {
            try { await projectorWindow.loadURL(`http://127.0.0.1:${p}/#/projector`); ok = true; } catch (e) {}
          }
        } catch (e) {}
      }
      for (let p = 5173; p <= 5199 && !ok; p++) {
        try { await projectorWindow.loadURL(`http://127.0.0.1:${p}/#/projector`); ok = true; } catch (e) {}
      }
      if (!ok) {
        const projDist = path.join(__dirname, 'dist', 'index.html');
        if (fs.existsSync(projDist)) projectorWindow.loadFile(projDist, { hash: '/projector' });
      }
    }
  }

  if (windowedMode) {
    projectorWindow.setFullScreen(false);
    projectorWindow.setAlwaysOnTop(usePip);
    if (usePip) {
      // Esquina inferior derecha para no tapar la consola del operador
      const x = Math.max(work.x, work.x + work.width - winW - 20);
      const y = Math.max(work.y, work.y + work.height - winH - 20);
      projectorWindow.setBounds({ x, y, width: winW, height: winH });
    } else {
      projectorWindow.setSize(winW, winH);
      projectorWindow.center();
    }
  } else {
    projectorWindow.setAlwaysOnTop(false);
    projectorWindow.setBounds({ x: target.bounds.x, y: target.bounds.y, width: target.bounds.width, height: target.bounds.height });
    projectorWindow.setFullScreen(true);
  }
  projectorWindow.focus();
  sendProjectorState();
  return { ok: true, windowed: windowedMode, pip: usePip, displayId: target.id };
}

ipcMain.handle('projector-open', async (_event, opts) => {
  try {
    const displayId = opts && typeof opts === 'object' ? opts.displayId : null;
    const allowWindowed = Boolean(opts && typeof opts === 'object' && opts.allowWindowed);
    const windowMode = (opts && typeof opts === 'object' && opts.windowMode) || 'pip';
    return await abrirProyector(displayId, allowWindowed, windowMode);
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('projector:close', async () => {
  try {
    if (projectorWindow && !projectorWindow.isDestroyed()) {
      projectorWindow.close(); // dispara 'closed' -> sendProjectorState()
    } else {
      sendProjectorState();
    }
    return { ok: true };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('projector:status', async () => {
  return { open: !!(projectorWindow && !projectorWindow.isDestroyed()) };
});

ipcMain.handle('projector:toggle-fullscreen', async () => {
  try {
    if (projectorWindow && !projectorWindow.isDestroyed()) {
      projectorWindow.setFullScreen(!projectorWindow.isFullScreen());
      return { fullscreen: projectorWindow.isFullScreen() };
    }
    return { error: 'El proyector no está abierto.' };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('projector:set-always-on-top', async (_event, flag) => {
  try {
    if (projectorWindow && !projectorWindow.isDestroyed()) {
      projectorWindow.setAlwaysOnTop(Boolean(flag));
      return { ok: true, alwaysOnTop: projectorWindow.isAlwaysOnTop() };
    }
    return { error: 'El proyector no está abierto.' };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

// --- Auto-updater (electron-updater) conectado a GitHub Releases ---
// Verifica automáticamente al iniciar, periódicamente cada 15 min y al reconectar WiFi.
// Descarga controlada por el operador (autoDownload=false) para no interrumpir el servicio en vivo.
const GITHUB_OWNER = 'diazguifforfdy';
const GITHUB_REPO = 'proyektor-iclvd-g4';
let updaterChecking = false;
let lastAvailableUpdate = null;
let lastDesktopNotifiedVersion = null;
let updaterPollTimer = null;

function sendUpdater(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function compareSemver(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

async function fetchGitHubReleaseNotes(version) {
  const tag = String(version || '').startsWith('v') ? version : `v${version}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tags/${encodeURIComponent(tag)}`,
      {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Vision-ICLVD-Updater' },
        signal: controller.signal,
      }
    );
    if (!resp.ok) return '';
    const json = await resp.json();
    return String(json.body || '').trim();
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

if (app.isPackaged) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
}

autoUpdater.on('update-available', async (info) => {
  const version = info?.version || '';
  let releaseNotesText = '';

  // Prioriza las notas en Markdown directo de GitHub para mostrarlas limpias y completas
  if (version) {
    releaseNotesText = await fetchGitHubReleaseNotes(version);
  }
  if (!releaseNotesText && info?.releaseNotes) {
    if (Array.isArray(info.releaseNotes)) {
      releaseNotesText = info.releaseNotes.map((r) => (typeof r === 'string' ? r : r?.note || '')).filter(Boolean).join('\n\n');
    } else {
      releaseNotesText = String(info.releaseNotes);
    }
  }

  const enriched = {
    version,
    currentVersion: app.getVersion(),
    releaseName: info?.releaseName || `Vision ICLVD v${version}`,
    releaseDate: info?.releaseDate || null,
    releaseNotes: info?.releaseNotes || '',
    releaseNotesText,
  };
  lastAvailableUpdate = enriched;
  sendUpdater('updater:available', enriched);

  // Notificación nativa de Windows (una sola vez por versión nueva detectada)
  if (version && lastDesktopNotifiedVersion !== version && Notification.isSupported()) {
    lastDesktopNotifiedVersion = version;
    try {
      const notif = new Notification({
        title: `Vision ICLVD v${version} disponible`,
        body: 'Hay nuevas mejoras listas para instalar. Haz clic para ver qué hay de nuevo y actualizar en 1 clic.',
        icon: path.join(__dirname, 'build', 'icon.png'),
      });
      notif.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
          sendUpdater('updater:available', enriched);
        }
      });
      notif.show();
    } catch (err) {
      console.warn('[updater] no se pudo mostrar notificación nativa:', err?.message || err);
    }
  }
});

autoUpdater.on('download-progress', (p) => sendUpdater('updater:progress', p));
autoUpdater.on('update-downloaded', (info) => {
  sendUpdater('updater:downloaded', {
    version: info?.version || lastAvailableUpdate?.version || '',
    releaseNotesText: lastAvailableUpdate?.releaseNotesText || '',
  });
});

// Los errores del updater (sin internet, 404 temporal) se registran en consola
// pero NUNCA interrumpen la cabina con banners de error crudo.
autoUpdater.on('error', (err) => {
  console.error('[updater]', err && err.message ? err.message : err);
});

async function checkUpdatesSilently() {
  if (!app.isPackaged || updaterChecking) return false;
  updaterChecking = true;
  try {
    await autoUpdater.checkForUpdates();
    return true;
  } catch {
    return false;
  } finally {
    updaterChecking = false;
  }
}

ipcMain.handle('updater:check', async () => {
  if (!app.isPackaged) {
    return { ok: true, available: false, upToDate: true, currentVersion: app.getVersion(), devMode: true };
  }
  try {
    const result = await autoUpdater.checkForUpdates();
    const remoteVer = result?.updateInfo?.version || null;
    const currentVer = app.getVersion();
    const available = Boolean(remoteVer && compareSemver(remoteVer, currentVer) > 0);
    return { ok: true, available, upToDate: !available, version: remoteVer, currentVersion: currentVer };
  } catch {
    return { error: 'No se pudo consultar actualizaciones (revisa tu conexión a Internet)' };
  }
});

ipcMain.handle('updater:check-silent', async () => {
  await checkUpdatesSilently();
  return { ok: true, update: lastAvailableUpdate };
});

ipcMain.handle('updater:download', async () => {
  try {
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('updater:install', () => {
  try {
    autoUpdater.quitAndInstall();
    return { ok: true };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('app:version', () => app.getVersion());

// --- Portabilidad: exportar/importar la Lista de Culto (setlist) y abrir carpeta de datos ---
ipcMain.handle('setlist/save', async (event, data) => {
  try {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Guardar Lista de Culto',
      defaultPath: 'lista-de-culto.iclvd',
      filters: [{ name: 'Lista de Culto Vision ICLVD (*.iclvd)', extensions: ['iclvd'] }]
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    await writeFileAtomic(res.filePath, JSON.stringify(Array.isArray(data) ? data : [], null, 2));
    return { canceled: false, filePath: res.filePath };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('setlist/load', async () => {
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Cargar Lista de Culto',
      properties: ['openFile'],
      filters: [{ name: 'Lista de Culto Vision ICLVD (*.iclvd, *.json)', extensions: ['iclvd', 'json'] }]
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    const parsed = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf8'));
    const items = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.listaCulto) ? parsed.listaCulto : []);
    return { canceled: false, data: items };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('open-data-folder', async () => {
  try {
    const result = await shell.openPath(userDataRoot);
    return { ok: !result, error: result || '' };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

// --- Carpetas de imágenes: persistencia en disco (folders.json) ---
ipcMain.handle('folders/list', async () => {
  try {
    if (fs.existsSync(foldersFile)) {
      const parsed = JSON.parse(fs.readFileSync(foldersFile, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    }
    return [];
  } catch (err) {
    return [];
  }
});

ipcMain.handle('folders/save', async (event, folders) => {
  try {
    await writeFileAtomic(foldersFile, JSON.stringify(Array.isArray(folders) ? folders : [], null, 2));
    return { ok: true };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

// --- Biblia en Inglés (offline en disco) ---
ipcMain.handle('bible/load-english', async () => {
  try {
    if (fs.existsSync(englishBibleFile)) {
      const raw = await fs.promises.readFile(englishBibleFile, 'utf8');
      return { ok: true, data: JSON.parse(raw) };
    }
    return { ok: false, notFound: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('bible/import-english', async () => {
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Importar Biblia en Inglés (JSON - KJV, NIV, ESV, etc.)',
      properties: ['openFile'],
      filters: [{ name: 'Archivo JSON de Biblia (*.json)', extensions: ['json'] }]
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    const raw = await fs.promises.readFile(res.filePaths[0], 'utf8');
    const parsed = JSON.parse(raw);
    await writeFileAtomic(englishBibleFile, JSON.stringify(parsed));
    return { canceled: false, ok: true, data: parsed };
  } catch (err) {
    return { error: 'Archivo JSON de Biblia inválido: ' + (err.message || String(err)) };
  }
});

// --- Transcripción de Audio del Sermón (Whisper Local Offline o API compatible OpenAI/Groq) ---
ipcMain.handle('audio/transcribe', async (_event, payload) => {
  try {
    const { audioBytes, mimeType, endpoint, apiKey, model, language } = payload || {};
    if (!endpoint || !/^https?:\/\//i.test(String(endpoint))) {
      return { error: 'URL de servidor Whisper no válida.' };
    }
    if (!audioBytes || !audioBytes.length) {
      return { text: '' };
    }

    const buffer = Buffer.from(audioBytes);
    const ext = String(mimeType || '').includes('wav') ? 'wav' : 'webm';
    const blob = new Blob([buffer], { type: mimeType || 'audio/webm' });

    const form = new FormData();
    form.append('file', blob, `chunk.${ext}`);
    if (model) form.append('model', String(model));
    if (language && language !== 'auto') form.append('language', String(language));
    form.append('response_format', 'json');

    const headers = {};
    if (apiKey && String(apiKey).trim()) {
      headers.Authorization = `Bearer ${String(apiKey).trim()}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let resp;
    try {
      resp = await fetch(String(endpoint), {
        method: 'POST',
        headers,
        body: form,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      return { error: `Error STT (${resp.status}): ${detail.slice(0, 180)}` };
    }

    const contentType = resp.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await resp.json();
      return { ok: true, text: String(json.text || json.transcript || '').trim() };
    }
    const text = await resp.text();
    return { ok: true, text: String(text || '').trim() };
  } catch (err) {
    return { error: err?.name === 'AbortError' ? 'Tiempo de espera agotado en transcripción.' : (err.message || String(err)) };
  }
});

// --- Portabilidad: exportar/restaurar respaldo .zip de la biblioteca del usuario ---
ipcMain.handle('backup/export', async () => {
  try {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar Respaldo',
      defaultPath: `vision-iclvd-respaldo-${new Date().toISOString().slice(0, 10)}.zip`,
      filters: [{ name: 'Respaldo Vision ICLVD (*.zip)', extensions: ['zip'] }]
    });
    if (res.canceled || !res.filePath) return { canceled: true };

    const zip = new AdmZip();
    if (fs.existsSync(songsFile)) zip.addLocalFile(songsFile);
    if (fs.existsSync(foldersFile)) zip.addLocalFile(foldersFile);
    if (fs.existsSync(imagesDir)) zip.addLocalFolder(imagesDir, 'images');
    zip.writeZip(res.filePath);
    return { canceled: false, filePath: res.filePath };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

ipcMain.handle('backup/import', async () => {
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Restaurar Respaldo',
      properties: ['openFile'],
      filters: [{ name: 'Respaldo Vision ICLVD (*.zip)', extensions: ['zip'] }]
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };

    const zip = new AdmZip(res.filePaths[0]);
    const tmp = path.resolve(userDataRoot, '_restore_tmp_' + Date.now());
    await fs.promises.mkdir(tmp, { recursive: true });
    try {
      // Extracción segura contra Zip Slip: valida cada entrada antes de escribirla
      for (const entry of zip.getEntries()) {
        if (entry.isDirectory) continue;
        const normalizedName = entry.entryName.replace(/\\/g, '/').replace(/^\/+/, '');
        const resolvedDest = path.resolve(tmp, normalizedName);
        if (!resolvedDest.startsWith(tmp + path.sep)) {
          throw new Error(`Archivo sospechoso detectado en el respaldo: ${entry.entryName}`);
        }
        await fs.promises.mkdir(path.dirname(resolvedDest), { recursive: true });
        await fs.promises.writeFile(resolvedDest, entry.getData());
      }

      const tmpSongs = path.join(tmp, 'songs.json');
      if (fs.existsSync(tmpSongs)) {
        const rawSongs = await fs.promises.readFile(tmpSongs, 'utf8');
        JSON.parse(rawSongs); // valida JSON íntegro antes de sobreescribir
        await writeFileAtomic(songsFile, rawSongs);
      }

      const tmpFolders = path.join(tmp, 'folders.json');
      if (fs.existsSync(tmpFolders)) {
        const rawFolders = await fs.promises.readFile(tmpFolders, 'utf8');
        JSON.parse(rawFolders);
        await writeFileAtomic(foldersFile, rawFolders);
      }

      const tmpImages = path.join(tmp, 'images');
      if (fs.existsSync(tmpImages)) {
        await fs.promises.mkdir(imagesDir, { recursive: true });
        const entries = await fs.promises.readdir(tmpImages);
        for (const f of entries) {
          const safe = path.basename(f);
          const ext = path.extname(safe).toLowerCase();
          if (safe !== 'images.json' && !ALLOWED_IMAGE_EXTS.has(ext)) continue;
          const src = path.join(tmpImages, safe);
          const dst = path.join(imagesDir, safe);
          const stat = await fs.promises.stat(src);
          if (stat.isFile()) {
            await fs.promises.copyFile(src, dst);
          }
        }
      }
    } finally {
      await fs.promises.rm(tmp, { recursive: true, force: true });
    }
    return { canceled: false };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

app.whenReady().then(() => {
  // Permite captura de audio del sistema (Zoom / PC loopback en Windows WASAPI)
  // y acceso al micrófono/interfaz de audio para el Asistente de Sermón en Vivo.
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = permission === 'media' || permission === 'audioCapture' || permission === 'display-capture';
    callback(allowed);
  });

  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      if (sources && sources.length > 0) {
        callback({ video: sources[0], audio: 'loopback' });
      } else {
        callback({});
      }
    } catch (err) {
      console.error('[audio-loopback] error obteniendo fuente de pantalla/audio:', err);
      callback({});
    }
  });

  registerImageProtocol();
  createWindows();

  // Verifica actualizaciones automáticamente al iniciar (con reintento si el WiFi tarda en conectar)
  // y cada 15 minutos en segundo plano sin que el operador tenga que pulsar ningún botón.
  if (app.isPackaged) {
    setTimeout(async () => {
      const ok = await checkUpdatesSilently();
      if (!ok) {
        setTimeout(() => { checkUpdatesSilently().catch(() => {}); }, 25000);
      }
    }, 4000);

    updaterPollTimer = setInterval(() => {
      checkUpdatesSilently().catch(() => {});
    }, 15 * 60 * 1000);
  }
});

app.on('before-quit', () => {
  if (updaterPollTimer) {
    clearInterval(updaterPollTimer);
    updaterPollTimer = null;
  }
  stopMensajesWorker();
  remoteServer.stop().catch(() => {});
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});