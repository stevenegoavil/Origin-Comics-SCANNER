const COLUMNS = [
  ['scannedAt', 'Scanned At'],
  ['series', 'Series'],
  ['issue', 'Issue'],
  ['coverDate', 'Cover Date'],
  ['publisher', 'Publisher'],
  ['creators', 'Creators'],
  ['coverPrice', 'Cover Price'],
  ['variant', 'Variant'],
  ['barcode', 'Barcode'],
  ['gcdId', 'GCD ID'],
  ['scanMethod', 'Scan Method'],
];
const SCAN_METHODS = ['barcode', 'ocr', 'manual'];
const toRow = (d) => COLUMNS.map(([k]) => (d[k] == null ? '' : String(d[k])));
module.exports = { COLUMNS, SCAN_METHODS, toRow };
