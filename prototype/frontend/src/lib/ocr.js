import { createWorker } from 'tesseract.js';

// Reads raw cover text from an image. Parsing title/issue/date out of it is a best guess
// and always goes through the review form before saving.
export async function readCover(image) {
  const worker = await createWorker('eng');
  try {
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

export function guessFields(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const issue = text.match(/(?:#|No\.?\s*)(\d{1,4})/i)?.[1] ?? '';
  const coverDate = text.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}\b/i)?.[0] ?? '';
  return { series: lines[0] ?? '', issue, coverDate };
}
