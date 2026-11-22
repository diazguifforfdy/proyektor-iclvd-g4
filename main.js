const { app, BrowserWindow, screen, ipcMain, dialog, protocol, utilityProcess, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');
const AdmZip = require('adm-zip');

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
  // Detectamos las pantallas conectadas
  const displays = screen.getAllDisplays();
  
  // Intentamos encontrar una pantalla que no sea la principal (el proyector)
  const externalDisplay = displays.find((display) => {
    return display.bounds.x !== 0 || display.bounds.y !== 0;
  });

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
  
  // Abre las herramientas de desarrollo para depurar el "blanco"
  // mainWindow.webContents.openDevTools();

  // 2. VENTANA DEL PROYECTOR (La que ve el público)
  // Only create the projector window if there's an external display or env forces it
  if (externalDisplay || process.env.FORCE_PROJECTOR === '1') {
    projectorWindow = new BrowserWindow({
      width: 800,
      height: 600,
      title: "Vision ICLVD - Proyector",
      autoHideMenuBar: true, // Oculta el menú para que se vea limpio
      backgroundColor: "#000000", // negro absoluto: evita destello blanco
      icon: path.join(__dirname, "build", "icon.png"),
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        preload: path.join(__dirname, 'preload.js'),
      },
    });

    // Si hay un monitor secundario, movemos la ventana allí automáticamente
    if (externalDisplay) {
      projectorWindow.setBounds({
        x: externalDisplay.bounds.x,
        y: externalDisplay.bounds.y,
        width: externalDisplay.bounds.width,
        height: externalDisplay.bounds.height
      });
      projectorWindow.setFullScreen(true);
    }

    // Carga la ruta específica del proyector usando el Hash del router (HashRouter: #/projector)
    if (app.isPackaged) {
      // En producción carga directamente el build empaquetado (sin probar localhost)
      const projDist = path.join(__dirname, 'dist', 'index.html');
      if (fs.existsSync(projDist)) {
        projectorWindow.loadFile(projDist, { hash: '/projector' });
      } else {
        projectorWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<h2>Proyector: no se encontró dist/index.html.</h2>'));
      }
    } else {
      (async () => {
        // Try .dev_port first, then probe range
        let ok = false;
        const devPortFile = path.join(__dirname, '.dev_port');
        if (fs.existsSync(devPortFile)) {
          try {
            const content = fs.readFileSync(devPortFile, 'utf8').trim();
            const p = Number(content);
            if (!Number.isNaN(p)) {
              const projUrl = `http://127.0.0.1:${p}/#/projector`;
              ok = await tryLoadURL(projectorWindow, projUrl, 3, 700);
            }
          } catch (e) {}
        }
        if (!ok) {
          for (let p = 5173; p <= 5199; p++) {
            const projUrl = `http://127.0.0.1:${p}/#/projector`;
            const ok2 = await tryLoadURL(projectorWindow, projUrl, 3, 700);
            if (ok2) { ok = true; break; }
          }
        }
        if (!ok) {
          const projDist = path.join(__dirname, 'dist', 'index.html');
          if (fs.existsSync(projDist)) {
            projectorWindow.loadFile(projDist, { hash: '/projector' });
          } else {
            projectorWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<h2>Proyector: Dev server no disponible.</h2>'));
          }
        }
      })();
    }

    projectorWindow.webContents?.on('console-message', (event, level, message, line, sourceId) => {
      if (app.isPackaged) return;
      console.log(`[projector console] [level ${level}] ${message} (${sourceId}:${line})`);
    });
    projectorWindow.webContents?.on('did-fail-load', (e, errorCode, errorDescription, validatedURL) => {
      console.error('[projector] did-fail-load', errorCode, errorDescription, validatedURL);
    });

    // Reenvía el último estado conocido cuando el proyector termine de cargar
    projectorWindow.webContents?.on('did-finish-load', () => {
      if (lastProjectorState) {
        // Pequeño retardo para asegurar que React ya montó y registró el listener
        setTimeout(() => {
          if (projectorWindow && !projectorWindow.isDestroyed()) {
            projectorWindow.webContents.send('sync-projector', lastProjectorState);
          }
        }, 300);
      }
    });
  }
  if (projectorWindow) projectorWindow.webContents?.on('dom-ready', async () => {
    if (app.isPackaged) return;
    try {
      const bodyText = await projectorWindow.webContents.executeJavaScript('document.body.innerText.slice(0,400)');
      const childCount = await projectorWindow.webContents.executeJavaScript('document.body.children.length');
      console.log('[projector dom-ready] body length', (bodyText || '').length, 'children', childCount);
      console.log('[projector dom-ready] body preview:', bodyText);
    } catch (e) {
      console.error('Error reading projector DOM:', e);
    }
  });

  // También puedes abrir herramientas aquí si es necesario
  // projectorWindow.webContents.openDevTools();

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

