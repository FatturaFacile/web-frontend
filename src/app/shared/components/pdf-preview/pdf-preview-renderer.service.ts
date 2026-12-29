import { Service } from '@angular/core';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { loadPdfJs, pdfDocumentAssets } from '../../utils/pdfjs-loader';

/** CSS pixels per PDF point. */
const PREVIEW_SCALE = 1.25;

/**
 * Keeps one PDF open and draws its pages. The preview component talks to this service only, which keeps
 * pdf.js out of its unit tests. Provide it on the component, one instance per preview.
 */
@Service()
export class PdfPreviewRenderer {
  private loadingTask: PDFDocumentLoadingTask | null = null;
  private document: PDFDocumentProxy | null = null;
  private renderTask: RenderTask | null = null;
  private generation = 0;
  private turn = 0;

  /**
   * Opens a document and resolves with its number of pages, or 0 when another document replaced it in the
   * meantime. pdf.js takes ownership of the bytes, so pass a copy of a buffer that is still needed.
   */
  async open(data: Uint8Array): Promise<number> {
    this.close();
    const generation = this.generation;
    const pdfjs = await loadPdfJs();
    if (generation !== this.generation) {
      return 0;
    }
    this.loadingTask = pdfjs.getDocument({ data, ...pdfDocumentAssets() });
    const document = await this.loadingTask.promise;
    if (generation !== this.generation) {
      return 0;
    }
    this.document = document;
    return document.numPages;
  }

  /** Draws one page (1 based) on the canvas; a newer call cancels the one still running. */
  async render(page: number, canvas: HTMLCanvasElement): Promise<void> {
    const turn = ++this.turn;
    if (this.document === null) {
      return;
    }
    const pdfPage = await this.document.getPage(page);
    if (turn !== this.turn) {
      return;
    }
    this.renderTask?.cancel();

    const ratio = window.devicePixelRatio || 1;
    const viewport = pdfPage.getViewport({ scale: PREVIEW_SCALE });
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    canvas.style.width = `${viewport.width}px`;

    this.renderTask = pdfPage.render({
      canvas,
      viewport,
      transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
    });
    try {
      await this.renderTask.promise;
    } catch (error) {
      // A cancelled drawing is expected; only the failure of the latest one matters.
      if (turn === this.turn) {
        throw error;
      }
    }
  }

  /** Cancels the drawing and releases the document and its worker. */
  close(): void {
    this.generation++;
    this.turn++;
    this.renderTask?.cancel();
    this.renderTask = null;
    void this.loadingTask?.destroy();
    this.loadingTask = null;
    this.document = null;
  }
}
