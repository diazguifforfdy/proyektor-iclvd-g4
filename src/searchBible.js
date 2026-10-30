import Fuse from 'fuse.js';

let fuseBible = null;

// bibliaArray: [{ book: 'Génesis', chapters: [{ chapter: 1, verses: ['En el principio...', ...] }, ...] }, ...]
export function buildBibleIndex(bibliaArray) {
  const items = [];
  (bibliaArray || []).forEach(book => {
    const bookName = book.book || book.nombre || '';
    (book.chapters || []).forEach(chap => {
      const chapNum = chap.chapter;
      (chap.verses || []).forEach((vText, idx) => {
        items.push({
          libro: bookName,
          capitulo: chapNum,
          numero: idx + 1,
          texto: vText
        });
      });
    });
  });

  const options = {
    keys: [
      { name: 'texto', weight: 0.9 },
      { name: 'libro', weight: 0.2 }
    ],
    includeScore: true,
    threshold: 0.4,
    ignoreLocation: true,
    useExtendedSearch: true,
  };

  fuseBible = new Fuse(items, options);
}

export function suggestBible(query, limit = 50) {
  if (!fuseBible || !query) return [];
  const res = fuseBible.search(query, { limit });
  return res.map(r => r.item);
}

export default {
  buildBibleIndex,
  suggestBible
};
