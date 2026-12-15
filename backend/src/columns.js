// One list drives the notes file (.csv), the .xlsx export and the History tab.
// The first six columns follow the customer's Comics Inventory sheet (Title, Signed by, Payed for,
// Price, Stock, Notes) so rows paste straight into his file. To add a field: add it here and in
// frontend/src/lib/fields.js.
const yes = (v) => (v === true || v === 'true' || v === 'yes' || v === 'Yes' ? 'Yes' : '');

const COLUMNS = [
  ['title', 'Title'],
  ['signedBy', 'Signed by'],
  ['paidFor', 'Payed for ($)'],
  ['price', 'Price ($)'],
  ['stock', 'Stock'],
  ['notes', 'Notes'],
  ['grade', 'Grade'],
  ['gradedBy', 'Graded by'],
  ['scannedAt', 'Date Added'],
  ['signed', 'Signed'],
  ['graded', 'Graded'],
  ['wallBook', 'Wall Book'],
  ['series', 'Series'],
  ['issue', 'Issue'],
  ['coverDate', 'Cover Date'],
  ['publisher', 'Publisher'],
  ['creators', 'Creators'],
  ['coverPrice', 'Cover Price'],
  ['variant', 'Variant'],
  ['barcode', 'Barcode'],
  ['addOn', 'Add-on'],
  ['gcdId', 'GCD ID'],
  ['scanMethod', 'Scan Method'],
];

// barcode-photo: photo of the barcode. barcode-live: live camera. barcode-typed: number typed in.
// manual: entered by hand. barcode / ocr are older rows (kept readable, no longer offered).
const SCAN_METHODS = ['barcode-photo', 'barcode-live', 'barcode-typed', 'manual', 'barcode', 'ocr'];

const FLAGS = ['signed', 'graded', 'wallBook'];

// A scan can arrive as one long number: 12/13 digit code + 5 digit add-on.
function splitBarcode(barcode, addOn) {
  const d = String(barcode || '').replace(/\D/g, '');
  const a = String(addOn || '').replace(/\D/g, '');
  if (a) {
    // a full 17/18 digit number that already ends with this add-on: drop the add-on from the main code
    const long = d.length === 17 || d.length === 18;
    return { barcode: long && d.endsWith(a) ? d.slice(0, -5) : d, addOn: a };
  }
  if (d.length === 17 || d.length === 18) return { barcode: d.slice(0, d.length - 5), addOn: d.slice(-5) };
  return { barcode: d, addOn: '' };
}

const titleOf = (d) => (d.series ? `${d.series}${d.issue ? ` #${d.issue}` : ''}${d.variant ? ` ${d.variant}` : ''}` : '');

// Fills derived fields; safe on old rows that lack the new ones.
function normalize(d) {
  const out = { ...d, ...splitBarcode(d.barcode, d.addOn) };
  FLAGS.forEach((k) => { out[k] = yes(d[k]); });
  if (out.stock == null || out.stock === '') out.stock = '1';
  out.title = titleOf(out);
  return out;
}

const toRow = (d) => {
  const n = normalize(d);
  return COLUMNS.map(([k]) => (n[k] == null ? '' : String(n[k])));
};

module.exports = { COLUMNS, SCAN_METHODS, toRow, normalize, splitBarcode };
