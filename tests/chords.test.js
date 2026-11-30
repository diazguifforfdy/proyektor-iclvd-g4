import { describe, it, expect } from 'vitest';
import {
  hasChords,
  stripChords,
  transposeChord,
  transposeText,
  parseChordLine,
  shortSectionCode,
  isChordOnlyLine,
  convertTwoLineChordsToChordPro,
  getDiatonicChordsForKey,
} from '../src/utils/chords';

describe('Utilidades de Acordes (ChordPro + Transpositor)', () => {
  it('detecta y limpia acordes para proyección limpia al público', () => {
    const raw = '[G]Dejé atrás lo que [C]fui\n[Am7]Tu gracia me encon[D/F#]tró';
    expect(hasChords(raw)).toBe(true);
    expect(stripChords(raw)).toBe('Dejé atrás lo que fui\nTu gracia me encontró');
    expect(hasChords('Solo letra sin acordes')).toBe(false);
  });

  it('transpone acordes simples, menores y con bajo (slash chords)', () => {
    expect(transposeChord('G', 2, 'en')).toBe('A');
    expect(transposeChord('C', -1, 'en')).toBe('B');
    expect(transposeChord('Am7', 2, 'en')).toBe('Bm7');
    expect(transposeChord('D/F#', 2, 'en')).toBe('E/G#');
    expect(transposeChord('G', 0, 'es')).toBe('Sol');
    expect(transposeChord('Sol', 2, 'en')).toBe('A');
  });

  it('transpone textos completos conservando la letra', () => {
    const res = transposeText('[G]Santo es el [C]Señor', 2, 'en');
    expect(res).toBe('[A]Santo es el [D]Señor');
  });

  it('parsea línea con acordes alineados por segmento', () => {
    const segs = parseChordLine('[G]Dejé atrás lo que [C]fui', 0, 'en');
    expect(segs).toEqual([
      { chord: 'G', lyric: 'Dejé atrás lo que ' },
      { chord: 'C', lyric: 'fui' },
    ]);
  });

  it('genera códigos cortos de sección para navegación rápida', () => {
    expect(shortSectionCode('ESTROFA 1', 0)).toBe('V1');
    expect(shortSectionCode('CORO', 1)).toBe('C');
    expect(shortSectionCode('PRE-CORO', 2)).toBe('PC');
    expect(shortSectionCode('PUENTE', 3)).toBe('B');
  });

  it('convierte acordes pegados en 2 líneas al formato ChordPro automáticamente', () => {
    expect(isChordOnlyLine('G       C        D/F#')).toBe(true);
    expect(isChordOnlyLine('Santo, Santo, Santo')).toBe(false);
    expect(isChordOnlyLine('CORO:')).toBe(false);

    const twoLine = 'G      C      D\nSanto, Santo, Señor';
    const converted = convertTwoLineChordsToChordPro(twoLine);
    expect(converted).toBe('[G]Santo, [C]Santo, [D]Señor');
    expect(stripChords(converted)).toBe('Santo, Santo, Señor');
  });

  it('devuelve acordes diatónicos coherentes para una tonalidad dada', () => {
    const gChords = getDiatonicChordsForKey('G', 'en');
    expect(gChords).toContain('G');
    expect(gChords).toContain('C');
    expect(gChords).toContain('D');
    expect(gChords).toContain('Em');
    expect(gChords).toContain('D/F#');
  });
});
