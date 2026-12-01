import { describe, it, expect } from 'vitest';
import { isVideoUrl, parseFondo, evaluateImageQuality, encodeMediaFilename } from '../src/utils/mediaUtils';

describe('Utilidades Multimedia (Smart Blur, Cover 16:9 y Videos en Bucle)', () => {
  it('detecta archivos y URLs de video correctamente', () => {
    expect(isVideoUrl('iclvd-img://local/worship-loop.mp4')).toBe(true);
    expect(isVideoUrl('fondo.WEBM')).toBe(true);
    expect(isVideoUrl('foto-paisaje.jpg')).toBe(false);
  });

  it('parsea fondos sólidos, imágenes con velo oscuro, videos solos y nombres con paréntesis', () => {
    const solid = parseFondo('#05090b');
    expect(solid.kind).toBe('solid');
    expect(solid.mediaUrl).toBeNull();

    const imgBg = parseFondo("linear-gradient(rgba(0, 0, 0, 0.55), rgba(0, 0, 0, 0.55)), url('iclvd-img://local/cielo.jpg')");
    expect(imgBg.kind).toBe('image');
    expect(imgBg.hasDarkVeil).toBe(true);
    expect(imgBg.mediaUrl).toBe('iclvd-img://local/cielo.jpg');

    const imgWithParens = parseFondo("url('iclvd-img://local/JUSTIFICACION%20(2).jpg')");
    expect(imgWithParens.kind).toBe('image');
    expect(imgWithParens.mediaUrl).toBe('iclvd-img://local/JUSTIFICACION%20(2).jpg');

    const encoded = encodeMediaFilename('JUSTIFICACION (2).jpg');
    expect(encoded).not.toContain('(');
    expect(encoded).not.toContain(')');
    expect(decodeURIComponent(encoded)).toBe('JUSTIFICACION (2).jpg');

    const vidOnly = parseFondo("url('iclvd-img://local/luces.mp4')");
    expect(vidOnly.kind).toBe('video');
    expect(vidOnly.hasDarkVeil).toBe(false);
  });

  it('clasifica resolución HD vs baja/vertical recomendando Smart Blur automáticamente', () => {
    const hd = evaluateImageQuality(1920, 1080);
    expect(hd.tier).toBe('hd');
    expect(hd.needsSmartBlur).toBe(false);
    expect(hd.recommendedMode).toBe('cover');

    const small = evaluateImageQuality(400, 300);
    expect(small.tier).toBe('low');
    expect(small.needsSmartBlur).toBe(true);
    expect(small.recommendedMode).toBe('smart-blur');

    const vertical = evaluateImageQuality(1080, 1920);
    expect(vertical.aspectLabel).toBe('Vertical');
    expect(vertical.needsSmartBlur).toBe(true);
  });
});
