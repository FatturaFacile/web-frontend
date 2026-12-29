import { TestBed } from '@angular/core/testing';
import { DocumentPageRenderer } from './document-page-renderer.service';

const pdfjs = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
}));

vi.mock('pdfjs-dist', () => pdfjs);

describe('document page renderer', () => {
  let destroy: ReturnType<typeof vi.fn>;
  let renderer: DocumentPageRenderer;

  beforeEach(() => {
    destroy = vi.fn(() => Promise.resolve());
    pdfjs.getDocument.mockReset();
    // pdf.js documents have no `destroy` of their own: only the loading task releases them
    pdfjs.getDocument.mockImplementation(() => ({
      promise: Promise.resolve({ numPages: 2 }),
      destroy,
    }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Uint8Array([1]), { status: 200 })),
    );
    renderer = TestBed.inject(DocumentPageRenderer);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('releases a PDF through the task that loaded it', async () => {
    expect(await renderer.load('https://api.test/file', 'application/pdf')).toBe(2);

    renderer.destroy();
    renderer.destroy();

    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('tells pdf.js where to find its decoders and fonts', async () => {
    await renderer.load('https://api.test/file', 'application/pdf');

    expect(pdfjs.getDocument).toHaveBeenCalledWith(
      expect.objectContaining({ wasmUrl: expect.stringContaining('assets/pdfjs/wasm/') }),
    );
  });
});
