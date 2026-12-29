import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfPreviewRenderer } from './pdf-preview-renderer.service';

const pdfjs = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
}));
vi.mock('pdfjs-dist', () => pdfjs);

describe('PdfPreviewRenderer', () => {
  let renderer: PdfPreviewRenderer;
  let destroy: ReturnType<typeof vi.fn>;
  let renderTask: { promise: Promise<void>; cancel: ReturnType<typeof vi.fn> };
  let page: { getViewport: ReturnType<typeof vi.fn>; render: ReturnType<typeof vi.fn> };
  let getPage: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    destroy = vi.fn(() => Promise.resolve());
    renderTask = { promise: Promise.resolve(), cancel: vi.fn() };
    page = {
      getViewport: vi.fn(() => ({ width: 100, height: 200 })),
      render: vi.fn(() => renderTask),
    };
    getPage = vi.fn(() => Promise.resolve(page));
    pdfjs.getDocument.mockReset();
    pdfjs.getDocument.mockImplementation(() => ({
      promise: Promise.resolve({ numPages: 3, getPage }),
      destroy,
    }));
    TestBed.configureTestingModule({ providers: [PdfPreviewRenderer] });
    renderer = TestBed.inject(PdfPreviewRenderer);
  });

  it('opens a document with the worker served from the assets', async () => {
    const data = new Uint8Array([1]);

    expect(await renderer.open(data)).toBe(3);

    expect(pdfjs.getDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        data,
        cMapUrl: expect.stringContaining('assets/pdfjs/cmaps/'),
        iccUrl: expect.stringContaining('assets/pdfjs/iccs/'),
        standardFontDataUrl: expect.stringContaining('assets/pdfjs/standard_fonts/'),
        wasmUrl: expect.stringContaining('assets/pdfjs/wasm/'),
      }),
    );
    expect(pdfjs.GlobalWorkerOptions.workerSrc).toContain('assets/pdfjs/pdf.worker.min.mjs');
  });

  it('draws a page at the preview scale', async () => {
    const canvas = document.createElement('canvas');
    await renderer.open(new Uint8Array([1]));

    await renderer.render(2, canvas);

    expect(getPage).toHaveBeenCalledWith(2);
    expect(page.getViewport).toHaveBeenCalledWith({ scale: 1.25 });
    expect(canvas.style.width).toBe('100px');
    expect(page.render).toHaveBeenCalled();
  });

  it('draws nothing without a document', async () => {
    await renderer.render(1, document.createElement('canvas'));

    expect(getPage).not.toHaveBeenCalled();
  });

  it('keeps only the latest of two drawings requested together', async () => {
    await renderer.open(new Uint8Array([1]));
    const canvas = document.createElement('canvas');

    await Promise.all([renderer.render(1, canvas), renderer.render(2, canvas)]);

    expect(page.render).toHaveBeenCalledTimes(1);
  });

  it('reports the failure of the current drawing', async () => {
    await renderer.open(new Uint8Array([1]));
    page.render.mockReturnValue({ promise: Promise.reject(new Error('broken')), cancel: vi.fn() });

    await expect(renderer.render(1, document.createElement('canvas'))).rejects.toThrow('broken');
  });

  it('ignores the failure of a cancelled drawing', async () => {
    await renderer.open(new Uint8Array([1]));
    let fail: (error: Error) => void = () => undefined;
    page.render.mockReturnValue({
      promise: new Promise<void>((_resolve, reject) => (fail = reject)),
      cancel: vi.fn(),
    });
    const drawing = renderer.render(1, document.createElement('canvas'));
    await vi.waitFor(() => expect(page.render).toHaveBeenCalled());

    renderer.close();
    fail(new Error('cancelled'));

    await expect(drawing).resolves.toBeUndefined();
  });

  it('releases the document when closed', async () => {
    await renderer.open(new Uint8Array([1]));

    renderer.close();

    expect(destroy).toHaveBeenCalled();
  });

  it('gives up a document that was replaced while loading', async () => {
    const first = renderer.open(new Uint8Array([1]));
    const second = renderer.open(new Uint8Array([2]));

    expect(await first).toBe(0);
    expect(await second).toBe(3);
  });

  it('gives up a document that was closed while parsing', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    pdfjs.getDocument.mockImplementation(() => ({
      promise: new Promise((done) => (resolve = done)),
      destroy,
    }));
    const opening = renderer.open(new Uint8Array([1]));
    await vi.waitFor(() => expect(pdfjs.getDocument).toHaveBeenCalled());

    renderer.close();
    resolve({ numPages: 3, getPage });

    expect(await opening).toBe(0);
  });
});
