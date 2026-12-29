/**
 * The vocabulary of the PDF editor and the pure geometry behind it. Every position and size is in page units: the
 * points of a page as it is displayed (rotation applied), with the origin in its top left corner.
 */

export type EditorTool =
  | 'select'
  | 'edit-text'
  | 'text'
  | 'check'
  | 'cross'
  | 'date'
  | 'signature'
  | 'image'
  | 'cover'
  | 'data';

/** The matrix pdf.js uses to turn PDF coordinates into page units. */
export type Matrix = readonly [number, number, number, number, number, number];

export interface Point {
  x: number;
  y: number;
}

export interface Box extends Point {
  width: number;
  height: number;
}

export interface PdfPage {
  index: number;
  width: number;
  height: number;
  transform: Matrix;
}

export type FontFamily = 'sans' | 'serif' | 'mono';

export interface TextStyle {
  size: number;
  /** A colour as `#rrggbb`. */
  color: string;
  family: FontFamily;
  bold: boolean;
  italic: boolean;
}

/** A rectangle painted over the original content; it hides it but does not remove it from the file. */
export interface Cover extends Box {
  color: string;
}

export interface TextItem extends TextStyle, Point {
  kind: 'text';
  id: number;
  page: number;
  text: string;
  /** Set when the text replaces a piece of the original page. */
  cover: Cover | null;
  /** The piece of the original page this item replaces. */
  run: string | null;
}

export interface ShapeItem extends Box {
  kind: 'check' | 'cross' | 'cover';
  id: number;
  page: number;
}

export interface ImageItem extends Box {
  kind: 'image';
  id: number;
  page: number;
  /** A PNG or JPEG data address. */
  src: string;
}

export type EditorItem = TextItem | ShapeItem | ImageItem;

/** A picture waiting to be placed, with its natural size. */
export interface PendingImage {
  src: string;
  width: number;
  height: number;
  signature: boolean;
}

/** One line of text found on a page, which can be rewritten. */
export interface TextRun extends Box {
  id: string;
  page: number;
  /** The distance of the baseline from the top of the page. */
  baseline: number;
  /** The left end of the text itself, without the padding of the box. */
  left: number;
  size: number;
  text: string;
  family: FontFamily;
  bold: boolean;
  italic: boolean;
}

export type FieldKind = 'text' | 'choice' | 'checkbox' | 'radio';

export interface FieldOption {
  value: string;
  label: string;
}

/** One visible box of a form field. Boxes with the same name share one value. */
export interface FieldWidget {
  id: string;
  name: string;
  page: number;
  box: Box;
  kind: FieldKind;
  readOnly: boolean;
  multiline: boolean;
  multiple: boolean;
  password: boolean;
  maxLength: number | null;
  fontSize: number | null;
  options: readonly FieldOption[];
  /** What the field holds when this radio button is chosen. */
  onValue: string;
}

export type FieldValue = string | boolean | readonly string[];

export type FieldValues = Readonly<Record<string, FieldValue>>;

export const DEFAULT_TEXT_SIZE = 11;
export const MIN_TEXT_SIZE = 6;
export const MAX_TEXT_SIZE = 48;
/** The share of the size between the top of a text and its first baseline. */
export const BASELINE = 0.97;
export const LINE_HEIGHT = 1.25;
/** The space left of a text inside its box. */
export const TEXT_INSET = 2;

const EDGE = 10;
const MIN_BOX = 6;
const MIN_COVER_HEIGHT = 4;
const MARK_SIZE = 12;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** Keeps the corner of a new item on the page. */
export function clampStart(point: Point, page: PdfPage): Point {
  return {
    x: clamp(point.x, 0, Math.max(0, page.width - EDGE)),
    y: clamp(point.y, 0, Math.max(0, page.height - EDGE)),
  };
}

/** Where an item goes when it is moved: part of it may leave the page to the left, never all of it. */
export function movedTo(item: EditorItem, point: Point, page: PdfPage): Point {
  const width = item.kind === 'text' ? 2 * EDGE : item.width;
  return {
    x: clamp(point.x, EDGE - width, page.width - EDGE),
    y: clamp(point.y, 0, page.height - EDGE),
  };
}

/** A cover can take any shape; pictures and marks keep theirs. */
export function resized(
  item: ShapeItem | ImageItem,
  width: number,
  height?: number,
): Pick<Box, 'width' | 'height'> {
  const wide = Math.max(MIN_BOX, width);
  if (item.kind === 'cover') {
    return { width: wide, height: Math.max(MIN_COVER_HEIGHT, height ?? item.height) };
  }
  return { width: wide, height: (wide * item.height) / item.width };
}

/** The box a newly placed mark, cover or picture takes. */
export function placedBox(
  tool: 'check' | 'cross' | 'cover' | 'image',
  point: Point,
  page: PdfPage,
  image: PendingImage | null = null,
): Box {
  let width = MARK_SIZE;
  let height = MARK_SIZE;
  let corner = { x: point.x - width / 2, y: point.y - height / 2 };
  if (tool === 'cover') {
    width = 120;
    height = 18;
    corner = { x: point.x, y: point.y - height / 2 };
  } else if (tool === 'image' && image !== null) {
    width = Math.min(image.signature ? 160 : 200, page.width / 3);
    height = (width * image.height) / image.width;
    corner = { x: point.x - width / 2, y: point.y - height / 2 };
  }
  return { ...clampStart(corner, page), width, height };
}

export function textSize(size: number, delta: number): number {
  return clamp(Math.round((size + delta) * 10) / 10, MIN_TEXT_SIZE, MAX_TEXT_SIZE);
}

/** The fields whose value differs from the one in the file. */
export function changedValues(initial: FieldValues, current: FieldValues): FieldValues {
  return Object.fromEntries(
    Object.entries(current).filter(
      ([name, value]) => JSON.stringify(value) !== JSON.stringify(initial[name]),
    ),
  );
}

/** `name-suffix.pdf`: every run of characters other than letters, digits, dots and underscores is one hyphen. */
export function editedFileName(original: string, suffix: string): string {
  const name = `${original.replace(/\.pdf$/i, '')}-${suffix}`
    .replace(/[^\p{L}\p{M}\p{N}._]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return `${name || 'document'}.pdf`;
}

/** `dd.MM.yyyy`, the way dates are written in Swiss and Italian forms alike. */
export function formDate(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(date.getDate())}.${two(date.getMonth() + 1)}.${date.getFullYear()}`;
}
