// Small JPEGs for the history list: big enough to read a barcode and its numbers, small enough
// to store thousands. About 40 to 90 KB each.
const MAX_SIDE = 900;
const QUALITY = 0.6;

export function canvasToJpeg(source, maxSide = MAX_SIDE) {
  const k = Math.min(1, maxSide / Math.max(source.width, source.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(source.width * k));
  c.height = Math.max(1, Math.round(source.height * k));
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', QUALITY);
  c.width = 0; c.height = 0;
  return url;
}

export async function fileToJpeg(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return canvasToJpeg(bmp);
  } finally {
    bmp.close?.();
  }
}
