/** Finds the lines of text of a page that can be rewritten, and the colours they are drawn with. */
import type { Box, FontFamily, Matrix, TextRun } from './editor-model';

/** A piece of text as pdf.js reports it, placed in page units. */
export interface TextFragment {
  text: string;
  /** The text matrix after the page viewport has been applied. */
  transform: Matrix;
  width: number;
  /** The name of the font in the file, when known. */
  fontName: string;
  /** The generic CSS family pdf.js suggests. */
  cssFamily: string;
  ascent: number;
  descent: number;
  vertical: boolean;
}

interface Placed {
  text: string;
  x: number;
  baseline: number;
  size: number;
  width: number;
  fontName: string;
  cssFamily: string;
  ascent: number;
  descent: number;
}

/** Text turned further than this, in radians, is left alone. */
const MAX_ANGLE = 0.02;
const MIN_SIZE = 2;

const within = (value: number, min: number, max: number, fallback: number): number =>
  Number.isFinite(value) && value > 0 ? Math.min(Math.max(value, min), max) : fallback;

export function fontStyle(
  fontName: string,
  cssFamily: string,
): { family: FontFamily; bold: boolean; italic: boolean } {
  let family: FontFamily = 'sans';
  if (/courier|mono|consol/i.test(fontName) || cssFamily === 'monospace') {
    family = 'mono';
  } else if (
    (/times|serif|georgia|garamond|roman|minion|cambria/i.test(fontName) &&
      !/sans/i.test(fontName)) ||
    cssFamily === 'serif'
  ) {
    family = 'serif';
  }
  return {
    family,
    bold: /bold|black|heavy|semibold|demi/i.test(fontName),
    italic: /italic|oblique/i.test(fontName),
  };
}

function place(fragment: TextFragment): Placed | null {
  const [a, b, c, d, e, f] = fragment.transform;
  const size = Math.hypot(c, d);
  if (
    fragment.text.trim() === '' ||
    fragment.vertical ||
    Math.abs(Math.atan2(b, a)) > MAX_ANGLE ||
    size < MIN_SIZE ||
    fragment.width <= 0
  ) {
    return null;
  }
  return {
    text: fragment.text,
    x: e,
    baseline: f,
    size,
    width: fragment.width,
    fontName: fragment.fontName,
    cssFamily: fragment.cssFamily,
    ascent: within(fragment.ascent, 0.7, 0.95, 0.85),
    descent: within(Math.abs(fragment.descent), 0.15, 0.3, 0.22),
  };
}

/** Groups the fragments in rows, each read from left to right. */
function rows(placed: readonly Placed[]): Placed[][] {
  const result: Placed[][] = [];
  for (const piece of [...placed].sort((one, other) => one.baseline - other.baseline)) {
    const row = result.at(-1);
    if (row !== undefined && Math.abs(piece.baseline - row[0].baseline) < 0.25 * piece.size) {
      row.push(piece);
    } else {
      result.push([piece]);
    }
  }
  return result.map((row) => row.sort((one, other) => one.x - other.x));
}

function continues(previous: Placed, next: Placed): boolean {
  const gap = next.x - (previous.x + previous.width);
  return (
    previous.fontName === next.fontName &&
    Math.abs(previous.size - next.size) <= 0.15 * previous.size &&
    gap <= 0.8 * previous.size &&
    gap >= -0.5 * previous.size
  );
}

export function groupTextRuns(page: number, fragments: readonly TextFragment[]): TextRun[] {
  const placed = fragments.flatMap((fragment) => place(fragment) ?? []);
  const runs: TextRun[] = [];
  for (const row of rows(placed)) {
    let group: Placed[] = [];
    let text = '';
    const close = () => {
      if (group.length === 0) {
        return;
      }
      const [first] = group;
      const last = group.at(-1) as Placed;
      const size = first.size;
      runs.push({
        id: `${page}:${runs.length}`,
        page,
        x: first.x - 0.06 * size,
        y: first.baseline - (first.ascent + 0.04) * size,
        width: last.x + last.width - first.x + 0.12 * size,
        height: (first.ascent + first.descent + 0.08) * size,
        baseline: first.baseline,
        left: first.x,
        size,
        text: text.trim(),
        ...fontStyle(first.fontName, first.cssFamily),
      });
    };
    for (const piece of row) {
      const previous = group.at(-1);
      if (previous !== undefined && !continues(previous, piece)) {
        close();
        group = [];
        text = '';
      }
      const before = group.at(-1);
      const spaced =
        before !== undefined &&
        piece.x - (before.x + before.width) > 0.15 * before.size &&
        !text.endsWith(' ') &&
        !piece.text.startsWith(' ');
      text += spaced ? ` ${piece.text}` : piece.text;
      group.push(piece);
    }
    close();
  }
  return runs;
}

const hex = (color: readonly number[]): string =>
  `#${color.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;

/**
 * The background of a box is the most frequent colour in a 2 pixel ring around it; its text colour is the pixel
 * inside that differs the most from the background. The box is in pixels of the image.
 */
export function sampleColors(
  image: { data: Uint8ClampedArray; width: number; height: number },
  box: Box,
): { background: string; color: string } {
  const left = Math.floor(box.x);
  const top = Math.floor(box.y);
  const right = Math.ceil(box.x + box.width);
  const bottom = Math.ceil(box.y + box.height);
  const pixel = (x: number, y: number): [number, number, number] => {
    const at = (y * image.width + x) * 4;
    return [image.data[at], image.data[at + 1], image.data[at + 2]];
  };
  const buckets = new Map<number, { count: number; sum: [number, number, number] }>();
  const inside: [number, number, number][] = [];
  for (let y = Math.max(0, top - 2); y < Math.min(image.height, bottom + 2); y++) {
    for (let x = Math.max(0, left - 2); x < Math.min(image.width, right + 2); x++) {
      const value = pixel(x, y);
      if (x >= left && x < right && y >= top && y < bottom) {
        inside.push(value);
        continue;
      }
      const key = ((value[0] >> 3) << 10) | ((value[1] >> 3) << 5) | (value[2] >> 3);
      const bucket = buckets.get(key) ?? { count: 0, sum: [0, 0, 0] };
      bucket.count++;
      bucket.sum = [bucket.sum[0] + value[0], bucket.sum[1] + value[1], bucket.sum[2] + value[2]];
      buckets.set(key, bucket);
    }
  }
  let common: { count: number; sum: [number, number, number] } | null = null;
  for (const bucket of buckets.values()) {
    if (common === null || bucket.count > common.count) {
      common = bucket;
    }
  }
  const background: readonly number[] =
    common === null ? [255, 255, 255] : common.sum.map((total) => total / common.count);
  let text: readonly number[] = [0, 0, 0];
  let farthest = 0;
  for (const value of inside) {
    const distance = value.reduce((sum, part, at) => sum + (part - background[at]) ** 2, 0);
    if (distance > farthest) {
      farthest = distance;
      text = value;
    }
  }
  return { background: hex(background), color: hex(text) };
}
