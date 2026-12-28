/**
 * Reads a picture and redraws it no larger than the box, so that the form only holds a small data address and the
 * file never leaves the page as it is. JPEG has no transparency, so it is painted on white. Null when the browser
 * cannot read the file.
 */
export async function readLogo(
  file: Blob,
  maxWidth: number,
  maxHeight: number,
  type: 'image/png' | 'image/jpeg',
): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (context === null) {
      return null;
    }
    if (type === 'image/jpeg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL(type, 0.85);
  } catch {
    return null;
  }
}

/** The picture types a logo can be picked from. */
export const LOGO_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

export const LOGO_MAX_FILE_BYTES = 5 * 1024 * 1024;
