import { encode } from 'uqr';
import { downloadBlob } from '../../utils/download-blob';

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';

export interface QrRenderOptions {
  errorCorrection?: QrErrorCorrection;
  /** Width and height of the image in pixels. */
  size?: number;
  foreground?: string;
  background?: string;
  /** A picture for the middle of the symbol, as a data address. Use it with error correction H. */
  logo?: string | null;
}

export interface QrSymbol {
  /** The SVG path of the dark modules, one unit square each. */
  path: string;
  /** The modules including the quiet zone, row by row; true is dark. */
  modules: readonly (readonly boolean[])[];
  /** The number of modules per side, quiet zone included. */
  size: number;
}

/** The light margin a reader needs around the symbol, in modules. */
export const QR_QUIET_ZONE = 4;

/** The share of the symbol side a logo covers; level H recovers far more than the area it hides. */
const QR_LOGO_SHARE = 0.22;

/** Where a centred logo goes, in modules; a light margin of half a module surrounds it. */
export function qrLogoBox(size: number): { start: number; side: number } {
  const side = (size - 2 * QR_QUIET_ZONE) * QR_LOGO_SHARE;
  return { start: (size - side) / 2, side };
}

const DEFAULTS: Required<Omit<QrRenderOptions, 'logo'>> = {
  errorCorrection: 'M',
  size: 220,
  foreground: '#000000',
  background: '#ffffff',
};

/**
 * Encodes a text as a QR symbol in the browser. Returns null for an empty text and throws when the text does
 * not fit in the largest symbol of the chosen error-correction level.
 */
export function buildQrSymbol(
  value: string,
  errorCorrection: QrErrorCorrection = DEFAULTS.errorCorrection,
): QrSymbol | null {
  if (value === '') {
    return null;
  }
  const { data } = encode(value, { ecc: errorCorrection, border: QR_QUIET_ZONE });
  let path = '';
  data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) {
        path += `M${x} ${y}h1v1h-1z`;
      }
    });
  });
  return { path, modules: data, size: data.length };
}

const escapeAttribute = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** A standalone SVG document of the symbol, or null for an empty text. */
export function buildQrSvg(value: string, options: QrRenderOptions = {}): string | null {
  const { errorCorrection, size, foreground, background, logo } = { ...DEFAULTS, ...options };
  const symbol = buildQrSymbol(value, errorCorrection);
  if (symbol === null) {
    return null;
  }
  let picture = '';
  if (logo) {
    const { start, side } = qrLogoBox(symbol.size);
    picture =
      `<rect x="${start - 0.5}" y="${start - 0.5}" width="${side + 1}" height="${side + 1}" ` +
      `fill="${escapeAttribute(background)}"/>` +
      `<image x="${start}" y="${start}" width="${side}" height="${side}" href="${escapeAttribute(logo)}"/>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 0 ${symbol.size} ${symbol.size}" shape-rendering="crispEdges">` +
    `<rect width="100%" height="100%" fill="${escapeAttribute(background)}"/>` +
    `<path d="${symbol.path}" fill="${escapeAttribute(foreground)}"/>${picture}</svg>`
  );
}

/** Downloads the symbol as an SVG file; false when there is nothing to encode. */
export function downloadQrSvg(
  value: string,
  options: QrRenderOptions = {},
  filename = 'qr-code.svg',
): boolean {
  const svg = buildQrSvg(value, options);
  if (svg === null) {
    return false;
  }
  downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), filename);
  return true;
}

/**
 * Draws the symbol as a PNG picture. Every module gets a whole number of pixels to keep the edges sharp, so the
 * image can be slightly larger than the requested size. Null when there is nothing to draw, the browser offers no
 * canvas or the logo cannot be read.
 */
export async function renderQrPng(
  value: string,
  options: QrRenderOptions = {},
): Promise<Blob | null> {
  const { errorCorrection, size, foreground, background, logo } = { ...DEFAULTS, ...options };
  const symbol = buildQrSymbol(value, errorCorrection);
  if (symbol === null) {
    return null;
  }

  const scale = Math.max(1, Math.ceil(size / symbol.size));
  const canvas = document.createElement('canvas');
  canvas.width = symbol.size * scale;
  canvas.height = symbol.size * scale;
  const context = canvas.getContext('2d');
  if (context === null) {
    return null;
  }
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = foreground;
  symbol.modules.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) {
        context.fillRect(x * scale, y * scale, scale, scale);
      }
    });
  });

  if (logo && !(await drawLogo(context, logo, symbol.size, scale, background))) {
    return null;
  }

  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
}

async function drawLogo(
  context: CanvasRenderingContext2D,
  logo: string,
  modules: number,
  scale: number,
  background: string,
): Promise<boolean> {
  const image = new Image();
  image.src = logo;
  try {
    await image.decode();
  } catch {
    return false;
  }
  const { start, side } = qrLogoBox(modules);
  context.fillStyle = background;
  const margin = (start - 0.5) * scale;
  context.fillRect(margin, margin, (side + 1) * scale, (side + 1) * scale);
  // Contained in the square and centred, whatever its shape.
  const fit = (side * scale) / Math.max(image.width, image.height, 1);
  const width = image.width * fit;
  const height = image.height * fit;
  const centre = (modules * scale) / 2;
  context.drawImage(image, centre - width / 2, centre - height / 2, width, height);
  return true;
}

/** Downloads the symbol as a PNG file; false when it could not be drawn. */
export async function downloadQrPng(
  value: string,
  options: QrRenderOptions = {},
  filename = 'qr-code.png',
): Promise<boolean> {
  const blob = await renderQrPng(value, options);
  if (blob === null) {
    return false;
  }
  downloadBlob(blob, filename);
  return true;
}
