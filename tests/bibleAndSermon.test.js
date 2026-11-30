import { describe, it, expect } from 'vitest';
import { buildBibleIndex, suggestBible } from '../src/searchBible';
import { getEnglishBookName, normalizeEnglishBible } from '../src/modules/biblia/bilingualBible';
import { detectBibleReferences, extractSermonTopics } from '../src/modules/asistente/sermonDetector';

const SAMPLE_BIBLE = [
  {
    book: 'Génesis',
    chapters: [
      {
        chapter: 1,
        verses: [
          'En el principio creó Dios los cielos y la tierra.',
          'Y la tierra estaba desordenada y vacía.',
        ],
      },
    ],
  },
  {
    book: 'Juan',
    chapters: [
      {
        chapter: 3,
        verses: Array.from({ length: 16 }, (_, i) =>
          i === 15
            ? 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito.'
            : `Versículo ${i + 1}`
        ),
      },
    ],
  },
];

describe('Búsqueda Bíblica Optimizada, Bilingüe y Detector de Sermón', () => {
  it('busca versículos sin acentos y multi-término de forma instantánea', () => {
    buildBibleIndex(SAMPLE_BIBLE);
    const res1 = suggestBible('principio creo dios');
    expect(res1.length).toBe(1);
    expect(res1[0].libro).toBe('Génesis');
    expect(res1[0].capitulo).toBe(1);
    expect(res1[0].numero).toBe(1);

    const res2 = suggestBible('hijo unigenito mundo');
    expect(res2.length).toBe(1);
    expect(res2[0].libro).toBe('Juan');
    expect(res2[0].numero).toBe(16);
  });

  it('mapea libros ES->EN y normaliza formatos JSON de Biblia en inglés', () => {
    expect(getEnglishBookName('Génesis')).toBe('Genesis');
    expect(getEnglishBookName('Apocalipsis')).toBe('Revelation');
    const normalized = normalizeEnglishBible({
      Genesis: { '1': { '1': 'In the beginning God created the heaven and the earth.' } },
    });
    expect(normalized.Genesis[1][0]).toContain('In the beginning');
  });

  it('detecta citas bíblicas habladas en español con números en palabras', () => {
    const refs = detectBibleReferences('Abramos en San Juan capítulo tres versículo dieciséis hermanos', SAMPLE_BIBLE);
    expect(refs.length).toBe(1);
    expect(refs[0].ref).toBe('Juan 3:16');
    expect(refs[0].confidence).toBe('exacta');

    const topics = extractSermonTopics('La esperanza de la redención eterna trae esperanza y consuelo');
    expect(topics.keywords[0]).toBe('esperanza');
  });
});
