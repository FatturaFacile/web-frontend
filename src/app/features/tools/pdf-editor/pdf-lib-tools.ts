/**
 * Everything that needs pdf-lib: the checks made when a file is opened and the writing of the edited copy. Load this
 * module with `import()`, so that pdf-lib only reaches the browser of who opens a file.
 */
import {
  concatTransformationMatrix,
  degrees,
  drawObject,
  LineCapStyle,
  PDFArray,
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFField,
  PDFFont,
  PDFHexString,
  PDFImage,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFPage,
  PDFRadioGroup,
  PDFRef,
  PDFStream,
  PDFString,
  PDFTextField,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import {
  BASELINE,
  Box,
  EditorItem,
  FieldValue,
  FieldValues,
  FontFamily,
  LINE_HEIGHT,
  Matrix,
  PdfPage,
  Point,
  TEXT_INSET,
  TextItem,
  TextStyle,
} from './editor-model';

export interface PdfInspection {
  /** True when the file is encrypted, also with an owner password only: it cannot be rewritten. */
  encrypted: boolean;
  /** True when the file carries a digital signature, which any change invalidates. */
  signed: boolean;
}

/** A line of text drawn as a picture, sized in page units. */
export interface LinePicture {
  png: string;
  width: number;
  height: number;
  baseline: number;
}

/** Draws a line the standard PDF fonts have no characters for. */
export type LineRenderer = (line: string, style: TextStyle) => LinePicture;

export interface ExportPlan {
  pages: readonly PdfPage[];
  items: readonly EditorItem[];
  /** Only the fields the user changed. */
  fields: FieldValues;
  /** Turns the form into fixed page content. */
  flatten: boolean;
}

export interface ExportResult {
  bytes: Uint8Array;
  /** The fields that kept their old value because the new one cannot be written. */
  failed: string[];
}

const FONTS: Record<
  FontFamily,
  readonly [StandardFonts, StandardFonts, StandardFonts, StandardFonts]
> = {
  // Regular, bold, italic, bold italic.
  sans: [
    StandardFonts.Helvetica,
    StandardFonts.HelveticaBold,
    StandardFonts.HelveticaOblique,
    StandardFonts.HelveticaBoldOblique,
  ],
  serif: [
    StandardFonts.TimesRoman,
    StandardFonts.TimesRomanBold,
    StandardFonts.TimesRomanItalic,
    StandardFonts.TimesRomanBoldItalic,
  ],
  mono: [
    StandardFonts.Courier,
    StandardFonts.CourierBold,
    StandardFonts.CourierOblique,
    StandardFonts.CourierBoldOblique,
  ],
};

/** Annotation flags that keep a widget off the screen: hidden and no view. */
const UNSEEN = 2 | 32;

export async function inspectPdf(data: Uint8Array): Promise<PdfInspection> {
  const pdf = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false });
  if (pdf.isEncrypted) {
    return { encrypted: true, signed: false };
  }
  // Read through the catalogue: getForm() would already drop the XFA part of the form.
  const fields = pdf.catalog.getAcroForm()?.getAllFields() ?? [];
  const signed = fields.some(
    ([field]) =>
      field.dict.lookup(PDFName.of('FT')) === PDFName.of('Sig') && field.dict.has(PDFName.of('V')),
  );
  return { encrypted: false, signed };
}

/** Maps page units back to the coordinates of the PDF page, whatever its rotation and crop box. */
export function pdfSpace(transform: Matrix): {
  point: (at: Point) => Point;
  /** How far the content has to be turned to look upright, in degrees. */
  angle: number;
  /** PDF units per page unit. */
  unit: number;
} {
  const [a, b, c, d, e, f] = transform;
  const determinant = a * d - b * c;
  const point = ({ x, y }: Point): Point => ({
    x: (d * (x - e) - c * (y - f)) / determinant,
    y: (a * (y - f) - b * (x - e)) / determinant,
  });
  const origin = point({ x: 0, y: 0 });
  const right = point({ x: 1, y: 0 });
  return {
    point,
    angle: Math.round((Math.atan2(right.y - origin.y, right.x - origin.x) * 180) / Math.PI),
    unit: Math.hypot(right.x - origin.x, right.y - origin.y),
  };
}

const color = (hex: string) =>
  rgb(
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  );

