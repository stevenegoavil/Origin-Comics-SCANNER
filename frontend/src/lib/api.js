// Client for the backend (../backend/server.js). Same-origin /api, proxied in dev.
async function req(path, opts) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) {
    const e = new Error(body.error || `${res.status} ${res.statusText}`);
    e.debug = body.debug; // raw GCD request/response when the backend has it
    e.httpStatus = res.status;
    throw e;
  }
  return body;
}

export const METHODS = ['barcode', 'ocr', 'manual'];

// GCD has no barcode search: returns { supported: false, matches: [] }, so the barcode is kept
// and the details are filled in by hand.
export const lookupBarcode = (code) => req(`/lookup/barcode/${encodeURIComponent(code)}`);
// body: { title, issue?, year? } -> { matches: [{ gcdId, series, issue, coverDate, publisher, ... }] }
export const lookupText = (body) => req('/lookup/text', { method: 'POST', body: JSON.stringify(body) });
// One GCD issue by id: { issue: { gcdId, series, issue, coverDate, price, barcode, coverUrl, ... } }
export const lookupIssue = (id) => req(`/issue/${encodeURIComponent(id)}`);
// Same, plus the publisher's name (extra GCD requests through the series record)
export const lookupIssueFull = (id) => req(`/issue/${encodeURIComponent(id)}/full`);
// d: { series, issue, coverDate, publisher, creators, coverPrice, variant, barcode, gcdId, scanMethod }
export const saveComic = (d) => req('/save', { method: 'POST', body: JSON.stringify(d) });

// Everything confirmed so far, newest first: [{ ...fields, scanMethod, scannedAt, saved }]
export const listScans = () => req('/scans').then((r) => r.scans);

// Dev: last GCD requests with raw responses, newest first
export const devLookups = () => req('/dev/lookups').then((r) => r.lookups);

export const exportUrl =(kind) => `/api/export/${kind}`;

// Public GCD page for an issue, to check a lookup match by eye
export const gcdUrl = (id) => `https://www.comics.org/issue/${encodeURIComponent(id)}/`;
