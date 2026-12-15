// One list drives the notes file (.csv), the .xlsx export and the History tab.
// The first six columns follow the customer's Comics Inventory sheet (Title, Signed by, Payed for,
// Price, Stock, Notes) so rows paste straight into his file. To add a field: add it here and in
// frontend/src/lib/fields.js.
// The last column, ID, is the row's reference number: its photos are photos/<ID>.jpg (barcode) and
// photos/<ID>-cover.jpg (cover, or the whole Pop), so exports and photos can be matched later (e.g. in SQL).
const isYes = (v) => v === true || /^(true|yes)$/i.test(String(v));

const COLUMNS = [
  ['title', 'Title'],
  ['signedBy', 'Signed by'],
  ['paidFor', 'Payed for ($)'],
  ['price', 'Price ($)'],
  ['stock', 'Stock'],
  ['notes', 'Notes'],
  ['scannedAt', 'Date Added'],
  ['signed', 'Signed'],
  ['graded', 'Graded'],
  ['gradedBy', 'Graded by'],
  ['grade', 'Grade'],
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
  ['scanMethod', 'Scan Method'],
  ['gcdId', 'GCD ID'],
  ['id', 'ID'],
];

// barcode-photo: photo of the barcode. barcode-live: live camera. barcode-typed: number typed in.
// manual: entered by hand. barcode / ocr are older rows (kept readable, no longer offered).
const SCAN_METHODS = ['barcode-photo', 'barcode-live', 'barcode-typed', 'manual', 'barcode', 'ocr'];

const FLAGS = ['signed', 'graded', 'wallBook'];

// Funko Pops. Same first columns as the customer's Funko tabs (Funko Name, Genre, Payed for, Price,
// Stock, Notes). The barcode is kept exactly as read from the box (digits only, no add-on).
// To add a field: add it here and in frontend/src/lib/fields.js (FUNKO_EMPTY).
const FUNKO_COLUMNS = [
  ['name', 'Funko Name'],
  ['genre', 'Genre'],
  ['paidFor', 'Payed for ($)'],
  ['price', 'Price ($)'],
  ['stock', 'Stock'],
  ['notes', 'Notes'],
  ['funkoType', 'Type'],
  ['scannedAt', 'Date Added'],
  ['barcode', 'Barcode'],
  ['scanMethod', 'Scan Method'],
  ['id', 'ID'],
];
// Sizes and kinds the shop carries. The first is the default. Keep in step with FUNKO_TYPES in frontend/src/lib/fields.js.
const FUNKO_TYPES = ['Regular', '6" Super Sized', '10" Jumbo', '18" Jumbo', 'Deluxe', '2-pack', '3-pack', '4-pack', 'Pop Rides', 'Pop Town', 'Pop Moment', 'Minis'];
const FUNKO_METHODS = ['barcode-photo', 'barcode-live', 'barcode-typed', 'manual'];

function normalizeFunko(d) {
  const out = { ...d, type: 'funko', barcode: String(d.barcode || '').replace(/\D/g, '') };
  if (out.stock == null || out.stock === '') out.stock = '1';
  if (!out.funkoType) out.funkoType = FUNKO_TYPES[0]; // rows saved before Type existed count as Regular
  return out;
}

const toFunkoRow = (d) => {
  const n = normalizeFunko(d);
  return FUNKO_COLUMNS.map(([k]) => (n[k] == null ? '' : String(n[k])));
};

// A scan can arrive as one long number: 12/13 digit code + 5 digit add-on (or 2 digit).
function splitBarcode(barcode, addOn) {
  const d = String(barcode || '').replace(/\D/g, '');
  const a = String(addOn || '').replace(/\D/g, '');
  if (a) {
    // a full 17/18 digit number that already ends with this add-on: drop the add-on from the main code
    const cut = a.length;
    const long = d.length === 12 + cut || d.length === 13 + cut;
    return { barcode: long && d.endsWith(a) ? d.slice(0, -cut) : d, addOn: a };
  }
  if (d.length === 17 || d.length === 18) return { barcode: d.slice(0, d.length - 5), addOn: d.slice(-5) };
  if (d.length === 14 || d.length === 15) return { barcode: d.slice(0, d.length - 2), addOn: d.slice(-2) }; // 2 digit add-on
  return { barcode: d, addOn: '' };
}

const titleOf = (d) => (d.series ? `${d.series}${d.issue ? ` #${d.issue}` : ''}${d.variant ? ` ${d.variant}` : ''}` : '');

// Fills derived fields; safe on old rows that lack the new ones.
function normalize(d) {
  if (d.type === 'funko') return normalizeFunko(d);
  const out = { ...d, ...splitBarcode(d.barcode, d.addOn) };
  FLAGS.forEach((k) => { out[k] = isYes(d[k]); });
  if (out.stock == null || out.stock === '') out.stock = '1';
  out.title = titleOf(out);
  return out;
}

const toRow = (d) => {
  const n = normalize(d);
  return COLUMNS.map(([k]) => (FLAGS.includes(k) ? (n[k] ? 'TRUE' : 'FALSE') : n[k] == null ? '' : String(n[k])));
};

module.exports = { COLUMNS, SCAN_METHODS, toRow, normalize, splitBarcode, FUNKO_COLUMNS, FUNKO_METHODS, FUNKO_TYPES, toFunkoRow };