function writable(font: PDFFont): (text: string) => boolean {
  const characters = new Set(font.getCharacterSet());
  return (text) =>
    [...text].every(
      (character) => '\n\r\t'.includes(character) || characters.has(character.codePointAt(0) ?? 0),
    );
}

/** The on state of the widget that stands for a value, following the export values of the field. */
function onState(field: PDFCheckBox | PDFRadioGroup, value: string): PDFName | null {
  const widgets = field.acroField.getWidgets();
  const exports = field.acroField.dict.lookup(PDFName.of('Opt'));
  const exportOf = (at: number): string | null => {
    const entry = exports instanceof PDFArray && at < exports.size() ? exports.lookup(at) : null;
    return entry instanceof PDFString || entry instanceof PDFHexString ? entry.decodeText() : null;
  };
  const found =
    widgets.find((widget, at) => widget.getOnValue() !== undefined && exportOf(at) === value) ??
    widgets.find((widget) => widget.getOnValue()?.decodeText() === value);
  return found?.getOnValue() ?? null;
}

function writeChoice(field: PDFDropdown | PDFOptionList, values: string[], font: PDFFont): void {
  const dict = field.acroField.dict;
  const options = field.acroField.getOptions();
  const shown = values.map((value) => {
    const option = options.find((candidate) => candidate.value.decodeText() === value);
    return (option?.display ?? option?.value)?.decodeText() ?? value;
  });
  const store = (list: string[]) => {
    const entries = list.map((entry) => PDFHexString.fromText(entry));
    dict.delete(PDFName.of('I'));
    if (entries.length === 0) {
      dict.delete(PDFName.of('V'));
    } else {
      dict.set(PDFName.of('V'), entries.length === 1 ? entries[0] : field.doc.context.obj(entries));
    }
  };
  // The appearance shows what the list shows; the value of the field is the export value.
  store(shown);
  field.updateAppearances(font);
  store(values);
}

/**
 * Ticks the widgets that stand for a state and clears the others. Set directly: pdf-lib only accepts the state of the
 * first widget of a check box, and boxes of one field may have different ones.
 */
function setState(field: PDFCheckBox | PDFRadioGroup, state: PDFName): void {
  field.acroField.dict.set(PDFName.of('V'), state);
  for (const widget of field.acroField.getWidgets()) {
    widget.setAppearanceState(widget.getOnValue() === state ? state : PDFName.of('Off'));
  }
}

/** Writes one value; false when it cannot be written and the field keeps the old one. */
function writeField(
  field: PDFField,
  value: FieldValue,
  font: PDFFont,
  canWrite: (text: string) => boolean,
): boolean {
  if (field instanceof PDFTextField && typeof value === 'string') {
    if (!canWrite(value)) {
      return false;
    }
    const maximum = field.getMaxLength();
    field.setText(maximum === undefined ? value : value.slice(0, maximum));
    field.updateAppearances(font);
    return true;
  }
  if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
    const values = (typeof value === 'object' ? [...value] : [String(value)]).filter(Boolean);
    if (!values.every(canWrite)) {
      return false;
    }
    writeChoice(field, values, font);
    return true;
  }
  if (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) {
    let state: PDFName | null | undefined;
    if (value === false || value === '') {
      state = PDFName.of('Off');
    } else if (value === true) {
      state = field.acroField.getWidgets()[0]?.getOnValue();
    } else {
      state = onState(field, String(value));
    }
    if (!state) {
      return false;
    }
    setState(field, state);
    return true;
  }
  return false;
}

/** Fields without an up to date appearance would be lost when the form is fixed, so draw them first. */
function refreshAppearances(pdf: PDFDocument, font: PDFFont, failed: Set<string>): void {
  const form = pdf.getForm();
  const stale = form.acroForm.dict.lookup(PDFName.of('NeedAppearances'))?.toString() === 'true';
  for (const field of form.getFields()) {
    try {
      if (
        field instanceof PDFTextField ||
        field instanceof PDFDropdown ||
        field instanceof PDFOptionList
      ) {
        if (stale || field.needsAppearancesUpdate()) {
          field.updateAppearances(font);
        }
      } else if (
        (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) &&
        field.needsAppearancesUpdate()
      ) {
        field.updateAppearances();
      }
    } catch {
      failed.add(field.getName());
    }
  }
}

function numbers(array: PDFArray): number[] {
  return Array.from({ length: array.size() }, (_, at) => array.lookup(at, PDFNumber).asNumber());
}

