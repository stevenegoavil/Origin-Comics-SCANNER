import { BrowserMultiFormatReader } from '@zxing/library';

// Reads a barcode from a photo. Works on plain http, unlike live camera scanning.
export async function decodePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const result = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
    return result.getText();
  } catch {
    throw new Error('No barcode found in that photo. Get closer, keep it flat and in focus, or enter it by hand.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
