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

/**
 * Where pdf.js fetches what some documents need and the worker does not carry: character maps (CJK text), standard
 * fonts, colour profiles and the WebAssembly image decoders of scans. Without them those pages come out blank.
 */
export function pdfDocumentAssets(): {
  cMapUrl: string;
  iccUrl: string;
  standardFontDataUrl: string;
  wasmUrl: string;
} {
  const folder = (name: string) => new URL(`assets/pdfjs/${name}/`, document.baseURI).toString();
  return {
    cMapUrl: folder('cmaps'),
    iccUrl: folder('iccs'),
    standardFontDataUrl: folder('standard_fonts'),
    wasmUrl: folder('wasm'),
  };
}
