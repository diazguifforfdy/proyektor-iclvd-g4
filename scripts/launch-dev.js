#!/usr/bin/env node
// Lanzador unificado de desarrollo para Vision ICLVD (Vite + Electron).
// Evita conflictos de puertos, problemas de comillas en Windows y ELECTRON_RUN_AS_NODE.
const net = require('net');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const rootDir = path.join(__dirname, '..');
const devPortFile = path.join(rootDir, '.dev_port');

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer()
      .once('error', () => resolve(false))
      .once('listening', () => srv.close(() => resolve(true)))
      .listen(port, '127.0.0.1');
  });
}

async function findFreePort(start = 5173, end = 5199) {
  for (let p = start; p <= end; p++) {
    // eslint-disable-next-line no-await-in-loop
    if (await isPortFree(p)) return p;
  }
  throw new Error('No se encontró un puerto libre entre 5173 y 5199.');
}

function checkViteReady(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}`, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForVite(port, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    // eslint-disable-next-line no-await-in-loop
    if (await checkViteReady(port)) return true;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => setTimeout(r, 350));
  }
  return false;
}

(async () => {
  let viteProc = null;
  let electronProc = null;

  const cleanup = () => {
    if (viteProc && !viteProc.killed) {
      try { viteProc.kill(); } catch { /* ignore */ }
    }
    if (electronProc && !electronProc.killed) {
      try { electronProc.kill(); } catch { /* ignore */ }
    }
  };

  process.on('SIGINT', () => { cleanup(); process.exit(0); });
  process.on('SIGTERM', () => { cleanup(); process.exit(0); });

  try {
    const port = await findFreePort(5173, 5199);
    fs.writeFileSync(devPortFile, String(port), 'utf8');
    console.log(`[Vision ICLVD] Iniciando Vite en http://127.0.0.1:${port} ...`);

    const viteCli = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
    viteProc = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
      cwd: rootDir,
      stdio: 'inherit',
    });

    viteProc.on('exit', (code) => {
      if (!electronProc) {
        console.error(`[Vision ICLVD] Vite se cerró antes de abrir Electron (código ${code}).`);
        process.exit(code || 1);
      }
    });

    const ready = await waitForVite(port);
    if (!ready) {
      console.error('[Vision ICLVD] Vite no respondió a tiempo.');
      cleanup();
      process.exit(1);
    }

    // Obtiene la ruta exacta de electron.exe y limpia ELECTRON_RUN_AS_NODE
    const electronPath = require('electron');
    const cleanEnv = { ...process.env };
    delete cleanEnv.ELECTRON_RUN_AS_NODE;

    console.log('[Vision ICLVD] Abriendo aplicación de escritorio Electron...');
    electronProc = spawn(electronPath, ['.'], {
      cwd: rootDir,
      stdio: 'inherit',
      env: cleanEnv,
    });

    electronProc.on('exit', (code) => {
      cleanup();
      process.exit(code ?? 0);
    });
  } catch (err) {
    console.error('[Vision ICLVD] Error al iniciar:', err.message || err);
    cleanup();
    process.exit(1);
  }
})();