// Base de datos de mensajes (solo lectura): en producción se lee directamente
// desde resources/data (no se copia a userData); en desarrollo desde ./data.
const dbPath = app.isPackaged
  ? path.join(process.resourcesPath, 'data', 'mensajes.db')
  : path.join(__dirname, 'data', 'mensajes.db');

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

      // Limpieza: eliminar cualquier copia obsoleta/parcial de mensajes.db que
      // haya quedado en userData (la base ya no se copia a userData, se lee directo).
      const staleDb = path.join(userDataRoot, 'data', 'mensajes.db');
      if (fs.existsSync(staleDb)) {
        try {
          fs.rmSync(staleDb, { force: true });
          console.log('[limpieza] copia obsoleta de mensajes.db eliminada:', staleDb);
        } catch (e) {
          console.warn('No se pudo eliminar la copia obsoleta de mensajes.db:', e);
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

  fs.writeFileSync(metadataFile, JSON.stringify(metadata, null, 2));
  return metadata;
});

ipcMain.handle('images/list', async () => {
  try {
    const metadata = JSON.parse(fs.readFileSync(metadataFile, 'utf8')) || [];
    return metadata;
  } catch (err) {
    return [];
  }
});

ipcMain.handle('images/update-metadata', async (event, metadata) => {
  try {
    fs.writeFileSync(metadataFile, JSON.stringify(metadata, null, 2));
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
      if (fs.existsSync(full)) {
        try { fs.unlinkSync(full); } catch (err) {
          console.warn('No se pudo borrar el archivo del disco', full, err);
        }
      }
    }
    const metadata = JSON.parse(fs.readFileSync(metadataFile, 'utf8')) || [];
    const next = metadata.filter((m) => m.filename !== filename);
    fs.writeFileSync(metadataFile, JSON.stringify(next, null, 2));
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

    fs.writeFileSync(songsFile, JSON.stringify(normalized, null, 2));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

// --- Mensajes: consultas SQLite en un proceso worker aislado (utilityProcess) ---
// Si better-sqlite3/SQLite falla de forma nativa, el worker muere pero la ventana
// principal sigue abierta y el renderer recibe un error controlado.
let mensajesWorker = null;
let mensajesWorkerReady = false;
let mensajesRequestId = 0;
const mensajesPending = new Map();

function unwrapMessage(m) {
  if (m && typeof m === 'object' && 'data' in m && !('type' in m)) return m.data;
  return m;
}

function startMensajesWorker() {
  if (mensajesWorker && mensajesWorkerReady) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = utilityProcess.fork(path.join(__dirname, 'mensajes-worker.js'), [], {
        serviceName: 'mensajes-worker',
        stdio: 'inherit',
        env: { ...process.env, ICLVD_DB_PATH: dbPath }
      });
    } catch (err) {
      return reject(err);
    }
    mensajesWorker = worker;

    const rejectAll = (err) => {
      mensajesWorkerReady = false;
      mensajesPending.forEach((p) => p.reject(err));
      mensajesPending.clear();
    };

    worker.on('exit', (code) => {
      console.error('[mensajes-worker] terminó con código', code);
      if (mensajesWorker === worker) mensajesWorker = null;
      rejectAll(new Error('El proceso de mensajes terminó inesperadamente (código ' + code + '). Reintenta.'));
    });

    worker.on('message', (raw) => {
      const msg = unwrapMessage(raw);
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'ready') {
        if (msg.error) {
          reject(new Error(msg.error));
        } else {
          mensajesWorkerReady = true;
          resolve();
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

    setTimeout(() => {
      if (!mensajesWorkerReady) {
        if (mensajesWorker === worker) mensajesWorker = null;
        rejectAll(new Error('El proceso de mensajes no inició a tiempo.'));
        reject(new Error('El proceso de mensajes no inició a tiempo.'));
      }
    }, 5000);
  });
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
    }, 15000);
  });
}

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

