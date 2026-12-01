import { describe, it, expect } from 'vitest';
import { detectSungSong, detectActiveStanzaIndex } from '../src/modules/asistente/autoFollowEngine';
import { cleanWhatsAppLyrics } from '../src/components/operator/SongEditorModal';
import { deduplicarMensajes } from '../scripts/crear-db-mensajes';

describe('Fase A-D: Auto-Follow, WhatsApp Cleaner y Deduplicación de Folletos', () => {
  it('detecta la alabanza cantada en vivo por frases recientes', () => {
    const songs = [
      { titulo: '1. Santo, Santo, Santo', estrofas: ['Santo santo santo Señor omnipotente', 'Siempre el labio mío loores te dará'] },
      { titulo: '2. Sublime Gracia', estrofas: ['Sublime gracia del Señor que a un infeliz salvó', 'Fui ciego mas hoy miro yo'] },
    ];
    const matches = detectSungSong('cantemos juntos sublime gracia del señor que a un infeliz salvo', songs);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].song.titulo).toContain('Sublime Gracia');
    expect(matches[0].confidence).toBeGreaterThanOrEqual(50);
  });

  it('detecta la estrofa activa sin saltos erróneos', () => {
    const stanzas = [
      'Sublime gracia del Señor que a un infeliz salvó',
      'Fui ciego mas hoy miro yo perdido y Él me halló',
      'Su gracia me enseñó a temer mis dudas ahuyentó',
    ];
    const res = detectActiveStanzaIndex('fui ciego mas hoy miro yo perdido y el me hallo', stanzas, 0);
    expect(res).not.toBeNull();
    expect(res.index).toBe(1);
  });

  it('limpia encabezados de WhatsApp, emojis y asteriscos preservando estrofas', () => {
    const raw = '[19:32, 1/12/2026] Hno. Luis: 🎵 *Santo, Santo, Santo* 🎵\nSeñor Omnipotente\n\n\n[19:33, 1/12/2026] Hno. Luis: _Siempre el labio mío_\nLoores te dará';
    const cleaned = cleanWhatsAppLyrics(raw);
    expect(cleaned).not.toContain('19:32');
    expect(cleaned).not.toContain('Hno. Luis');
    expect(cleaned).not.toContain('*');
    expect(cleaned).toContain('Santo, Santo, Santo');
    expect(cleaned).toContain('Loores te dará');
  });

  it('deduplica folletos repetidos del mismo día conservando sermones distintos de la misma fecha', () => {
    const sample = [
      { codigo: '57-0811', titulo: 'Expectaciones Y Guianza Del', fecha: '1957-08-11', fuente: 'Messagehub', parrafos: ['Gracias pueden tomar asiento es un privilegio estar esta noche en esta fina audiencia'] },
      { codigo: '57-0811E', titulo: 'Expectaciones Y Guianza Del Espíritu', fecha: '1957-08-11', fuente: 'La Voz de Dios', parrafos: ['Gracias pueden tomar asiento es un privilegio estar esta noche en esta fina audiencia'] },
      { codigo: '57-0811A', titulo: 'El Don Más Grande En La Biblia', fecha: '1957-08-11', fuente: 'Messagehub', parrafos: ['Oremos ahora mismo Padre celestial te damos gracias por este hermoso domingo'] },
    ];
    const { unicos, eliminados } = deduplicarMensajes(sample);
    expect(eliminados).toBe(1);
    expect(unicos.length).toBe(2);
    expect(unicos.some((m) => m.codigo === '57-0811E')).toBe(true);
    expect(unicos.some((m) => m.codigo === '57-0811A')).toBe(true);
  });
});
