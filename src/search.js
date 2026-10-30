import Fuse from 'fuse.js';

let fuseSongs = null;

export function buildSongsIndex(songs) {
  const options = {
    keys: [
      { name: 'titulo', weight: 0.7 },
      { name: 'autor', weight: 0.3 },
      { name: 'categoria', weight: 0.4 },
      { name: 'estrofas', weight: 0.2 }
    ],
    includeScore: true,
    threshold: 0.3,
    ignoreLocation: true,
    useExtendedSearch: true,
  };

  // Normalize estrofas into a single searchable field
  const prepared = (songs || []).map(s => ({
    ...s,
    estrofas: (s.estrofas || []).map(e => e.texto).join(' ')
  }));

  fuseSongs = new Fuse(prepared, options);
}

export function suggestSongs(query, limit = 6) {
  if (!fuseSongs || !query) return [];
  const res = fuseSongs.search(query, { limit });
  return res.map(r => r.item);
}

export default {
  buildSongsIndex,
  suggestSongs,
};
