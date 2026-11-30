// Importa mensajes en español faltantes desde el catálogo público de DOVE
// (https://tabernaculozoe.org/dove), los fusiona con data/mensajes.json
// (alcanzando ~1,390+ sermones) y opcionalmente reconstruye data/mensajes.db.
//
// 100% Node puro (sin better-sqlite3), multiplataforma y con descarga concurrente segura.
//
// Uso:
//   node scripts/importar-mensajes-externos.js              # descarga todos los faltantes y fusiona en data/mensajes.json
//   node scripts/importar-mensajes-externos.js --build-db   # además reconstruye data/mensajes.db
//   node scripts/importar-mensajes-externos.js --limit=20   # prueba con los primeros 20 faltantes

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BASE = 'https://tabernaculozoe.org/dove';
const LIST_URL = `${BASE}/controller/list_by_date.php`;
const SHOW_URL = `${BASE}/controller/show_message.php`;
const DATA_DIR = path.join(__dirname, '..', 'data');
const JSON_PATH = path.join(DATA_DIR, 'mensajes.json');

const limitArg = process.argv.find((a) => a.startsWith('--limit='));
const LIMIT = limitArg ? Number(limitArg.split('=')[1]) : Infinity;
const BUILD_DB = process.argv.includes('--build-db');
const CONCURRENCY = 10;

async function postForm(url, data = {}, retries = 3) {
  const body = new URLSearchParams(data).toString();
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Vision-ICLVD/1.3',
        },
        body,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const text = await resp.text();
      return JSON.parse(String(text || '').replace(/^\uFEFF/, ''));
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
}

// "47-0412" o "47-0412M" -> { anio: 1947, fecha: "1947-04-12" }
function codigoToFecha(codigo) {
  const m = String(codigo || '').match(/^(\d{2})-(\d{2})(\d{2})/);
  if (!m) return { anio: null, fecha: null };
  const anio = (Number(m[1]) < 30 ? 2000 : 1900) + Number(m[1]);
  return { anio, fecha: `${anio}-${m[2]}-${m[3]}` };
}

async function main() {
  const t0 = Date.now();
  fs.mkdirSync(DATA_DIR, { recursive: true });

  let existing = [];
  if (fs.existsSync(JSON_PATH)) {
    try {
      existing = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
      if (!Array.isArray(existing)) existing = [];
    } catch {
      existing = [];
    }
  }

  const existingCodes = new Set(
    existing.map((m) => String(m.codigo || '').trim().toUpperCase()).filter(Boolean)
  );
  console.log(`[dove-sync] Mensajes locales actuales: ${existing.length} (${existingCodes.size} códigos únicos)`);

  console.log('[dove-sync] Consultando catálogo de DOVE...');
  const list = await postForm(LIST_URL);
  const resultado = Array.isArray(list?.resultado) ? list.resultado : [];

  const toFetch = [];
  const seenDove = new Set();
  for (const m of resultado) {
    const codigo = String(m.Date || '').trim();
    const norm = codigo.toUpperCase();
    if (!codigo || seenDove.has(norm) || existingCodes.has(norm)) continue;
    seenDove.add(norm);
    toFetch.push({ codigo, meta: m });
    if (toFetch.length >= LIMIT) break;
  }

  console.log(`[dove-sync] Catálogo DOVE: ${resultado.length} | Nuevos por descargar: ${toFetch.length}`);

  if (toFetch.length === 0) {
    console.log('[dove-sync] El catálogo ya está completo.');
    if (BUILD_DB) {
      execFileSync(process.execPath, [path.join(__dirname, 'crear-db-mensajes.js')], { stdio: 'inherit' });
    }
    return;
  }

  const nuevos = [];
  let done = 0;
  let fallidos = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < toFetch.length) {
      const idx = cursor++;
      const { codigo, meta } = toFetch[idx];
      try {
        const show = await postForm(SHOW_URL, { id: meta.MessageId });
        const rows = Array.isArray(show?.resultado) ? show.resultado : [];
        const parrafos = rows
          .map((r) => String(r.Content || '').replace(/\s+/g, ' ').trim())
          .filter(Boolean);

        if (parrafos.length > 0) {
          const { anio, fecha } = codigoToFecha(codigo);
          const titulo = String(rows[0].Title || meta.Title || '').trim();
          const lugar = String(rows[0].Lugar || meta.Place || '').trim();
          const fuente = String(rows[0].Origen || rows[0].Origin || meta.Origin || 'DOVE').trim() || 'DOVE';
          nuevos.push({
            codigo,
            parte: null,
            titulo,
            anio,
            fecha,
            lugar,
            fuente,
            parrafos,
          });
        }
      } catch (err) {
        fallidos += 1;
      }
      done += 1;
      if (done % 50 === 0 || done === toFetch.length) {
        console.log(`[dove-sync] Progreso: ${done}/${toFetch.length} (${nuevos.length} nuevos, ${fallidos} fallos)`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, toFetch.length) }, () => worker()));

  if (nuevos.length > 0) {
    const merged = existing.concat(nuevos).sort((a, b) =>
      String(a.fecha || a.codigo || '').localeCompare(String(b.fecha || b.codigo || ''))
    );
    fs.writeFileSync(JSON_PATH, JSON.stringify(merged), 'utf8');
    console.log(`[dove-sync] Fusionados ${nuevos.length} sermones nuevos -> Total: ${merged.length} mensajes (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }

  if (BUILD_DB) {
    execFileSync(process.execPath, [path.join(__dirname, 'crear-db-mensajes.js')], { stdio: 'inherit' });
  }
}

main().catch((err) => {
  console.error('[dove-sync] Error:', err?.message || err);
  process.exit(1);
});
