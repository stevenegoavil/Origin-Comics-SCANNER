import { logRequest } from '@/lib/timing';

// Client for the backend (../backend/server.js). Same-origin /api, proxied in dev.
async function req(path, opts) {
  const t0 = performance.now();
  const out = opts?.body ? String(opts.body).length : 0;
  let res; let text = '';
  try {
    res = await fetch(`/api${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    });
    text = await res.text();
  } catch (e) {
    logRequest({ method: opts?.method || 'GET', path, status: 0, ms: Math.round(performance.now() - t0), bytesOut: out, bytesIn: 0, error: e.message });
    throw e;
  }
  logRequest({ method: opts?.method || 'GET', path, status: res.status, ms: Math.round(performance.now() - t0), bytesOut: out, bytesIn: text.length });
  let body = {};
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok || body.ok === false) {
    const e = new Error(body.error || `${res.status} ${res.statusText}`);
    e.debug = body.debug; // raw GCD request/response when the backend has it
    e.httpStatus = res.status;
    throw e;
  }
  return body;
}


// GCD has no barcode search: returns { supported: false, matches: [] }, so the barcode is kept
// and the details are filled in by hand.
export const lookupBarcode = (code) => req(`/lookup/barcode/${encodeURIComponent(code)}`);
// body: { title, issue?, year? } -> { matches: [{ gcdId, series, issue, coverDate, publisher, ... }] }
export const lookupText = (body) => req('/lookup/text', { method: 'POST', body: JSON.stringify(body) });
// One GCD issue by id: { issue: { gcdId, series, issue, coverDate, price, barcode, coverUrl, ... } }
export const lookupIssue = (id) => req(`/issue/${encodeURIComponent(id)}`);
// Same, plus the publisher's name (extra GCD requests through the series record)
export const lookupIssueFull = (id) => req(`/issue/${encodeURIComponent(id)}/full`);
// d: the fields in lib/fields.js plus scanMethod and an optional photo (small JPEG data URL)
export const saveComic = (d) => req('/save', { method: 'POST', body: JSON.stringify(d) });

// Funko: has this barcode been saved before? { count, record: { name, genre, paidFor, price } | null }
export const lookupFunko = (code) => req(`/lookup/funko/${encodeURIComponent(code)}`);
// d: the fields in FUNKO_EMPTY plus scanMethod and an optional photo (small JPEG data URL)
export const saveFunko = (d) => req('/save/funko', { method: 'POST', body: JSON.stringify(d) });

// Everything confirmed so far, newest first: [{ ...fields, scanMethod, scannedAt, saved }]
export const listScans = () => req('/scans').then((r) => r.scans);

// Dev: last GCD requests with raw responses, newest first
export const devLookups = () => req('/dev/lookups').then((r) => r.lookups);

export const exportUrl = (kind) => `/api/export/${kind}`;
export const photoUrl = (name) => `/api/photos/${encodeURIComponent(name)}`;

// Where backups are written (set by BACKUP_DIR in backend/.env)
export const getConfig = () => req('/config');
// Copies everything to the backup folder, checks the copy, then empties the history
export const clearHistory = () => req('/history/clear', { method: 'POST', body: JSON.stringify({ confirm: true }) });
// Deletes one comic and its photo (a copy is kept in the backup folder)
export const deleteScan = (id) => req(`/scans/${encodeURIComponent(id)}`, { method: 'DELETE' });
// Dev: every request the backend handled, with timing, newest first
export const devRequests = () => req('/dev/requests').then((r) => r.requests);

// Public GCD page for an issue, to check a lookup match by eye
export const gcdUrl = (id) => `https://www.comics.org/issue/${encodeURIComponent(id)}/`;
