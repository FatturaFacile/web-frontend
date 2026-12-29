/** The pictures of the PDF editor. Everything is redrawn on a canvas; nothing leaves the browser. */
import { readLogo } from '../read-logo';
import type { Box, FontFamily, TextStyle } from './editor-model';
import { BASELINE, LINE_HEIGHT } from './editor-model';
import type { LinePicture } from './pdf-lib-tools';

export const IMAGE_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
];
export const IMAGE_MAX_FILE_BYTES = 15 * 1024 * 1024;
const IMAGE_MAX_SIDE = 2400;
/** The space kept around the ink of a signature, in pixels. */
const INK_PADDING = 6;
/** The pixels per page unit of a line drawn as a picture. */
const LINE_RESOLUTION = 4;

export const CSS_FONTS: Record<FontFamily, string> = {
  sans: 'Helvetica, Arial, sans-serif',
  serif: "'Times New Roman', Times, serif",
  mono: "'Courier New', Courier, monospace",
};

export interface SizedImage {
  src: string;
  width: number;
  height: number;
}

async function measure(src: string): Promise<SizedImage> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return { src, width: image.naturalWidth, height: image.naturalHeight };
}

/** Reads a picture file, no larger than 2400 pixels, as PNG or JPEG. Null when it cannot be read. */
export async function readImage(file: File): Promise<SizedImage | null> {
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const src = await readLogo(file, IMAGE_MAX_SIDE, IMAGE_MAX_SIDE, type);
  return src === null ? null : measure(src);
}

/** The smallest box holding every pixel that is not transparent, or null when there is none. */
export function inkBounds(data: Uint8ClampedArray, width: number, height: number): Box | null {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] !== 0) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  if (right < 0) {
    return null;
  }
  const x = Math.max(0, left - INK_PADDING);
  const y = Math.max(0, top - INK_PADDING);
  return {
    x,
    y,
    width: Math.min(width, right + 1 + INK_PADDING) - x,
    height: Math.min(height, bottom + 1 + INK_PADDING) - y,
  };
}

/** Cuts a drawn signature to its ink. Null when nothing was drawn. */
export async function cropSignature(source: string): Promise<SizedImage | null> {
  const image = new Image();
  image.src = source;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (context === null) {
    return null;
  }
  context.drawImage(image, 0, 0);
  const bounds = inkBounds(
    context.getImageData(0, 0, canvas.width, canvas.height).data,
    canvas.width,
    canvas.height,
  );
  if (bounds === null) {
    return null;
  }
  const cut = document.createElement('canvas');
  cut.width = bounds.width;
  cut.height = bounds.height;
  cut.getContext('2d')?.drawImage(canvas, -bounds.x, -bounds.y);
  return { src: cut.toDataURL('image/png'), width: cut.width, height: cut.height };
}

/** Draws a line of text as a picture, for the characters the standard PDF fonts do not have. */
export function renderLine(line: string, style: TextStyle): LinePicture {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  const font = [
    style.italic ? 'italic' : '',
    style.bold ? 'bold' : '',
    `${style.size * LINE_RESOLUTION}px`,
    CSS_FONTS[style.family],
  ]
    .filter(Boolean)
    .join(' ');
  context.font = font;
  const width = Math.max(1, Math.ceil(context.measureText(line).width));
  const height = Math.ceil(style.size * LINE_HEIGHT * LINE_RESOLUTION);
  const baseline = style.size * BASELINE;
  // Setting the size clears the context, so the font is set again.
  canvas.width = width;
  canvas.height = height;
  context.font = font;
  context.fillStyle = style.color;
  context.fillText(line, 0, baseline * LINE_RESOLUTION);
  return {
    png: canvas.toDataURL('image/png'),
    width: width / LINE_RESOLUTION,
    height: height / LINE_RESOLUTION,
    baseline,
  };
}
