// Novedades integradas en la app ("Qué hay de nuevo") y parser seguro de Release Notes de GitHub.

export const CURRENT_RELEASE_INFO = {
  version: '1.5.0',
  titulo: 'Vision ICLVD v1.5.0',
  subtitulo: 'Folletos Únicos (50 en 50), Ajustes Verticales, Chat Interno WiFi, YouTube/WhatsApp, Mapas Bíblicos, Estudio y Modo Automático',
  puedesHacer: [
    'Navegar los 1.183 folletos 100% únicos (213 duplicados eliminados) con paginación instantánea de 50 en 50.',
    'Usar el nuevo Panel Vertical de Ajustes que se despliega suavemente a un lado sin tapar tus alabanzas y se oculta al hacer clic afuera.',
    'Chatear en privado por WiFi local (Intercom en Alertas & Notas, Atril de Músicos y Portal del Pastor) con avisos por área que jamás interrumpen la pantalla pública.',
    'Importar letras de alabanzas pegando un link de YouTube o limpiando mensajes de WhatsApp en un clic desde el editor de canciones.',
    'Explorar Mapas Bíblicos, Tabernáculo, Viajes de Pablo y escenas históricas libres de derechos en Fondos Online, además de nuevas fuentes y animaciones de texto.',
    'Abrir «Estudio ↔ Folletos» en la Biblia para ver automáticamente en qué folletos se cita un pasaje y armar el bosquejo pastoral para el culto.',
    'Activar Copiloto, Auto Biblia o Auto Culto en el Asistente de Audio para detectar alabanzas cantadas en vivo, avanzar estrofas y proyectar citas bíblicas.',
    'Usar los Ambientes Dinámicos directo desde Multimedia, el botón «Quitar Fondo», la Guía Interactiva de Primer Uso y el nuevo ícono minimalista transparente.',
  ],
  correcciones: [
    'Eliminados 213 folletos duplicados entre fuentes y códigos truncados, reduciendo además 37 MB el tamaño de la base de datos.',
    'Corregido el conflicto donde seleccionar un Ambiente Dinámico después de una imagen fija no quitaba la imagen.',
    'Corregido el ícono de imagen rota en Proyector / Mini PiP al abrir archivos con paréntesis como "(2)".',
    'Mejorado el buscador de Fondos Online con soporte en español/inglés y cascada Openverse + Wikimedia + NASA.',
  ],
  tenEnCuenta: [
    'Instaladores oficiales disponibles para Windows (.exe), macOS Apple Silicon e Intel (.dmg) y Linux (.AppImage).',
    'Chat Interno WiFi, Control Remoto, Atril y Portal del Pastor funcionan 100% en red WiFi local sin necesidad de Internet.',
    'Únete a nuestra Comunidad Oficial en WhatsApp desde Ajustes → Acerca de para recibir mini cursos y soporte.',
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
