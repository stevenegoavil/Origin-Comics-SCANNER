// The fields of one comic row. Keep in step with backend/src/columns.js.
// To add a field: add it to EMPTY here, to the form in ScanPage.jsx (Review), and to COLUMNS in the backend.
export const EMPTY = {
  series: '', issue: '', coverDate: '', publisher: '', creators: '', coverPrice: '', variant: '',
  barcode: '', addOn: '', gcdId: '', coverUrl: '',
  signed: false, signedBy: '', graded: false, gradedBy: '', grade: '', wallBook: false,
  paidFor: '', price: '', stock: '1', notes: '',
};

// The fields of one Funko row. Keep in step with FUNKO_COLUMNS in backend/src/columns.js.
// The barcode is stored exactly as read from the box.
// Sizes and kinds the shop carries; the first is the default. Keep in step with FUNKO_TYPES in backend/src/columns.js.
export const FUNKO_TYPES = ['Regular', '6" Super Sized', '10" Jumbo', '18" Jumbo', 'Deluxe', '2-pack', '3-pack', '4-pack', 'Pop Rides', 'Pop Town', 'Pop Moment', 'Minis'];
export const FUNKO_EMPTY = { name: '', genre: '', barcode: '', paidFor: '', price: '', stock: '1', notes: '', funkoType: FUNKO_TYPES[0] };

// How a row was entered. Older rows may say 'barcode' or 'ocr'.
export const METHOD_LABEL = {
  'barcode-photo': 'barcode photo',
  'barcode-live': 'barcode scan',
  'barcode-typed': 'barcode typed',
  manual: 'manually inputted',
  barcode: 'barcode',
  ocr: 'cover text',
};

// 12/13 digit code plus an optional 5 digit add-on. A scan can arrive as one 17/18 digit number.
export function splitBarcode(barcode, addOn) {
  const d = String(barcode || '').replace(/\D/g, '');
  const a = String(addOn || '').replace(/\D/g, '');
  if (a) {
    // a full 17/18 digit number that already ends with this add-on: drop the add-on from the main code
    const long = d.length === 17 || d.length === 18;
    return { barcode: long && d.endsWith(a) ? d.slice(0, -5) : d, addOn: a };
  }
  if (d.length === 17 || d.length === 18) return { barcode: d.slice(0, d.length - 5), addOn: d.slice(-5) };
  if (d.length === 14 || d.length === 15) return { barcode: d.slice(0, d.length - 2), addOn: d.slice(-2) }; // 2 digit add-on
  return { barcode: d, addOn: '' };
}

export const withSplitBarcode = (f) => ({ ...f, ...splitBarcode(f.barcode, f.addOn) });