/** Draws the appearance of a widget on its page, fitted to its rectangle (PDF 32000, 12.5.5). */
function stamp(pdf: PDFDocument, page: PDFPage, widget: PDFDict): void {
  const flags = widget.lookupMaybe(PDFName.of('F'), PDFNumber)?.asNumber() ?? 0;
  const appearance = widget.lookupMaybe(PDFName.of('AP'), PDFDict);
  if ((flags & UNSEEN) !== 0 || appearance === undefined) {
    return;
  }
  let entry = appearance.get(PDFName.of('N'));
  const states = pdf.context.lookup(entry);
  if (states instanceof PDFDict) {
    const state = widget.lookupMaybe(PDFName.of('AS'), PDFName) ?? PDFName.of('Off');
    entry = states.get(state);
  }
  const stream = pdf.context.lookup(entry);
  if (!(entry instanceof PDFRef) || !(stream instanceof PDFStream)) {
    return;
  }
  const bbox = numbers(stream.dict.lookup(PDFName.of('BBox'), PDFArray));
  const matrixArray = stream.dict.lookupMaybe(PDFName.of('Matrix'), PDFArray);
  const [a, b, c, d, e, f] = matrixArray ? numbers(matrixArray) : [1, 0, 0, 1, 0, 0];
  const corners = [
    [bbox[0], bbox[1]],
    [bbox[2], bbox[1]],
    [bbox[2], bbox[3]],
    [bbox[0], bbox[3]],
  ];
  const xs = corners.map(([x, y]) => a * x + c * y + e);
  const ys = corners.map(([x, y]) => b * x + d * y + f);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  if (width <= 0 || height <= 0) {
    return;
  }
  const rect = widget.lookup(PDFName.of('Rect'), PDFArray).asRectangle();
  const scaleX = rect.width / width;
  const scaleY = rect.height / height;
  stream.dict.set(PDFName.of('Subtype'), PDFName.of('Form'));
  const name = page.node.newXObject('FlatField', entry);
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(
      scaleX,
      0,
      0,
      scaleY,
      rect.x - Math.min(...xs) * scaleX,
      rect.y - Math.min(...ys) * scaleY,
    ),
    drawObject(name),
    popGraphicsState(),
  );
}

/**
 * Fixes the form in the pages and removes it. `PDFForm.flatten()` is not used: it leaves references to the removed
 * widgets in the pages, ignores the box of the appearances and stops at a field without one.
 */
function flattenForm(pdf: PDFDocument): void {
  for (const page of pdf.getPages()) {
    const annotations = page.node.Annots();
    if (annotations === undefined) {
      continue;
    }
    const widgets: number[] = [];
    for (let at = 0; at < annotations.size(); at++) {
      const annotation = annotations.lookupMaybe(at, PDFDict);
      if (annotation?.lookup(PDFName.of('Subtype')) === PDFName.of('Widget')) {
        stamp(pdf, page, annotation);
        widgets.push(at);
      }
    }
    for (const at of widgets.reverse()) {
      annotations.remove(at);
    }
  }
  pdf.catalog.delete(PDFName.of('AcroForm'));
}

function fillForm(
  pdf: PDFDocument,
  plan: ExportPlan,
  font: PDFFont,
  canWrite: (text: string) => boolean,
): string[] {
  const failed = new Set<string>();
  const changes = Object.entries(plan.fields);
  if (changes.length === 0 && !(plan.flatten && pdf.catalog.getAcroForm() !== undefined)) {
    return [];
  }
  const fields = new Map(
    pdf
      .getForm()
      .getFields()
      .map((field) => [field.getName(), field]),
  );
  for (const [name, value] of changes) {
    const field = fields.get(name);
    try {
      if (field === undefined || !writeField(field, value, font, canWrite)) {
        failed.add(name);
      }
    } catch {
      failed.add(name);
    }
  }
  if (plan.flatten) {
    refreshAppearances(pdf, font, failed);
    flattenForm(pdf);
  }
  return [...failed];
}

function rectangle(page: PDFPage, space: ReturnType<typeof pdfSpace>, box: Box, fill: string) {
  const one = space.point(box);
  const other = space.point({ x: box.x + box.width, y: box.y + box.height });
  page.drawRectangle({
    x: Math.min(one.x, other.x),
    y: Math.min(one.y, other.y),
    width: Math.abs(other.x - one.x),
    height: Math.abs(other.y - one.y),
    color: color(fill),
  });
}

