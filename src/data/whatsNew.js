// Novedades integradas en la app ("Qué hay de nuevo") y parser seguro de Release Notes de GitHub.

export const CURRENT_RELEASE_INFO = {
  version: '1.2.1',
  titulo: 'Vision ICLVD v1.2.1',
  subtitulo: 'Notificaciones automáticas, Mensajes integrados, Control Remoto WiFi y Atril con Acordes',
  puedesHacer: [
    'Recibir avisos automáticos cuando haya una nueva versión, con el detalle exacto de las mejoras (sin tener que buscar manualmente).',
    'Buscar y proyectar entre los 654 mensajes y 124.593 párrafos con búsqueda instantánea FTS5 ya integrada en el instalador.',
    'Conectar celulares o tablets por WiFi local escaneando un Código QR para controlar diapositivas, Blackout y avisos sin instalar ninguna app.',
    'Usar el Atril de Músicos con acordes ChordPro ([G], [Am7]) y transpositor en vivo (-1 / +1, C D E o Do Re Mi) mientras el público ve solo la letra limpia.',
    'Armar el Plan de Servicio con horarios automáticos, responsables y Temporizador de Escenario sincronizado a los móviles.',
    'Ajustar interlineado, desenfoque de sombra, relación de aspecto (16:9 / 4:3), guías de Área Segura y modo Mini PiP sin tapar tu panel.',
  ],
  correcciones: [
    'Corregido el algoritmo Auto-Fit del proyector: el texto ya no se corta ni se sale por la parte inferior.',
    'Corregida la ausencia de mensajes.db en instalaciones nuevas de Windows (ahora se genera y empaqueta automáticamente).',
    'Búsqueda bíblica optimizada para evitar congelamientos al iniciar la aplicación.',
  ],
  tenEnCuenta: [
    'Proyección, Biblia RVR1960, Himnarios y Mensajes funcionan 100% sin Internet.',
    'El Control Remoto y el Atril de Músicos requieren únicamente que el celular/tablet y la PC estén en la misma red WiFi (no requieren Internet).',
    'Las notificaciones de nuevas versiones solo requieren conexión a Internet para consultar GitHub Releases; nunca interrumpen ni reinician durante un culto.',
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
