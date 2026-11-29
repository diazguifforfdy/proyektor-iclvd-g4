#!/usr/bin/env node
// Espera a que Vite escriba .dev_port y responda en 127.0.0.1:<puerto>,
// y luego lanza la aplicación de escritorio Electron.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const rootDir = path.join(__dirname, '..');
const devPortFile = path.join(rootDir, '.dev_port');

function readPort() {
  try {
    if (fs.existsSync(devPortFile)) {
      const p = Number(fs.readFileSync(devPortFile, 'utf8').trim());
      if (!Number.isNaN(p) && p > 0) return p;
    }
  } catch { /* ignore */ }
  return 5173;
}

function checkServer(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}`, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForVite(maxWaitMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const port = readPort();
    // eslint-disable-next-line no-await-in-loop
    const up = await checkServer(port);
    if (up) return port;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Vite no respondió a tiempo.');
}

(async () => {
  try {
    const port = await waitForVite();
    console.log(`[start-electron] Vite listo en http://127.0.0.1:${port}. Abriendo Vision ICLVD (Electron)...`);
    const electronBin = path.join(
      rootDir,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'electron.cmd' : 'electron'
    );
    const child = spawn(`"${electronBin}" .`, {
      cwd: rootDir,
      stdio: 'inherit',
      shell: true,
    });
    child.on('exit', (code) => process.exit(code ?? 0));
  } catch (err) {
    console.error('[start-electron]', err.message || err);
    process.exit(1);
  }
})();
