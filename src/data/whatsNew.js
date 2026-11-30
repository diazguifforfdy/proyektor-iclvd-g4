// Novedades integradas en la app ("Qué hay de nuevo") y parser seguro de Release Notes de GitHub.

export const CURRENT_RELEASE_INFO = {
  version: '1.3.0',
  titulo: 'Vision ICLVD v1.3.0',
  subtitulo: '+1.390 Mensajes, Smart Blur 16:9, Acordes con 1 Clic, Pantalla Completa Remota, Portal del Pastor y Resumen PDF',
  puedesHacer: [
    'Buscar en el catálogo ampliado de 1.396 mensajes y casi 220.000 párrafos con índice FTS5 compacto y ultra rápido.',
    'Usar la barra superior unificada en TODAS las secciones (incluyendo Mensajes y Plan): Proyector, WiFi, Ajustes, Reloj, Blackout y Resumen PDF siempre a mano.',
    'Proyectar cualquier imagen o video en bucle (.mp4, .webm, .mov) con ajuste Smart Blur Fill o Cubrir 16:9 (cero bordes negros en imágenes pequeñas o verticales), arrastrar y soltar archivos, fijar un fondo fijo para todo el culto y buscar fondos HD en línea con 1 clic.',
    'Colocar acordes en tus alabanzas haciendo clic directamente sobre cualquier palabra (sin barras espaciadoras) o pegar acordes en 2 líneas y pulsar "Auto-combinar 2 líneas".',
    'Abrir Pantalla Completa (Modo Atril / Monitor) en celulares y tablets con letra gigante, acordes opcionales y pantalla siempre encendida (Wake Lock).',
    'Conectar al Pastor por WiFi en el nuevo Portal del Pastor (/pastor con QR propio) para revisar los 1.396 mensajes y la Biblia desde su laptop/tablet y agregar citas directamente a la Lista de Culto en cabina.',
    'Generar automáticamente el Resumen del Culto (alabanzas, versículos, citas de mensajes y audio transcrito) y descargarlo en PDF o copiarlo formateado para WhatsApp.',
  ],
  correcciones: [
    'Corregida la proyección de imágenes pequeñas que aparecían centradas con bordes negros (nuevo motor de capas multimedia con Cover 16:9 y Smart Blur).',
    'Rediseñada la lista de alabanzas en tarjetas compactas de 2 líneas para que los títulos nunca se aprieten ni se encimen en ninguna pantalla.',
    'Eliminados los botones duplicados en Multimedia y organizadas las vistas rápidas (Todos, Favoritos, Videos, Sólidos y Fondos Online).',
  ],
  tenEnCuenta: [
    'Proyección, Biblia RVR1960, Himnarios y los 1.396 Mensajes funcionan 100% sin Internet.',
    'Control Remoto, Pantalla Completa Atril y Portal del Pastor funcionan por WiFi local sin necesidad de Internet.',
    'La búsqueda de Fondos Online y la comprobación de nuevas actualizaciones usan Internet cuando está disponible, y las imágenes descargadas quedan guardadas en tu PC para uso offline.',
  ],
};

// Limpia HTML básico (si electron-updater entrega HTML desde GitHub) y extrae secciones y viñetas seguras
export function parseReleaseNotes(rawNotes) {
  if (!rawNotes) return [];

  let text = '';
  if (Array.isArray(rawNotes)) {
    text = rawNotes
      .map((item) => (typeof item === 'string' ? item : (item?.note || '')))
      .filter(Boolean)
      .join('\n\n');
  } else {
    text = String(rawNotes);
  }

  // Convierte etiquetas HTML frecuentes a líneas de texto plano sin inyectar HTML crudo
  text = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|ul|ol)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<h[1-4][^>]*>/gi, '### ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sections = [];
  let current = { title: 'Novedades de esta versión', items: [] };

  for (const line of lines) {
    const heading = line.match(/^#{1,4}\s+(.+)$/);
    if (heading) {
      if (current.items.length > 0) sections.push(current);
      current = { title: heading[1].replace(/\*\*/g, '').trim(), items: [] };
      continue;
    }
    const bullet = line.replace(/^[-*•]\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1').trim();
    if (bullet) {
      current.items.push(bullet);
    }
  }
  if (current.items.length > 0) sections.push(current);

  return sections;
}
