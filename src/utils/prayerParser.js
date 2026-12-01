// Utilidades puras para el Módulo de Peticiones de Oración:
// 1. Parser inteligente de mensajes pegados desde WhatsApp o Zoom Chat.
// 2. Generador de HTML A4 dividido en 4 tarjetas recortables (2x2 por hoja) para imprimir y entregar al pastor.

const CATEGORY_RULES = [
  { cat: 'Salud', re: /\b(salud|enferm|sanidad|hospital|cirug|operaci[oó]n|dolor|m[eé]dic|c[aá]ncer|fiebre|recuperaci[oó]n|cl[ií]nica|sangre|coraz[oó]n)\b/i },
  { cat: 'Familia', re: /\b(familia|hogar|espos[oa]|hij[oa]s?|madre|padre|mam[aá]|pap[aá]|hermano|hermana|matrimonio|abuel[oa])\b/i },
  { cat: 'Trabajo', re: /\b(trabajo|empleo|negocio|provisi[oó]n|finanzas|econ[oó]mic|deuda|estudio|universidad|examen)\b/i },
  { cat: 'Viaje', re: /\b(viaje|viajar|camino|carretera|vuelo|regreso|protecci[oó]n)\b/i },
  { cat: 'Agradecimiento', re: /\b(gracias|agradec|testimonio|bendici[oó]n|cumplea[nñ]os|aniversario|alabado)\b/i },
];

export function detectPrayerCategory(text = '') {
  const s = String(text || '');
  for (const rule of CATEGORY_RULES) {
    if (rule.re.test(s)) return rule.cat;
  }
  return 'General';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Parsea texto copiado directamente desde un chat de WhatsApp, Zoom o lista simple,
 * limpiando fechas, horas y etiquetas ("From ... to Everyone:", "[19:05, 01/12/2026] Nombre:").
 * Devuelve un arreglo de { nombre, texto, categoria, origen }.
 */
export function parsePrayerRequestsFromChat(rawText = '') {
  const lines = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const results = [];
  let pendingSender = null;
  let pendingOrigin = 'Pegado';

  for (const line of lines) {
    // Ignorar mensajes del sistema de WhatsApp
    if (/los mensajes y las llamadas est[aá]n cifrados|<multimedia omitido>|se uni[oó] usando/i.test(line)) {
      continue;
    }

    // 1) Formato WhatsApp con corchetes: [19:05, 01/12/2026] Hno. Juan: Oren por...
    const waBracket = line.match(
      /^\[[^\]]{3,35}\]\s*([^:]{1,60}):\s*(.+)$/
    );
    if (waBracket) {
      const nombre = waBracket[1].trim();
      const texto = waBracket[2].trim();
      if (texto.length >= 3) {
        results.push({
          nombre,
          texto,
          categoria: detectPrayerCategory(texto),
          origen: 'WhatsApp',
        });
      }
      pendingSender = null;
      continue;
    }

    // 2) Formato WhatsApp con guion: 01/12/2026, 7:05 p. m. - Hna. María: Oren por...
    const waDash = line.match(
      /^\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?:\s*[ap]\.?\s*m\.?)?\s*[-–]\s*([^:]{1,60}):\s*(.+)$/i
    );
    if (waDash) {
      const nombre = waDash[1].trim();
      const texto = waDash[2].trim();
      if (texto.length >= 3) {
        results.push({
          nombre,
          texto,
          categoria: detectPrayerCategory(texto),
          origen: 'WhatsApp',
        });
      }
      pendingSender = null;
      continue;
    }

    // 3) Formato Zoom en una línea: 19:08:12 From Hno. Carlos to Everyone: Petición por...
    //    o en español: 19:08:12 De Hna. Ana para Todos: Petición por...
    const zoomSingle = line.match(
      /^(?:\d{1,2}:\d{2}(?::\d{2})?\s+)?(?:From|De)\s+(.+?)\s+(?:to|para)\s+(?:Everyone|Todos|Host|Anfitri[oó]n|Direct Message|Mensaje directo)[^:]*:\s*(.*)$/i
    );
    if (zoomSingle) {
      const nombre = zoomSingle[1].trim().slice(0, 60);
      const body = zoomSingle[2].trim();
      if (body.length >= 3) {
        results.push({
          nombre,
          texto: body,
          categoria: detectPrayerCategory(body),
          origen: 'Zoom',
        });
        pendingSender = null;
      } else {
        // En Zoom muchas veces el texto viene en la línea siguiente
        pendingSender = nombre;
        pendingOrigin = 'Zoom';
      }
      continue;
    }

    // 4) Si había un encabezado Zoom esperando su línea de cuerpo
    if (pendingSender) {
      results.push({
        nombre: pendingSender,
        texto: line,
        categoria: detectPrayerCategory(line),
        origen: pendingOrigin,
      });
      pendingSender = null;
      continue;
    }

    // 5) Formato simple "Nombre: petición de oración"
    const simpleColon = line.match(/^([A-Za-zÁÉÍÓÚÑáéíóúñ.\s]{2,45}):\s*(.{4,})$/);
    if (simpleColon && !/^https?$/i.test(simpleColon[1].trim())) {
      const nombre = simpleColon[1].trim();
      const texto = simpleColon[2].trim();
      results.push({
        nombre,
        texto,
        categoria: detectPrayerCategory(texto),
        origen: 'Chat',
      });
      continue;
    }

    // 6) Línea suelta de petición sin nombre explícito
    const cleaned = line.replace(/^[-•*\d.)]+\s*/, '').trim();
    if (cleaned.length >= 4) {
      results.push({
        nombre: 'Congregación',
        texto: cleaned,
        categoria: detectPrayerCategory(cleaned),
        origen: 'Pegado',
      });
    }
  }

  return results;
}

