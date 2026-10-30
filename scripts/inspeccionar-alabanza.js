// Inspecciona canciones en busca de caracteres especiales/invisibles que puedan
// romper la normalización (espacios no rompibles, comillas tipográficas, tildes
// invertidas, saltos de línea irregulares).
//
// Uso:
//   node scripts/inspeccionar-alabanza.js              # escanea todo el catálogo
//   node scripts/inspeccionar-alabanza.js "mi canción" # busca por título

const fs = require('fs');
const path = require('path');

const JSON_PATH = path.join(__dirname, '..', 'src', 'data', 'canciones.json');

const ESPECIALES = [
  { nombre: 'espacio no rompible U+00A0', re: /\u00a0/g },
  { nombre: 'espacio estrecho U+202F', re: /\u202f/g },
  { nombre: 'espacio ideográfico U+3000', re: /\u3000/g },
  { nombre: 'espacio ancho U+2000-200A', re: /[\u2000-\u200a]/g },
  { nombre: 'zero-width space U+200B', re: /\u200b/g },
  { nombre: 'BOM U+FEFF', re: /\ufeff/g },
  { nombre: 'comilla inglesa simple U+2018/2019', re: /[\u2018\u2019]/g },
  { nombre: 'comilla inglesa doble U+201C/201D', re: /[\u201c\u201d]/g },
  { nombre: 'comillas latinas U+00AB/00BB', re: /[\u00ab\u00bb]/g },
  { nombre: 'tildes invertidas U+00BF/00A1', re: /[\u00bf\u00a1]/g },
  { nombre: 'retorno de carro sin LF (\\r)', re: /\r(?!\n)/g },
];

function tituloDe(s) {
  return s.titulo || s.ti || '(sin título)';
}

function letraDe(s) {
  if (Array.isArray(s.estrofas)) {
    return s.estrofas
      .map((e) => (typeof e === 'string' ? e : (e && (e.texto || e.letra || e.titulo)) || ''))
      .join('\n');
  }
  return s.letra || s.le || s.texto || '';
}

function detectar(texto) {
  const hallados = [];
  for (const e of ESPECIALES) {
    const m = String(texto || '').match(e.re);
    if (m) hallados.push(`${e.nombre} (x${m.length})`);
  }
  return hallados;
}

function main() {
  const busqueda = process.argv[2] || '';
  const data = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  console.log('Total canciones en', JSON_PATH, ':', data.length, '\n');

  // Modo búsqueda puntual por título
  if (busqueda) {
    const coincidencias = data.filter((s) =>
      String(tituloDe(s)).toLowerCase().includes(busqueda.toLowerCase())
    );
    console.log(`Buscando "${busqueda}" → ${coincidencias.length} coincidencia(s)`);
    for (const s of coincidencias) {
      const letra = letraDe(s);
      console.log('\n────────────────────────────────────────');
      console.log('Título:', tituloDe(s));
      console.log('Autor:', s.autor || '(sin autor)');
      console.log('Tono:', s.tono || '(sin tono)', '| Estilo:', s.estilo || s.categoria || '(sin estilo)');
      console.log('Himnarios:', (s._himnarios || [s._songbook]).join(', '));
      console.log('Claves del objeto:', Object.keys(s).join(', '));
      console.log('Formato de letra:', Array.isArray(s.estrofas) ? `estrofas[${s.estrofas.length}]` : (s.letra ? 'letra' : (s.le ? 'le' : (s.texto ? 'texto' : '?'))));
      console.log('Letra (primeros 160):', JSON.stringify(letra.slice(0, 160)));
      const hallados = detectar(`${tituloDe(s)}\n${letra}`);
      console.log('Caracteres especiales:', hallados.length ? hallados.join('; ') : '(ninguno)');
    }
    return;
  }

  // Modo escaneo completo
  let conEspeciales = 0;
  const muestras = [];
  for (const s of data) {
    const texto = `${tituloDe(s)}\n${letraDe(s)}`;
    const hallados = detectar(texto);
    if (hallados.length) {
      conEspeciales++;
      if (muestras.length < 50) muestras.push({ titulo: tituloDe(s), himnario: s._songbook, hallados });
    }
  }

  console.log('Canciones con caracteres especiales:', conEspeciales, 'de', data.length, '\n');
  for (const m of muestras) {
    console.log(`• ${m.titulo} (${m.himnario}) → ${m.hallados.join('; ')}`);
  }
}

main();
