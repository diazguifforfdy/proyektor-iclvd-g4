// Novedades integradas en la app ("Qué hay de nuevo") y parser seguro de Release Notes de GitHub.

export const CURRENT_RELEASE_INFO = {
  version: '1.4.0',
  titulo: 'Vision ICLVD v1.4.0',
  subtitulo: 'Nuevo Ícono Minimalista, Ambientes en Multimedia, Guía Interactiva de Primer Uso, Fondos Online Mejorados y Soporte Mac/Linux',
  puedesHacer: [
    'Usar los Ambientes Dinámicos (Aurora Esmeralda, Noche Profunda, Azul Celestial, Ámbar Cálido y Vino Suave) directamente desde la pestaña Multimedia con vista previa animada en vivo.',
    'Alternar al instante entre imágenes, videos, fondos sólidos y ambientes dinámicos sin bloqueos, además del nuevo botón «Quitar Fondo» para volver a pantalla negra limpia con un clic.',
    'Recorrer la nueva Guía Intuitiva de Primer Uso (también disponible siempre desde el botón ? en la barra izquierda o en Ajustes → Acerca de) con pasos claros y tips de oro para el domingo.',
    'Explorar la sección ampliada de «Más Información · Origen y Propósito Ministerial» en Acerca de, junto al acceso directo a la Comunidad Oficial de Vision ICLVD en WhatsApp y los Mini Cursos.',
    'Buscar fondos panorámicos HD en línea escribiendo en español o inglés con motor resiliente (Openverse + Wikimedia Commons + NASA).',
  ],
  correcciones: [
    'Corregido el fallo en el que al activar un Ambiente Dinámico después de poner una imagen fija, la imagen seguía cubriendo la pantalla.',
    'Corregido el ícono de imagen rota en el Proyector / Mini PiP al proyectar archivos cuyos nombres contenían paréntesis como "(2)" o "(3)".',
    'Rediseñado el ícono oficial de Vision ICLVD en formato minimalista con fondo transparente, integrado de forma limpia en la barra lateral, barra de tareas y accesos directos.',
    'Corregido el buscador de Fondos Online cuando una consulta específica no devolvía resultados.',
  ],
  tenEnCuenta: [
    'Disponible desde esta versión con instaladores oficiales para Windows (.exe), macOS (.dmg para Apple Silicon e Intel) y Linux (.AppImage).',
    'Proyección, Biblia RVR1960, Himnarios y los 1.396 Mensajes funcionan 100% sin Internet; el Control Remoto, Atril y Portal del Pastor funcionan por WiFi local.',
    'Únete a nuestra Comunidad Oficial en WhatsApp desde Ajustes → Acerca de para recibir mini cursos, soporte y proponer nuevas funciones.',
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