/**
 * Genera HTML A4 listo para imprimir (2×2 = 4 tarjetas recortables por hoja)
 * con líneas punteadas de corte y tipografía grande para que los diáconos
 * recorten y entreguen al pastor en el púlpito.
 */
export function buildPrayerCardsPdfHtml(prayers = [], churchTitle = 'Tabernáculo · Peticiones de Oración') {
  const list = Array.isArray(prayers) ? prayers : [];
  const fecha = new Date().toLocaleDateString('es-ES', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Agrupar en páginas de exactamente 4 tarjetas (2×2)
  const pages = [];
  for (let i = 0; i < list.length; i += 4) {
    const chunk = list.slice(i, i + 4);
    while (chunk.length < 4) chunk.push(null);
    pages.push(chunk);
  }
  if (pages.length === 0) {
    pages.push([null, null, null, null]);
  }

  const pagesHtml = pages
    .map((chunk, pageIdx) => {
      const cardsHtml = chunk
        .map((p, idx) => {
          if (!p) {
            return `
              <div class="card card-empty">
                <div class="card-header">
                  <span class="church">${escapeHtml(churchTitle)}</span>
                  <span class="date">${escapeHtml(fecha)}</span>
                </div>
                <div class="empty-lines">
                  <div class="line"><span>Nombre:</span></div>
                  <div class="line"><span>Petición:</span></div>
                  <div class="line"></div>
                  <div class="line"></div>
                  <div class="line"></div>
                </div>
                <div class="card-footer">Tarjeta libre para uso en el templo</div>
              </div>
            `;
          }
          const num = pageIdx * 4 + idx + 1;
          return `
            <div class="card">
              <div class="card-header">
                <span class="church">${escapeHtml(churchTitle)}</span>
                <span class="cat-badge">${escapeHtml(p.categoria || 'General')}</span>
              </div>
              <div class="meta-bar">
                <span class="sender">🙏 ${escapeHtml(p.nombre || 'Hermano/a')}</span>
                <span class="origin">#${num} · ${escapeHtml(p.origen || 'Cabina')}${p.hora ? ' · ' + escapeHtml(p.hora) : ''}</span>
              </div>
              <div class="prayer-body">${escapeHtml(p.texto || '')}</div>
              <div class="card-footer">
                <span>${escapeHtml(fecha)}</span>
                <span>☐ Orado</span>
              </div>
            </div>
          `;
        })
        .join('');

      return `<section class="a4-page">${cardsHtml}</section>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <title>Peticiones de Oración — 4 Tarjetas por Hoja A4</title>
    <style>
      @page {
        size: A4 portrait;
        margin: 8mm;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        padding: 0;
        font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif;
        color: #0f172a;
        background: #ffffff;
      }
      .a4-page {
        width: 100%;
        height: 277mm;
        display: grid;
        grid-template-columns: 1fr 1fr;
        grid-template-rows: 1fr 1fr;
        gap: 0;
        page-break-after: always;
        break-after: page;
      }
      .a4-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .card {
        border: 1.5px dashed #94a3b8;
        padding: 9mm 8mm;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        position: relative;
        overflow: hidden;
      }
      .card-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        border-bottom: 2px solid #059669;
        padding-bottom: 5px;
      }
      .church {
        font-size: 9.5pt;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: #065f46;
      }
      .date {
        font-size: 8pt;
        color: #64748b;
        text-transform: capitalize;
      }
      .cat-badge {
        font-size: 8.5pt;
        font-weight: 700;
        color: #065f46;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        border-radius: 999px;
        padding: 2px 9px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .meta-bar {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        margin-top: 8px;
        margin-bottom: 8px;
      }
      .sender {
        font-size: 13pt;
        font-weight: 800;
        color: #0f172a;
      }
      .origin {
        font-size: 8pt;
        color: #64748b;
        font-weight: 600;
      }
      .prayer-body {
        flex: 1;
        font-size: 13.5pt;
        line-height: 1.48;
        color: #1e293b;
        white-space: pre-wrap;
        word-break: break-word;
        padding: 6px 0;
      }
      .card-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-top: 1px solid #e2e8f0;
        padding-top: 6px;
        font-size: 8.5pt;
        color: #475569;
        text-transform: capitalize;
      }
      .card-empty .empty-lines {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: space-evenly;
        padding: 10px 0;
      }
      .card-empty .line {
        border-bottom: 1px solid #cbd5e1;
        min-height: 22px;
        font-size: 10pt;
        color: #64748b;
        font-weight: 600;
      }
    </style>
  </head>
  <body>
    ${pagesHtml}
  </body>
</html>`;
}
