import {
  degrees,
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFPage,
  PDFRawStream,
  PDFRef,
  PDFTextField,
  decodePDFRawStream,
} from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import type { EditorItem, PdfPage, TextItem } from './editor-model';
import { ExportPlan, exportPdf, inspectPdf, pdfSpace } from './pdf-lib-tools';

/** A 1 x 1 white PNG. */
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';

const sheet: PdfPage = { index: 0, width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] };
const renderLine = vi.fn(() => ({ png: PNG, width: 40, height: 14, baseline: 11 }));
const plan = (over: Partial<ExportPlan> = {}): ExportPlan => ({
  pages: [sheet],
  items: [],
  fields: {},
  flatten: false,
  ...over,
});
const text = (over: Partial<TextItem> = {}): TextItem => ({
  kind: 'text',
  id: 1,
  page: 0,
  x: 10,
  y: 10,
  size: 11,
  color: '#000000',
  family: 'sans',
  bold: false,
  italic: false,
  text: 'Hello',
  cover: null,
  run: null,
  ...over,
});

async function form(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 800]);
  const fields = pdf.getForm();
  const name = fields.createTextField('name');
  name.setMaxLength(8);
  name.addToPage(page, { x: 10, y: 700, width: 200, height: 20 });
  fields.createCheckBox('agree').addToPage(page, { x: 10, y: 660, width: 15, height: 15 });
  const pay = fields.createRadioGroup('pay');
  pay.addOptionToPage('cash', page, { x: 10, y: 620, width: 15, height: 15 });
  pay.addOptionToPage('card', page, { x: 40, y: 620, width: 15, height: 15 });
  const country = fields.createDropdown('country');
  country.addOptions(['CH', 'IT']);
  country.addToPage(page, { x: 10, y: 580, width: 100, height: 20 });
  const list = fields.createOptionList('list');
  list.addOptions(['a', 'b']);
  list.enableMultiselect();
  list.addToPage(page, { x: 10, y: 500, width: 100, height: 60 });
  return pdf.save();
}

/** The drawing operators of the first page. */
function content(page: PDFPage): string {
  const contents = page.node.Contents();
  const parts = contents && 'asArray' in contents ? contents.asArray() : [contents];
  return parts
    .map((part) => {
      const stream = page.doc.context.lookup(part);
      return stream instanceof PDFRawStream
        ? new TextDecoder().decode(decodePDFRawStream(stream).decode())
        : '';
    })
    .join('\n');
}

