import { Service } from '@angular/core';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { loadPdfJs, pdfDocumentAssets } from '../../../shared/utils/pdfjs-loader';
import { renderLine } from './editor-images';
import type { Box, FieldValue, FieldWidget, Matrix, PdfPage, TextRun } from './editor-model';
import type { ExportPlan, ExportResult } from './pdf-lib-tools';
import { pageWidgets, unifyCheckBoxes, WidgetAnnotation } from './pdf-widgets';
import { groupTextRuns, TextFragment } from './text-runs';

export const MAX_PDF_BYTES = 50 * 1024 * 1024;

/** The widest a page is shown, in CSS pixels. */
export const PAGE_MAX_WIDTH = 900;
const MAX_PIXEL_RATIO = 2;
/** Larger canvases are refused by some browsers. */
const MAX_CANVAS_PIXELS = 16_000_000;

export type OpenFailure = 'too_large' | 'not_pdf' | 'encrypted' | 'invalid' | 'xfa' | 'protected';

export class PdfOpenError extends Error {
  constructor(readonly reason: OpenFailure) {
    super(reason);
    this.name = 'PdfOpenError';
  }
}

export interface OpenedPdf {
  pages: PdfPage[];
  widgets: FieldWidget[];
  values: Record<string, FieldValue>;
  signed: boolean;
}

/**
 * The open document: reads it with pdf.js, checks and rewrites it with pdf-lib. Both libraries are loaded on first
 * use and the file stays in the browser. Provide it on the editor component, one instance per editor.
 */
@Service()
export class PdfEditorDocument {
  private loadingTask: PDFDocumentLoadingTask | null = null;
  private document: PDFDocumentProxy | null = null;
  private data: Uint8Array | null = null;
  private readonly renderTasks = new Map<HTMLCanvasElement, RenderTask>();
  private generation = 0;

  /**
   * Opens a file, or rejects with a {@link PdfOpenError} and leaves the current one open. Resolves with null when
   * another file replaced it in the meantime.
   */
  async open(file: Blob): Promise<OpenedPdf | null> {
    const generation = ++this.generation;
    if (file.size > MAX_PDF_BYTES) {
      throw new PdfOpenError('too_large');
    }
    const data = new Uint8Array(await file.arrayBuffer());
    if (!new TextDecoder('latin1').decode(data.subarray(0, 1024)).includes('%PDF-')) {
      throw new PdfOpenError('not_pdf');
    }
    const pdfjs = await loadPdfJs();
    // pdf.js takes ownership of the bytes it is given.
    const task = pdfjs.getDocument({ data: data.slice(), ...pdfDocumentAssets() });
    try {
      const opened = await this.read(task, data);
      if (generation !== this.generation) {
        void task.destroy();
        return null;
      }
      this.release();
      this.loadingTask = task;
      this.document = await task.promise;
      this.data = data;
      return opened;
    } catch (error) {
      void task.destroy();
      if (error instanceof PdfOpenError) {
        throw error;
      }
      const name = (error as { name?: string } | null)?.name;
      throw new PdfOpenError(name === 'PasswordException' ? 'encrypted' : 'invalid');
    }
  }

