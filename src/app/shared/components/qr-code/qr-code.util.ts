import { encode } from 'uqr';
import { downloadBlob } from '../../utils/download-blob';

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';

export interface QrRenderOptions {
  errorCorrection?: QrErrorCorrection;
  /** Width and height of the image in pixels. */
  size?: number;
  foreground?: string;
  background?: string;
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

const DEFAULTS: Required<QrRenderOptions> = {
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
  const { errorCorrection, size, foreground, background } = { ...DEFAULTS, ...options };
  const symbol = buildQrSymbol(value, errorCorrection);
  if (symbol === null) {
    return null;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 0 ${symbol.size} ${symbol.size}" shape-rendering="crispEdges">` +
    `<rect width="100%" height="100%" fill="${escapeAttribute(background)}"/>` +
    `<path d="${symbol.path}" fill="${escapeAttribute(foreground)}"/></svg>`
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
 * Downloads the symbol as a PNG file. Every module gets a whole number of pixels to keep the edges sharp, so
 * the image can be slightly larger than the requested size. False when there is nothing to draw or the browser
 * offers no canvas.
 */
export async function downloadQrPng(
  value: string,
  options: QrRenderOptions = {},
  filename = 'qr-code.png',
): Promise<boolean> {
  const { errorCorrection, size, foreground, background } = { ...DEFAULTS, ...options };
  const symbol = buildQrSymbol(value, errorCorrection);
  if (symbol === null) {
    return false;
  }

  const scale = Math.max(1, Math.ceil(size / symbol.size));
  const canvas = document.createElement('canvas');
  canvas.width = symbol.size * scale;
  canvas.height = symbol.size * scale;
  const context = canvas.getContext('2d');
  if (context === null) {
    return false;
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

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (blob === null) {
    return false;
  }
  downloadBlob(blob, filename);
  return true;
}