/** Paints the covers and then the items on their pages. */
async function drawItems(
  pdf: PDFDocument,
  plan: ExportPlan,
  renderLine: LineRenderer,
): Promise<void> {
  const fonts = new Map<StandardFonts, Promise<PDFFont>>();
  const images = new Map<string, Promise<PDFImage>>();
  const font = (style: TextStyle) => {
    const name = FONTS[style.family][(style.bold ? 1 : 0) + (style.italic ? 2 : 0)];
    const embedded = fonts.get(name) ?? pdf.embedFont(name);
    fonts.set(name, embedded);
    return embedded;
  };
  const image = (source: string) => {
    const embedded =
      images.get(source) ??
      (source.startsWith('data:image/png') ? pdf.embedPng(source) : pdf.embedJpg(source));
    images.set(source, embedded);
    return embedded;
  };
  const target = (item: EditorItem) => ({
    page: pdf.getPage(item.page),
    space: pdfSpace(plan.pages[item.page].transform),
  });
  const picture = async (
    page: PDFPage,
    space: ReturnType<typeof pdfSpace>,
    source: string,
    box: Box,
  ) => {
    page.drawImage(await image(source), {
      ...space.point({ x: box.x, y: box.y + box.height }),
      width: box.width * space.unit,
      height: box.height * space.unit,
      rotate: degrees(space.angle),
    });
  };
  const text = async (item: TextItem) => {
    const { page, space } = target(item);
    const face = await font(item);
    const canWrite = writable(face);
    for (const [at, raw] of item.text.split('\n').entries()) {
      const line = raw.replace(/[\t\r]/g, ' ');
      if (line.trim() === '') {
        continue;
      }
      const start = {
        x: item.x + TEXT_INSET,
        y: item.y + item.size * (BASELINE + at * LINE_HEIGHT),
      };
      if (canWrite(line)) {
        page.drawText(line, {
          ...space.point(start),
          size: item.size * space.unit,
          font: face,
          color: color(item.color),
          rotate: degrees(space.angle),
        });
      } else {
        const drawn = renderLine(line, item);
        await picture(page, space, drawn.png, {
          x: start.x,
          y: start.y - drawn.baseline,
          width: drawn.width,
          height: drawn.height,
        });
      }
    }
  };

  // Every cover goes first, so that no cover can hide a new text that sits near it.
  for (const item of plan.items) {
    if (item.kind === 'text' && item.cover !== null) {
      const { page, space } = target(item);
      rectangle(page, space, item.cover, item.cover.color);
    }
  }
  const replaces = (item: EditorItem) => item.kind === 'text' && item.cover !== null;
  const ordered = [...plan.items].sort(
    (one, other) => Number(replaces(other)) - Number(replaces(one)),
  );
  for (const item of ordered) {
    if (item.kind === 'text') {
      await text(item);
      continue;
    }
    const { page, space } = target(item);
    if (item.kind === 'cover') {
      rectangle(page, space, item, '#ffffff');
    } else if (item.kind === 'image') {
      await picture(page, space, item.src, item);
    } else {
      const at = (x: number, y: number) =>
        space.point({ x: item.x + x * item.width, y: item.y + y * item.height });
      const strokes =
        item.kind === 'check'
          ? [
              [at(0.12, 0.55), at(0.4, 0.82)],
              [at(0.4, 0.82), at(0.88, 0.18)],
            ]
          : [
              [at(0.18, 0.18), at(0.82, 0.82)],
              [at(0.82, 0.18), at(0.18, 0.82)],
            ];
      for (const [start, end] of strokes) {
        page.drawLine({
          start,
          end,
          thickness: Math.max(1, item.width / 9) * space.unit,
          color: rgb(0, 0, 0),
          lineCap: LineCapStyle.Round,
        });
      }
    }
  }
}

/** Writes the edited copy of a file. The original bytes are not changed. */
export async function exportPdf(
  data: Uint8Array,
  plan: ExportPlan,
  renderLine: LineRenderer,
): Promise<ExportResult> {
  const pdf = await PDFDocument.load(data, { updateMetadata: false });
  const helvetica = await pdf.embedFont(StandardFonts.Helvetica);
  const failed = fillForm(pdf, plan, helvetica, writable(helvetica));
  await drawItems(pdf, plan, renderLine);
  // The fields that changed have their appearance already; the others keep the one they came with.
  const bytes = await pdf.save({ updateFieldAppearances: false });
  return { bytes, failed };
}
