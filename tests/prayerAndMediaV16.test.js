import { describe, it, expect, afterEach } from 'vitest';
import {
  parsePrayerRequestsFromChat,
  buildPrayerCardsPdfHtml,
  detectPrayerCategory,
} from '../src/utils/prayerParser';
import {
  extractYouTubeId,
  buildYouTubeFondo,
  parseFondo,
} from '../src/utils/mediaUtils';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { RemoteServer } = require('../remote-server.js');

describe('v1.6.0 Peticiones de Oración (Parser WhatsApp / Zoom + PDF A4 4 tarjetas)', () => {
  it('parsea correctamente mensajes pegados desde WhatsApp y Zoom detectando categoría', () => {
    const raw = `
[19:05, 01/12/2026] Hna. María: Por favor oren por la salud y recuperación de mi mamá
01/12/2026, 7:08 p. m. - Hno. Pedro: Acción de gracias por las bendiciones de esta semana
19:10:22 From Hno. Carlos to Everyone: Petición por provisión y un nuevo trabajo
19:12:04 De Hna. Ana para Todos:
Oren por mi familia y hogar
    `;
    const parsed = parsePrayerRequestsFromChat(raw);
    expect(parsed).toHaveLength(4);

    expect(parsed[0].nombre).toBe('Hna. María');
    expect(parsed[0].origen).toBe('WhatsApp');
    expect(parsed[0].categoria).toBe('Salud');

    expect(parsed[1].nombre).toBe('Hno. Pedro');
    expect(parsed[1].categoria).toBe('Agradecimiento');

    expect(parsed[2].nombre).toBe('Hno. Carlos');
    expect(parsed[2].origen).toBe('Zoom');
    expect(parsed[2].categoria).toBe('Trabajo');

    expect(parsed[3].nombre).toBe('Hna. Ana');
    expect(parsed[3].origen).toBe('Zoom');
    expect(parsed[3].categoria).toBe('Familia');
  });

  it('genera HTML A4 dividido en páginas de 4 tarjetas recortables (2x2) escapando HTML', () => {
    const prayers = [
      { nombre: 'Hno. <Juan>', categoria: 'Salud', texto: 'Sanidad completa', origen: 'WhatsApp', hora: '19:00' },
      { nombre: 'Hna. Ruth', categoria: 'Familia', texto: 'Protección en viaje', origen: 'Zoom', hora: '19:02' },
      { nombre: 'Hno. Luis', categoria: 'Trabajo', texto: 'Provisión', origen: 'Cabina', hora: '19:04' },
      { nombre: 'Hna. Esther', categoria: 'General', texto: 'Dirección de Dios', origen: 'WiFi', hora: '19:05' },
      { nombre: 'Hno. Marcos', categoria: 'Viaje', texto: 'Viaje seguro', origen: 'Cabina', hora: '19:06' },
    ];
    const html = buildPrayerCardsPdfHtml(prayers, 'Tabernáculo Central');
    const pageMatches = html.match(/class="a4-page"/g) || [];
    expect(pageMatches.length).toBe(2); // 5 peticiones => 2 hojas A4 (4 + 1 y 3 tarjetas libres)
    expect(html).toContain('Hno. &lt;Juan&gt;');
    expect(html).not.toContain('Hno. <Juan>');
    expect(html).toContain('1.5px dashed');
    expect(detectPrayerCategory('Viaje en carretera')).toBe('Viaje');
  });
});

describe('v1.6.0 Multimedia Pro (YouTube en Presentación y Fondo Silenciado)', () => {
  it('extrae IDs de YouTube y parsea correctamente modos presentación y fondo', () => {
    expect(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=10')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://www.youtube.com/watch?v=abcDEF_1234')).toBe('abcDEF_1234');
    expect(extractYouTubeId('no-es-url')).toBeNull();

    const bgMuted = buildYouTubeFondo('https://youtu.be/dQw4w9WgXcQ', { muted: true, darkVeil: true });
    const parsedMuted = parseFondo(bgMuted);
    expect(parsedMuted.kind).toBe('youtube');
    expect(parsedMuted.youtubeId).toBe('dQw4w9WgXcQ');
    expect(parsedMuted.muted).toBe(true);
    expect(parsedMuted.hasDarkVeil).toBe(true);

    const bgPres = buildYouTubeFondo('dQw4w9WgXcQ', { muted: false, darkVeil: false });
    const parsedPres = parseFondo(bgPres);
    expect(parsedPres.kind).toBe('youtube');
    expect(parsedPres.muted).toBe(false);
    expect(parsedPres.hasDarkVeil).toBe(false);
  });
});

describe('v1.6.0 RemoteServer (/api/prayers y /stream-overlay)', () => {
  let srv = null;
  afterEach(async () => {
    if (srv && srv.running) {
      await srv.stop();
    }
    srv = null;
  });

  it('sirve /stream-overlay transparente y recibe/devuelve peticiones en /api/prayers', async () => {
    const received = [];
    srv = new RemoteServer({
      onPrayer: (p) => received.push(p),
    });
    const port = 37890 + Math.floor(Math.random() * 1000);
    const status = await srv.start({ port });
    expect(status.running).toBe(true);
    expect(status.streamOverlayUrl).toContain(`/stream-overlay`);

    const overlayResp = await fetch(`http://127.0.0.1:${port}/stream-overlay`);
    expect(overlayResp.status).toBe(200);
    const overlayHtml = await overlayResp.text();
    expect(overlayHtml).toContain('background: transparent');
    expect(overlayHtml).toContain('lowerThird');

    const postResp = await fetch(`http://127.0.0.1:${port}/api/prayers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre: 'Hna. Sara',
        categoria: 'Salud',
        texto: 'Oración por pronta recuperación',
        origen: 'Diácono WiFi',
      }),
    });
    expect(postResp.status).toBe(200);
    const postData = await postResp.json();
    expect(postData.ok).toBe(true);
    expect(postData.prayer.nombre).toBe('Hna. Sara');
    expect(received).toHaveLength(1);

    const listResp = await fetch(`http://127.0.0.1:${port}/api/prayers`);
    const listData = await listResp.json();
    expect(listData.prayers).toHaveLength(1);
    expect(listData.prayers[0].texto).toBe('Oración por pronta recuperación');
  });
});
