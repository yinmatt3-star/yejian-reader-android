import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const assetBase = new URL('pdfjs/', document.baseURI).href;

export const pdfOptions = {
  cMapUrl: `${assetBase}cmaps/`,
  cMapPacked: true,
  standardFontDataUrl: `${assetBase}standard_fonts/`,
  useSystemFonts: true,
};

export function getPdfDocument(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  return pdfjsLib.getDocument({ ...pdfOptions, data: bytes.slice(0) }).promise;
}

export async function makePdfCover(data, title, author) {
  let doc;
  try {
    doc = await getPdfDocument(data);
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = 500 / base.width;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    const cover = canvas.toDataURL('image/jpeg', 0.86);
    const info = await doc.getMetadata().catch(() => null);
    return {
      cover,
      pageCount: doc.numPages,
      title: info?.info?.Title?.trim() || title,
      author: info?.info?.Author?.trim() || author,
      description: info?.info?.Subject?.trim() || '',
    };
  } finally {
    await doc?.destroy?.();
  }
}