describe('pdf-lib tools', () => {
  it('maps page units back to a rotated page', () => {
    // A 600 x 800 page shown turned by 90 degrees.
    const space = pdfSpace([0, 1, 1, 0, 0, 0]);

    expect(space.point({ x: 30, y: 20 })).toEqual({ x: 20, y: 30 });
    expect(space.angle).toBe(90);
    expect(space.unit).toBe(1);
  });

  it('reports a plain file as neither encrypted nor signed', async () => {
    expect(await inspectPdf(await form())).toEqual({ encrypted: false, signed: false });
  });

  it('finds a digital signature', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const field = pdf.context.register(
      pdf.context.obj({ FT: 'Sig', T: 'signature', V: { Type: 'Sig' } }),
    );
    pdf.catalog.set(PDFName.of('AcroForm'), pdf.context.obj({ Fields: [field] }));

    expect(await inspectPdf(await pdf.save())).toEqual({ encrypted: false, signed: true });
  });

  it('fills every kind of field and keeps the form', async () => {
    const result = await exportPdf(
      await form(),
      plan({
        fields: {
          name: 'Ada Lovelace',
          agree: true,
          pay: 'card',
          country: 'IT',
          list: ['a', 'b'],
        },
      }),
      renderLine,
    );

    const filled = (await PDFDocument.load(result.bytes)).getForm();
    expect(result.failed).toEqual([]);
    expect(filled.getTextField('name').getText()).toBe('Ada Love');
    expect(filled.getCheckBox('agree').isChecked()).toBe(true);
    expect(filled.getRadioGroup('pay').getSelected()).toBe('card');
    expect(filled.getDropdown('country').getSelected()).toEqual(['IT']);
    expect(filled.getOptionList('list').getSelected()).toEqual(['a', 'b']);
  });

  it('ticks one of the check boxes that share a name but not a value', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([600, 800]);
    const box = source.getForm().createCheckBox('size');
    box.addToPage(page, { x: 10, y: 10, width: 15, height: 15 });
    box.addToPage(page, { x: 40, y: 10, width: 15, height: 15 });
    const states = box.acroField.getWidgets()[1].getAppearances()?.normal as PDFDict;
    states.set(PDFName.of('L'), states.get(PDFName.of('Yes')) as PDFRef);
    states.delete(PDFName.of('Yes'));

    const result = await exportPdf(
      await source.save({ updateFieldAppearances: false }),
      plan({ fields: { size: 'L' } }),
      renderLine,
    );

    const written = (await PDFDocument.load(result.bytes)).getForm().getCheckBox('size').acroField;
    expect(result.failed).toEqual([]);
    expect(written.dict.get(PDFName.of('V'))).toBe(PDFName.of('L'));
    expect(written.getWidgets().map((widget) => widget.getAppearanceState())).toEqual([
      PDFName.of('Off'),
      PDFName.of('L'),
    ]);
  });

  it('clears fields', async () => {
    const first = await exportPdf(
      await form(),
      plan({ fields: { agree: true, pay: 'cash', country: 'CH', name: 'x' } }),
      renderLine,
    );
    const result = await exportPdf(
      first.bytes,
      plan({ fields: { agree: false, pay: '', country: '', name: '' } }),
      renderLine,
    );

    const cleared = (await PDFDocument.load(result.bytes)).getForm();
    expect(result.failed).toEqual([]);
    expect(cleared.getCheckBox('agree').isChecked()).toBe(false);
    expect(cleared.getRadioGroup('pay').getSelected()).toBeUndefined();
    expect(cleared.getDropdown('country').getSelected()).toEqual([]);
    expect(cleared.getTextField('name').getText()).toBeUndefined();
  });

  it('names the fields it cannot write and leaves their old value', async () => {
    const result = await exportPdf(
      await form(),
      plan({ fields: { name: 'Łódź', pay: 'cheque', ghost: 'x', country: 'CH' } }),
      renderLine,
    );

    const filled = (await PDFDocument.load(result.bytes)).getForm();
    expect(result.failed).toEqual(['name', 'pay', 'ghost']);
    expect(filled.getTextField('name').getText()).toBeUndefined();
    expect(filled.getDropdown('country').getSelected()).toEqual(['CH']);
  });

  it('fixes the fields in the page and removes the form and its widgets', async () => {
    const result = await exportPdf(
      await form(),
      plan({ fields: { name: 'Ada', agree: true }, flatten: true }),
      renderLine,
    );

    const pdf = await PDFDocument.load(result.bytes);
    const page = pdf.getPage(0);
    expect(pdf.catalog.getAcroForm()).toBeUndefined();
    expect(page.node.Annots()?.size() ?? 0).toBe(0);
    expect(content(page)).toContain('/FlatField');
  });

  it('leaves a file without form alone when asked to fix fields', async () => {
    const empty = await PDFDocument.create();
    empty.addPage([600, 800]);

    const result = await exportPdf(await empty.save(), plan({ flatten: true }), renderLine);

    expect((await PDFDocument.load(result.bytes)).catalog.getAcroForm()).toBeUndefined();
  });

  it('draws covers, texts, marks and pictures', async () => {
    const source = await PDFDocument.create();
    source.addPage([600, 800]).setRotation(degrees(0));
    const box = { page: 0, x: 10, y: 10, width: 20, height: 20 };
    const items: EditorItem[] = [
      { kind: 'cover', id: 1, ...box },
      { kind: 'check', id: 2, ...box },
      { kind: 'cross', id: 3, ...box },
      { kind: 'image', id: 4, ...box, src: PNG },
      text({ id: 5, text: 'one\n\ntwo', family: 'serif', bold: true, italic: true }),
      text({ id: 6, family: 'mono', cover: { x: 1, y: 2, width: 3, height: 4, color: '#ff0000' } }),
    ];
    renderLine.mockClear();

    const result = await exportPdf(await source.save(), plan({ items }), renderLine);

    const operators = content((await PDFDocument.load(result.bytes)).getPage(0));
    // The colour of the cover of the rewritten text comes before anything else.
    expect(operators.indexOf('1 0 0 rg')).toBeGreaterThanOrEqual(0);
    expect(operators.indexOf('1 0 0 rg')).toBeLessThan(operators.indexOf(' Tj'));
    expect(operators.match(/ Tj/g)).toHaveLength(3);
    expect(operators).toContain(' Do');
    expect(renderLine).not.toHaveBeenCalled();
  });

  it('draws as a picture the lines the standard fonts cannot write', async () => {
    const source = await PDFDocument.create();
    source.addPage([600, 800]);
    renderLine.mockClear();

    const result = await exportPdf(
      await source.save(),
      plan({ items: [text({ text: 'Zoë\nŁukasz' })] }),
      renderLine,
    );

    expect(renderLine).toHaveBeenCalledExactlyOnceWith(
      'Łukasz',
      expect.objectContaining({ size: 11 }),
    );
    const operators = content((await PDFDocument.load(result.bytes)).getPage(0));
    expect(operators.match(/ Tj/g)).toHaveLength(1);
    expect(operators).toContain(' Do');
  });

  it('keeps the widgets of untouched fields as they are', async () => {
    const result = await exportPdf(await form(), plan({ items: [text()] }), renderLine);

    const fields = (await PDFDocument.load(result.bytes)).getForm().getFields();
    expect(fields.filter((field) => field instanceof PDFTextField)).toHaveLength(1);
    expect(fields.filter((field) => field instanceof PDFCheckBox)).toHaveLength(1);
  });
});
