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
  ['source', 'Source'],
];
const toRow = (d) => COLUMNS.map(([k]) => (d[k] == null ? '' : String(d[k])));
module.exports = { COLUMNS, toRow };
