// Client for the backend (../backend/server.js). Same-origin /api, proxied in dev.
async function req(path, opts) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) throw new Error(body.error || `${res.status} ${res.statusText}`);
  return body;
}

export const METHODS = ['barcode', 'ocr', 'manual'];

// GCD has no barcode search: returns { supported: false, matches: [] }, so the barcode is kept
// and the details are filled in by hand.
export const lookupBarcode = (code) => req(`/lookup/barcode/${encodeURIComponent(code)}`);
// body: { title, issue?, year? } -> { matches: [{ gcdId, series, issue, coverDate, publisher, ... }] }
export const lookupText = (body) => req('/lookup/text', { method: 'POST', body: JSON.stringify(body) });
// d: { series, issue, coverDate, publisher, creators, coverPrice, variant, barcode, gcdId, scanMethod }
export const saveComic = (d) => req('/save', { method: 'POST', body: JSON.stringify(d) });

// Everything confirmed so far, newest first: [{ ...fields, scanMethod, scannedAt, saved }]
export const listScans = () => req('/scans').then((r) => r.scans);

export const exportUrl = (kind) => `/api/export/${kind}`;

// Public GCD page for an issue, to check a lookup match by eye
export const gcdUrl = (id) => `https://www.comics.org/issue/${encodeURIComponent(id)}/`;
