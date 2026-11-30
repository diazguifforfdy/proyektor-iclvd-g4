import { describe, it, expect } from 'vitest';
import { parseReleaseNotes, CURRENT_RELEASE_INFO } from '../src/data/whatsNew';

describe('Parser de Release Notes y Novedades', () => {
  it('parsea encabezados Markdown y viñetas correctamente', () => {
    const md = `
## ✨ Nuevas funciones
- **Control Remoto WiFi:** Conecta celular o tablet.
- **Acordes:** Soporte ChordPro.

### 🔧 Correcciones
- Auto-fit corregido en proyector.
    `;
    const sections = parseReleaseNotes(md);
    expect(sections.length).toBe(2);
    expect(sections[0].title).toContain('Nuevas funciones');
    expect(sections[0].items.length).toBe(2);
    expect(sections[0].items[0]).toBe('Control Remoto WiFi: Conecta celular o tablet.');
    expect(sections[1].items[0]).toBe('Auto-fit corregido en proyector.');
  });

  it('limpia HTML seguro si electron-updater devuelve notas en HTML', () => {
    const html = '<h3>Cambios</h3><ul><li><b>Nuevo:</b> Aviso automático</li></ul>';
    const sections = parseReleaseNotes(html);
    expect(sections.length).toBe(1);
    expect(sections[0].title).toBe('Cambios');
    expect(sections[0].items[0]).toBe('Nuevo: Aviso automático');
  });

  it('incluye estructura completa en CURRENT_RELEASE_INFO', () => {
    expect(CURRENT_RELEASE_INFO.puedesHacer.length).toBeGreaterThan(3);
    expect(CURRENT_RELEASE_INFO.tenEnCuenta.length).toBeGreaterThan(1);
  });
});