  /** Draws one page (0 based) sharp enough for the widest it is shown. */
  async render(index: number, canvas: HTMLCanvasElement): Promise<void> {
    const document = this.document;
    if (document === null) {
      return;
    }
    const page = await document.getPage(index + 1);
    if (document !== this.document) {
      return;
    }
    const size = page.getViewport({ scale: 1 });
    const scale = Math.min(
      (PAGE_MAX_WIDTH / size.width) * Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO),
      Math.sqrt(MAX_CANVAS_PIXELS / (size.width * size.height)),
    );
    const viewport = page.getViewport({ scale });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    this.renderTasks.get(canvas)?.cancel();
    const task = page.render({ canvas, viewport });
    this.renderTasks.set(canvas, task);
    try {
      await task.promise;
    } catch (error) {
      // A cancelled drawing is expected.
      if ((error as { name?: string } | null)?.name !== 'RenderingCancelledException') {
        throw error;
      }
    }
  }

  /** The lines of a page that can be rewritten. */
  async textRuns(index: number): Promise<TextRun[]> {
    const document = this.document;
    if (document === null) {
      return [];
    }
    const pdfjs = await loadPdfJs();
    const page = await document.getPage(index + 1);
    // Loads the fonts, whose names tell bold and italic apart.
    await page.getOperatorList();
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const fragments: TextFragment[] = [];
    for (const item of content.items) {
      if (!('str' in item)) {
        continue;
      }
      const style = content.styles[item.fontName];
      const font = page.commonObjs.has(item.fontName)
        ? (page.commonObjs.get(item.fontName) as { name?: string } | null)
        : null;
      fragments.push({
        text: item.str,
        transform: pdfjs.Util.transform(viewport.transform, item.transform) as unknown as Matrix,
        width: item.width,
        fontName: font?.name ?? item.fontName,
        cssFamily: style?.fontFamily ?? '',
        ascent: style?.ascent ?? NaN,
        descent: style?.descent ?? NaN,
        vertical: style?.vertical === true,
      });
    }
    return groupTextRuns(index, fragments);
  }

  /** False for a document without any text, such as a scan. */
  async hasText(): Promise<boolean> {
    for (let index = 0; index < (this.document?.numPages ?? 0); index++) {
      if ((await this.textRuns(index)).length > 0) {
        return true;
      }
    }
    return false;
  }

  async export(plan: ExportPlan): Promise<ExportResult> {
    if (this.data === null) {
      throw new Error('No document is open.');
    }
    const { exportPdf } = await import('./pdf-lib-tools');
    return exportPdf(this.data, plan, renderLine);
  }

  /** Releases the document and its worker. */
  close(): void {
    this.generation++;
    this.release();
  }

  private release(): void {
    for (const task of this.renderTasks.values()) {
      task.cancel();
    }
    this.renderTasks.clear();
    // PDFDocumentProxy has no destroy() of its own: the loading task releases the document.
    void this.loadingTask?.destroy();
    this.loadingTask = null;
    this.document = null;
    this.data = null;
  }

  private async read(task: PDFDocumentLoadingTask, data: Uint8Array): Promise<OpenedPdf> {
    const document = await task.promise;
    if (document.isPureXfa) {
      throw new PdfOpenError('xfa');
    }
    const { inspectPdf } = await import('./pdf-lib-tools');
    const inspection = await inspectPdf(data);
    if (inspection.encrypted) {
      throw new PdfOpenError('protected');
    }
    const pages: PdfPage[] = [];
    const widgets: FieldWidget[] = [];
    const annotations: WidgetAnnotation[] = [];
    let values: Record<string, FieldValue> = {};
    for (let index = 0; index < document.numPages; index++) {
      const page = await document.getPage(index + 1);
      const viewport = page.getViewport({ scale: 1 });
      pages.push({
        index,
        width: viewport.width,
        height: viewport.height,
        transform: [...viewport.transform] as unknown as Matrix,
      });
      const found = (await page.getAnnotations()) as WidgetAnnotation[];
      const toBox = (rect: number[]): Box => {
        const [a, b] = viewport.convertToViewportPoint(rect[0], rect[1]) as number[];
        const [c, d] = viewport.convertToViewportPoint(rect[2], rect[3]) as number[];
        return {
          x: Math.min(a, c),
          y: Math.min(b, d),
          width: Math.abs(c - a),
          height: Math.abs(d - b),
        };
      };
      const read = pageWidgets(found, index, toBox);
      annotations.push(...found);
      widgets.push(...read.widgets);
      // A field repeated on several pages is checked when any of its boxes is.
      for (const [name, value] of Object.entries(read.values)) {
        if (values[name] === undefined || values[name] === false || values[name] === '') {
          values = { ...values, [name]: value };
        }
      }
    }
    const unified = unifyCheckBoxes(widgets, values, annotations);
    return {
      pages,
      widgets: unified.widgets,
      values: { ...unified.values },
      signed: inspection.signed,
    };
  }
}
