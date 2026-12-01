// Novedades integradas en la app ("Qué hay de nuevo") y parser seguro de Release Notes de GitHub.

export const CURRENT_RELEASE_INFO = {
  version: '1.6.0',
  titulo: 'Vision ICLVD v1.6.0',
  subtitulo: 'Multimedia Pro (Pixabay + YouTube + Papelera), Peticiones de Oración A4, Grabadora por Partes, Pre-Culto y Lower Thirds OBS',
  puedesHacer: [
    'Deslizar los 1.183 folletos únicos de forma continua (scroll infinito 50 en 50, igual que Alabanzas) con salto rápido por año.',
    'Explorar fotos HD y videos en bucle desde Pixabay, Wikimedia, Openverse y NASA eligiendo la carpeta destino, y reproducir enlaces de YouTube como Presentación (con audio) o Fondo Silenciado.',
    'Organizar tu galería con carpetas personalizadas (ahora con «General» y selector «Mover a carpeta» en cada tarjeta) y recuperar archivos desde la nueva Papelera de Reciclaje superior con opción de Vaciar Papelera.',
    'Gestionar Peticiones de Oración desde WhatsApp, Zoom o diáconos por WiFi local y generar con 1 clic un PDF tamaño A4 dividido en 4 tarjetas recortables (2×2) para entregar al pastor en el púlpito.',
    'Proyectar los 5 avisos oficiales del Tabernáculo (Síndicos, Directiva, Iglesia, Transmisión Internacional y Limpieza Semanal editable) con el nuevo cintillo Broadcast Glass oscuro y elegante.',
    'Grabar el culto completo en paralelo mientras divides partes (Alabanzas, Predicación, Oración) en audio Opus ligero listo para compartir por WhatsApp.',
    'Lanzar una Cuenta Regresiva Pre-Culto en el proyector y enviar subtítulos transparentes (Lower Thirds) a OBS Studio, ManyCam, vMix o Zoom mediante /stream-overlay.',
  ],
  correcciones: [
    'Corregidas las miniaturas rotas en Fondos Online (política CSP actualizada para imágenes HTTPS y videos).',
    'Corregido el enlace «Sitio Oficial» en Ajustes para abrir la nueva web oficial en Vercel (vision-iclvd.vercel.app).',
    'Corregida la creación y persistencia de carpetas personalizadas en Multimedia y eliminados todos los botones duplicados (Ajustes, Importar Medios, Fondos Online y Ambientes en Ajustes).',
    'Actualizada la cifra oficial del catálogo a 1.183 mensajes únicos (~178.000 párrafos) en la aplicación y la web.',
  ],
  tenEnCuenta: [
    'En Pixabay / Fondos puedes usar el catálogo gratis de inmediato y opcionalmente pegar tu API Key gratuita de pixabay.com para desbloquear millones de fotos y videos MP4.',
    'La salida transparente /stream-overlay se activa automáticamente junto con el Servidor WiFi local.',
    'Instaladores oficiales disponibles para Windows (.exe), macOS Apple Silicon e Intel (.dmg) y Linux (.AppImage).',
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
