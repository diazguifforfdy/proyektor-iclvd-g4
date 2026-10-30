#!/usr/bin/env node
const net = require('net');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer()
      .once('error', () => { resolve(false); })
      .once('listening', () => { srv.close(() => resolve(true)); })
      .listen(port, '127.0.0.1');
  });
}

async function findFreePort(start = 5173, end = 5199) {
  for (let p = start; p <= end; p++) {
    // eslint-disable-next-line no-await-in-loop
    const free = await isPortFree(p);
    if (free) return p;
  }
  throw new Error('No free port found in range');
}

(async () => {
  try {
    const preferred = process.env.PORT ? Number(process.env.PORT) : 5173;
    const preferredFree = await isPortFree(preferred);
    const free = preferredFree ? preferred : await findFreePort(preferred + 1);
    console.log(`Starting Vite on port ${free}...`);
    try {
      const devPortPath = path.join(__dirname, '..', '.dev_port');
      fs.writeFileSync(devPortPath, String(free), 'utf8');
    } catch (e) {
      // non-fatal
    }
    try {
      const devPortPathCwd = path.join(process.cwd(), '.dev_port');
      fs.writeFileSync(devPortPathCwd, String(free), 'utf8');
    } catch (e) {
      // non-fatal
    }
    const viteBin = path.join(__dirname, '..', 'node_modules', '.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite');
    const cmdStr = `"${viteBin}" --port ${free}`;
    const child = spawn(cmdStr, { stdio: 'inherit', shell: true });
    child.on('exit', (code) => process.exit(code));
  } catch (err) {
    console.error('Failed to start dev server:', err);
    process.exit(1);
  }
})();
