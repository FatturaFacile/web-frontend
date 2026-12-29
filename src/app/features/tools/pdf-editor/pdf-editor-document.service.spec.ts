import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_PDF_BYTES, PdfEditorDocument } from './pdf-editor-document.service';

const pdfjs = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
  Util: { transform: vi.fn((_: number[], item: number[]) => item) },
}));
const tools = vi.hoisted(() => ({
  inspectPdf: vi.fn(),
  exportPdf: vi.fn(),
}));
vi.mock('pdfjs-dist', () => pdfjs);
vi.mock('./pdf-lib-tools', () => tools);

const file = (content = '%PDF-1.7') => {
  const bytes = new TextEncoder().encode(content);
  return { size: bytes.length, arrayBuffer: () => Promise.resolve(bytes.buffer) } as Blob;
};

describe('PdfEditorDocument', () => {
  let service: PdfEditorDocument;
  let destroy: ReturnType<typeof vi.fn>;
  let renderTask: { promise: Promise<void>; cancel: ReturnType<typeof vi.fn> };
  let page: Record<string, ReturnType<typeof vi.fn> | object>;
  let pdfDocument: { numPages: number; isPureXfa: boolean; getPage: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    destroy = vi.fn(() => Promise.resolve());
    renderTask = { promise: Promise.resolve(), cancel: vi.fn() };
    page = {
      getViewport: vi.fn(({ scale }: { scale: number }) => ({
        width: 600 * scale,
        height: 800 * scale,
        transform: [scale, 0, 0, -scale, 0, 800 * scale],
        convertToViewportPoint: (x: number, y: number) => [x, 800 - y],
      })),
      getAnnotations: vi.fn(() =>
        Promise.resolve([
          {
            id: '1R',
            subtype: 'Widget',
            fieldType: 'Tx',
            fieldName: 'name',
            rect: [10, 700, 110, 720],
            fieldValue: 'Ada',
          },
        ]),
      ),
      render: vi.fn(() => renderTask),
      getOperatorList: vi.fn(() => Promise.resolve()),
      getTextContent: vi.fn(() =>
        Promise.resolve({
          items: [
            { type: 'beginMarkedContent' },
            { str: 'Hello', transform: [10, 0, 0, -10, 20, 100], width: 25, fontName: 'f1' },
          ],
          styles: { f1: { fontFamily: 'serif', ascent: 0.8, descent: -0.2, vertical: false } },
        }),
      ),
      commonObjs: { has: () => true, get: () => ({ name: 'Times-Bold' }) },
    };
    pdfDocument = { numPages: 1, isPureXfa: false, getPage: vi.fn(() => Promise.resolve(page)) };
    pdfjs.getDocument.mockReset();
    pdfjs.getDocument.mockImplementation(() => ({
      promise: Promise.resolve(pdfDocument),
      destroy,
    }));
    tools.inspectPdf.mockReset().mockResolvedValue({ encrypted: false, signed: true });
    tools.exportPdf.mockReset().mockResolvedValue({ bytes: new Uint8Array(), failed: [] });
    TestBed.configureTestingModule({ providers: [PdfEditorDocument] });
    service = TestBed.inject(PdfEditorDocument);
  });

  it('reads the pages, fields and signature of a file', async () => {
    const opened = await service.open(file());

    expect(opened).toMatchObject({
      signed: true,
      values: { name: 'Ada' },
      pages: [{ index: 0, width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] }],
      widgets: [{ name: 'name', box: { x: 10, y: 80, width: 100, height: 20 } }],
    });
  });

  it.each([
    ['too_large', { size: MAX_PDF_BYTES + 1 } as Blob],
    ['not_pdf', file('hello')],
  ])('refuses a file that is %s without opening it', async (reason, input) => {
    await expect(service.open(input)).rejects.toMatchObject({ reason });
    expect(pdfjs.getDocument).not.toHaveBeenCalled();
  });

  it.each([
    ['encrypted', { name: 'PasswordException' }],
    ['invalid', new Error('broken')],
  ])('reports a file pdf.js refuses as %s', async (reason, error) => {
    pdfjs.getDocument.mockImplementation(() => ({ promise: Promise.reject(error), destroy }));

    await expect(service.open(file())).rejects.toMatchObject({ reason });
    expect(destroy).toHaveBeenCalled();
  });

  it('refuses XFA forms', async () => {
    pdfDocument.isPureXfa = true;

    await expect(service.open(file())).rejects.toMatchObject({ reason: 'xfa' });
  });

  it('refuses a file protected against changes', async () => {
    tools.inspectPdf.mockResolvedValue({ encrypted: true, signed: false });

    await expect(service.open(file())).rejects.toMatchObject({ reason: 'protected' });
  });

  it('keeps the current document when another one cannot be opened', async () => {
    await service.open(file());

    await expect(service.open(file('no'))).rejects.toMatchObject({ reason: 'not_pdf' });

    expect(destroy).not.toHaveBeenCalled();
  });

  it('releases the previous document through its loading task', async () => {
    await service.open(file());
    await service.open(file());

    expect(destroy).toHaveBeenCalledTimes(1);

    service.close();
    expect(destroy).toHaveBeenCalledTimes(2);
  });

  it('gives up on a file that was replaced while it was read', async () => {
    const opening = service.open(file());
    service.close();

    expect(await opening).toBeNull();
    expect(destroy).toHaveBeenCalled();
  });

  it('draws a page for the widest it is shown', async () => {
    const canvas = document.createElement('canvas');
    await service.open(file());

    await service.render(0, canvas);
    await service.render(0, canvas);

    expect(canvas.width).toBe(900);
    expect(canvas.height).toBe(1200);
    expect(renderTask.cancel).toHaveBeenCalledTimes(1);
  });

  it('ignores a cancelled drawing and reports a failed one', async () => {
    await service.open(file());
    const canvas = document.createElement('canvas');
    renderTask.promise = Promise.reject({ name: 'RenderingCancelledException' });
    await service.render(0, canvas);

    renderTask.promise = Promise.reject(new Error('broken'));
    await expect(service.render(0, canvas)).rejects.toThrow('broken');
  });

  it('finds the lines of text with the name of their font', async () => {
    await service.open(file());

    expect(await service.textRuns(0)).toMatchObject([
      { text: 'Hello', family: 'serif', bold: true, left: 20, size: 10 },
    ]);
    expect(await service.hasText()).toBe(true);
  });

  it('has nothing to draw, read or write without a document', async () => {
    await service.render(0, document.createElement('canvas'));

    expect(await service.textRuns(0)).toEqual([]);
    expect(await service.hasText()).toBe(false);
    await expect(service.export({} as never)).rejects.toThrow('No document');
  });

  it('writes the copy from the original bytes', async () => {
    await service.open(file());
    const plan = { pages: [], items: [], fields: {}, flatten: false };

    await service.export(plan);

    expect(tools.exportPdf).toHaveBeenCalledWith(
      // Rebuilt with the global constructor: in jsdom the encoder returns an array of another realm
      new Uint8Array(new TextEncoder().encode('%PDF-1.7')),
      plan,
      expect.any(Function),
    );
  });
});
