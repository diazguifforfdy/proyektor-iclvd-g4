import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { RemoteServer } = require('../remote-server.js');

describe('Servidor WiFi Local (Control Remoto y Stage Display)', () => {
  let srv = null;

  afterEach(async () => {
    if (srv) {
      await srv.stop();
      srv = null;
    }
  });

  it('sirve interfaz móvil, genera códigos QR y valida comandos con PIN', async () => {
    const received = [];
    const testPort = 43551;
    srv = new RemoteServer({
      onCommand: (cmd) => received.push(cmd),
    });

    const status = await srv.start({ port: testPort, pin: '4321' });
    expect(status.running).toBe(true);
    expect(status.pinRequired).toBe(true);
    expect(status.qrRemoteSvg).toContain('<svg');
    expect(status.qrStageSvg).toContain('<svg');

    // 1) Interfaz móvil HTML
    const htmlResp = await fetch(`http://127.0.0.1:${testPort}/`);
    expect(htmlResp.status).toBe(200);
    const html = await htmlResp.text();
    expect(html).toContain('Vision ICLVD');

    // 2) Estado JSON actualizado
    srv.updateState({ titulo: 'Sublime Gracia', texto: '[G]Sublime gracia del Señor' });
    const stateResp = await fetch(`http://127.0.0.1:${testPort}/api/state`);
    const stateJson = await stateResp.json();
    expect(stateJson.titulo).toBe('Sublime Gracia');

    // 3) Comando sin PIN debe rechazarse con 401
    const unauth = await fetch(`http://127.0.0.1:${testPort}/api/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'next' }),
    });
    expect(unauth.status).toBe(401);

    // 4) Comando con PIN correcto debe ejecutarse
    const auth = await fetch(`http://127.0.0.1:${testPort}/api/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-ICLVD-Pin': '4321' },
      body: JSON.stringify({ action: 'next' }),
    });
    expect(auth.status).toBe(200);
    expect(received).toEqual([{ action: 'next', payload: null }]);
  });

  it('sirve el Portal del Pastor (/pastor), consultas de mensajes/Biblia y agregar a Lista de Culto', async () => {
    const received = [];
    const testPort = 43552;
    srv = new RemoteServer({
      onCommand: (cmd) => received.push(cmd),
      queryMensajes: async (op, payload) => {
        if (op === 'buscar') return [{ id: 1, codigo: '47-0412', titulo: 'Fe Es La Sustancia', snippet: `[[${payload}]]` }];
        return [{ id: 1, codigo: '47-0412', titulo: 'Fe Es La Sustancia' }];
      },
      queryBible: async (op) => {
        if (op === 'books') return [{ book: 'Juan', chapters: 21 }];
        return [];
      },
    });

    const status = await srv.start({ port: testPort, pin: '' });
    expect(status.qrPastorSvg).toContain('<svg');
    expect(status.pastorUrl).toContain('/pastor');

    const pastorResp = await fetch(`http://127.0.0.1:${testPort}/pastor`);
    expect(pastorResp.status).toBe(200);
    expect(await pastorResp.text()).toContain('Portal del Pastor');

    const msgResp = await fetch(`http://127.0.0.1:${testPort}/api/mensajes/search?q=fe`);
    const msgJson = await msgResp.json();
    expect(msgJson.items.length).toBe(1);

    const bibleResp = await fetch(`http://127.0.0.1:${testPort}/api/biblia/books`);
    const bibleJson = await bibleResp.json();
    expect(bibleJson.books[0].book).toBe('Juan');

    const addResp = await fetch(`http://127.0.0.1:${testPort}/api/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add-to-setlist', payload: { tipo: 'biblia', titulo: 'Juan 3:16' } }),
    });
    expect(addResp.status).toBe(200);
    expect(received[0].action).toBe('add-to-setlist');
  });
});
