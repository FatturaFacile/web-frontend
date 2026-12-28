/**
 * Loads pdf.js on first use, so that it stays out of the initial bundle, and points it at the worker the
 * build copies to `assets/pdfjs` (see `angular.json`).
 */
export async function loadPdfJs(): Promise<typeof import('pdfjs-dist')> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'assets/pdfjs/pdf.worker.min.mjs',
    document.baseURI,
  ).toString();
  return pdfjs;
}
