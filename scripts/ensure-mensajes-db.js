// Garantiza que data/mensajes.db exista antes de compilar/empaquetar la aplicación.
// Si no existe:
//   1. Si falta data/mensajes.json, intenta recuperarlo del historial Git del repositorio
//      (commit anterior a su exclusión en .gitignore) o importarlo desde raw/900mensaje.TXT.
//   2. Ejecuta scripts/crear-db-mensajes.js para generar data/mensajes.db con índice FTS5.

const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = path.join(DATA_DIR, 'mensajes.db');
const JSON_PATH = path.join(DATA_DIR, 'mensajes.json');
const RAW_TXT = path.join(ROOT, 'raw', '900mensaje.TXT');
const GIT_MENSAJES_REF = '87ccd4b4df770629544fc9e5092417d7ccdb8eaa^:data/mensajes.json';

function hasValidDb() {
  try {
    if (!fs.existsSync(DB_PATH)) return false;
    const stat = fs.statSync(DB_PATH);
    return stat.isFile() && stat.size > 1024 * 100; // > 100 KB
  } catch {
    return false;
  }
}

function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  if (hasValidDb()) {
    const mb = (fs.statSync(DB_PATH).size / (1024 * 1024)).toFixed(2);
    console.log(`[ensure-db] data/mensajes.db ya existe (${mb} MB). Listo.`);
    return;
  }

  if (!fs.existsSync(JSON_PATH) || fs.statSync(JSON_PATH).size < 1024) {
    if (fs.existsSync(RAW_TXT)) {
      console.log('[ensure-db] Importando mensajes desde raw/900mensaje.TXT...');
      const imp = spawnSync(process.execPath, [path.join(__dirname, 'importar-mensajes.js')], {
        cwd: ROOT,
        stdio: 'inherit',
      });
      if (imp.status !== 0) {
        console.error('[ensure-db] Falló importar-mensajes.js');
        process.exit(1);
      }
    } else {
      console.log('[ensure-db] Recuperando data/mensajes.json desde el historial Git...');
      try {
        const outFd = fs.openSync(JSON_PATH, 'w');
        try {
          const gitRes = spawnSync('git', ['show', GIT_MENSAJES_REF], {
            cwd: ROOT,
            stdio: ['ignore', outFd, 'pipe'],
          });
          if (gitRes.status !== 0) {
            const errMsg = gitRes.stderr ? gitRes.stderr.toString('utf8') : 'error desconocido';
            throw new Error(errMsg.trim());
          }
        } finally {
          fs.closeSync(outFd);
        }
        const mb = (fs.statSync(JSON_PATH).size / (1024 * 1024)).toFixed(2);
        console.log(`[ensure-db] data/mensajes.json recuperado (${mb} MB).`);
      } catch (err) {
        try { fs.unlinkSync(JSON_PATH); } catch {}
        console.error('[ensure-db] No se pudo recuperar data/mensajes.json desde Git:', err.message);
        console.error('[ensure-db] Asegúrate de clonar con fetch-depth: 0 o colocar data/mensajes.db manualmente.');
        process.exit(1);
      }
    }
  }

  // Enriquecer con el catálogo abierto de DOVE para superar los 1,300 sermones en español
  // (si no hay conexión a internet en el entorno, continúa sin error con la base local).
  try {
    const existingCount = (() => {
      try {
        const arr = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
        return Array.isArray(arr) ? arr.length : 0;
      } catch {
        return 0;
      }
    })();

    if (existingCount < 1100 && process.env.ICLVD_SKIP_DOVE !== '1') {
      console.log(`[ensure-db] Catálogo local tiene ${existingCount} mensajes. Sincronizando faltantes de DOVE (+700)...`);
      const syncRes = spawnSync(process.execPath, [path.join(__dirname, 'importar-mensajes-externos.js')], {
        cwd: ROOT,
        stdio: 'inherit',
      });
      if (syncRes.status !== 0) {
        console.warn('[ensure-db] Aviso: no se pudo sincronizar DOVE (sin red o timeout); continuando con catálogo base.');
      }
    }
  } catch (err) {
    console.warn('[ensure-db] Aviso en sincronización DOVE:', err?.message || err);
  }

  console.log('[ensure-db] Generando data/mensajes.db con FTS5 compacto...');
  execFileSync(process.execPath, [path.join(__dirname, 'crear-db-mensajes.js')], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  if (!hasValidDb()) {
    console.error('[ensure-db] Error: data/mensajes.db no fue generada correctamente.');
    process.exit(1);
  }
  console.log('[ensure-db] Base de datos de mensajes lista para empaquetado.');
}

main();