// Abre o reubica la ventana del proyector en el monitor externo (hot-plug HDMI)
async function abrirProyector() {
  const displays = screen.getAllDisplays();
  const external = displays.find((d) => d.bounds.x !== 0 || d.bounds.y !== 0);
  if (!external) return { error: 'No se detectó un monitor externo (HDMI). Conéctalo y vuelve a intentarlo.' };

  if (!projectorWindow || projectorWindow.isDestroyed()) {
    projectorWindow = new BrowserWindow({
      width: external.bounds.width,
      height: external.bounds.height,
      title: 'Vision ICLVD - Proyector',
      autoHideMenuBar: true,
      backgroundColor: '#000000',
      icon: path.join(__dirname, "build", "icon.png"),
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') },
    });

    // Reenvía el estado actual (EN VIVO) cuando el proyector termine de cargar
    projectorWindow.webContents?.on('did-finish-load', () => {
      if (lastProjectorState) {
        setTimeout(() => {
          if (projectorWindow && !projectorWindow.isDestroyed()) {
            projectorWindow.webContents.send('sync-projector', lastProjectorState);
          }
        }, 300);
      }
    });

    if (app.isPackaged) {
      // En producción carga directamente el build empaquetado (sin probar localhost)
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

  projectorWindow.setBounds({ x: external.bounds.x, y: external.bounds.y, width: external.bounds.width, height: external.bounds.height });
  projectorWindow.setFullScreen(true);
  projectorWindow.focus();
  return { ok: true };
}

ipcMain.handle('projector-open', async () => {
  try {
    return await abrirProyector();
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

// --- Auto-updater (electron-updater) conectado a GitHub Releases ---
// Descarga controlada por el operador (autoDownload=false): la app avisa y el
// usuario decide cuándo descargar e instalar.
function sendUpdater(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

if (app.isPackaged) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
}

autoUpdater.on('update-available', (info) => sendUpdater('updater:available', info));
autoUpdater.on('download-progress', (p) => sendUpdater('updater:progress', p));
autoUpdater.on('update-downloaded', (info) => sendUpdater('updater:downloaded', info));
// Los errores del updater (404, sin internet, repo privado) se registran en consola
// pero NUNCA se exponen al renderer: evita banners gigantes con headers HTTP crudos.
autoUpdater.on('error', (err) => {
  console.error('[updater]', err && err.message ? err.message : err);
});

ipcMain.handle('updater:check', async () => {
  try {
    const result = await autoUpdater.checkForUpdates();
    return { ok: true, version: result && result.updateInfo ? result.updateInfo.version : null };
  } catch (err) {
    // Mensaje corto y limpio para el usuario (sin headers/JSON crudos)
    return { error: 'No hay actualizaciones disponibles en este momento' };
  }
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
    fs.writeFileSync(res.filePath, JSON.stringify(Array.isArray(data) ? data : [], null, 2), 'utf8');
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
    const tmp = path.join(userDataRoot, '_restore_tmp_' + Date.now());
    fs.mkdirSync(tmp, { recursive: true });
    try {
      zip.extractAllTo(tmp, true);

      const tmpSongs = path.join(tmp, 'songs.json');
      if (fs.existsSync(tmpSongs)) fs.copyFileSync(tmpSongs, songsFile);

      const tmpImages = path.join(tmp, 'images');
      if (fs.existsSync(tmpImages)) {
        fs.mkdirSync(imagesDir, { recursive: true });
        for (const f of fs.readdirSync(tmpImages)) {
          const src = path.join(tmpImages, f);
          const dst = path.join(imagesDir, f);
          if (fs.statSync(src).isFile()) fs.copyFileSync(src, dst);
        }
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    return { canceled: false };
  } catch (err) {
    return { error: err.message || String(err) };
  }
});

app.whenReady().then(() => {
  registerImageProtocol();
  createWindows();

  // Verifica actualizaciones silenciosamente (sin errores ni ventanas molestas sin internet)
  if (app.isPackaged) {
    setTimeout(() => {
      try {
        autoUpdater.checkForUpdates().catch(() => {});
      } catch (err) { /* silencioso */ }
    }, 8000);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});