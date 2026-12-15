import { readBarcodes, prepareZXingModule } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

// The wasm file ships with the app (no CDN needed). The old @zxing/library cannot read the
// 5-digit add-on printed beside a comic's UPC; zxing-cpp can.
prepareZXingModule({
  overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
});

const OPTIONS = { formats: ['EAN-13', 'UPC-A', 'EAN-8', 'UPC-E'], eanAddOnSymbol: 'Read', tryHarder: true, maxNumberOfSymbols: 4 };

// Splits what was read into the main code and the add-on. A UPC-A read as EAN-13 starts with 0.
export function splitCode(text) {
  const d = String(text || '').replace(/\D/g, '');
  if (d.length === 18 || d.length === 17) {
    const cut = d.length - 5;
    return { main: d.slice(0, cut), addOn: d.slice(cut), full: d };
  }
  if (d.length === 14 || d.length === 15) {
    const cut = d.length - 2;
    return { main: d.slice(0, cut), addOn: d.slice(cut), full: d };
  }
  return { main: d, addOn: '', full: d };
}

// Best code in a set of results: one with an add-on wins over one without.
function best(results) {
  const parts = results.map((r) => splitCode(r.text)).filter((p) => p.main.length >= 8);
  return parts.sort((a, b) => b.addOn.length - a.addOn.length)[0] ?? null;
}

// ImageData (a video frame) or a Blob. Returns { main, addOn, full } or null.
export async function readCode(input) {
  return best(await readBarcodes(input, OPTIONS));
}

// A phone photo is 12 MP or more. Decoding it at full size can run a phone browser out of memory
// (the page then reloads and everything on screen disappears), so the photo is shrunk first.
async function photoData(file, maxSide) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k));
    const h = Math.max(1, Math.round(bmp.height * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    c.width = 0; c.height = 0;
    return data;
  } finally {
    bmp.close?.();
  }
}

// Reads a barcode from a photo. Tries a few sizes, since the add-on reads best at different scales.
// Returns the first read that includes the add-on, otherwise the main code alone.
// A comic needs the add-on too, so it keeps trying sizes for one. A Funko has none: { addOn: false } takes the first read.
export async function decodePhoto(file, log, { addOn = true } = {}) {
  let mainOnly = null;
  for (const side of [1600, 1100, 2200]) {
    log?.(`Reading photo at ${side}px…`);
    const p = await readCode(await photoData(file, side)).catch(() => null);
    if (p && (!addOn || p.addOn)) return p;
    mainOnly ??= p;
  }
  if (mainOnly) return mainOnly;
  throw new Error('No barcode found in that photo. Get closer, keep it flat and in focus, or type the number in.');
}
