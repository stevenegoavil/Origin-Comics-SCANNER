// Local barcode lookup against the GCD database dump (SQLite). GCD's web API cannot search by
// barcode, so the scanned code is matched here, and only the matching issue ids go on to the API
// for cover and full details.
//
// Config: GCD_DB_PATH = the .db file, or a folder (the newest .db/.sqlite file in it is used).
// Needs Node 22.13+ (built-in node:sqlite). The file is opened read-only and never changed.
const fs = require('fs');
const path = require('path');

const MAX_ROWS = 200;
let state = null; // { file, db, stmts } once opened
let openError = null;

function resolveFile() {
  const p = (process.env.GCD_DB_PATH || '').trim();
  if (!p) return null;
  let st;
  try { st = fs.statSync(p); } catch { throw new Error(`GCD_DB_PATH does not exist: ${p}`); }
  if (st.isFile()) return p;
  const files = fs.readdirSync(p)
    .filter((f) => /\.(db|sqlite3?)$/i.test(f))
    .map((f) => ({ f: path.join(p, f), t: fs.statSync(path.join(p, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  if (!files.length) throw new Error(`No .db or .sqlite file found in GCD_DB_PATH folder: ${p}`);
  return files[0].f;
}

function open() {
  if (state) return state;
  if (openError) throw openError;
  try {
    const file = resolveFile();
    if (!file) return null;
    let DatabaseSync;
    try {
      ({ DatabaseSync } = require('node:sqlite'));
    } catch {
      throw new Error(`Barcode lookup needs Node 22.13 or newer (this is ${process.version}).`);
    }
    const db = new DatabaseSync(file, { readOnly: true });
    // The unary + on the deleted columns stops SQLite choosing the deleted index, which scans every
    // issue; it then uses the barcode index and a lookup reads a handful of pages instead of the file.
    const sel = `
      SELECT i.id, i.number, i.publication_date, i.key_date, i.price, i.page_count,
             i.variant_of_id, i.variant_name, i.barcode,
             s.name AS series_name, s.year_began, p.name AS publisher_name
        FROM gcd_issue i
        JOIN gcd_series s ON s.id = i.series_id
        LEFT JOIN gcd_publisher p ON p.id = s.publisher_id`;
    const order = ' ORDER BY i.barcode, (i.variant_of_id IS NOT NULL), i.id';
    state = {
      file,
      db,
      exact: (n) => db.prepare(`${sel} WHERE +i.deleted = 0 AND +s.deleted = 0 AND i.barcode IN (${Array(n).fill('?').join(',')})${order} LIMIT ${MAX_ROWS + 1}`),
      prefix: (n) => db.prepare(`${sel} WHERE +i.deleted = 0 AND +s.deleted = 0 AND (${Array(n).fill('(i.barcode >= ? AND i.barcode < ?)').join(' OR ')})${order} LIMIT ${MAX_ROWS + 1}`),
      cache: new Map(),
    };
    return state;
  } catch (e) {
    openError = e;
    throw e;
  }
}

// Same shape as normalize() in gcd.js, so the picker treats both alike.
function toMatch(r) {
  const pages = parseFloat(r.page_count);
  return {
    kind: 'issue',
    gcdId: String(r.id),
    series: r.year_began ? `${r.series_name} (${r.year_began} series)` : r.series_name,
    issue: r.number ?? '',
    coverDate: r.publication_date || r.key_date || '',
    publisher: r.publisher_name || '',
    creators: '',
    coverPrice: r.price || '',
    variant: r.variant_name || '',
    variantOf: r.variant_of_id != null,
    pageCount: Number.isFinite(pages) ? String(pages) : '',
    coverUrl: '',
    barcode: r.barcode || '',
  };
}

// UPC-A shows up as 12 digits (GCD) or as 13 with a leading 0 (EAN-13 readers); try both forms.
const forms = (d) => [...new Set([d, d.startsWith('0') ? d.slice(1) : `0${d}`])];
const upper = (p) => p.slice(0, -1) + String.fromCharCode(p.charCodeAt(p.length - 1) + 1);

// code: whatever the scanner or the person typed. Returns { matches, total, matchType, debug }.
//  exact         the full code (main digits + 5-digit add-on) matched
//  upc-only      no add-on was given, so every issue sharing the main code is returned
//  upc-fallback  the full code was not found, so issues sharing its main code are returned
//  none          nothing matched
function lookup(code) {
  const s = open();
  if (!s) return null;
  const digits = String(code || '').replace(/\D/g, '');
  if (digits.length < 8) throw Object.assign(new Error('That does not look like a barcode (too few digits).'), { status: 400 });
  const t0 = Date.now();
  const tried = [];

  const run = (type, values) => {
    const key = `${type}:${values.join(',')}`;
    if (s.cache.has(key)) return s.cache.get(key);
    const rows = type === 'exact'
      ? s.exact(values.length).all(...values)
      : s.prefix(values.length).all(...values.flatMap((v) => [v, upper(v)]));
    if (s.cache.size > 300) s.cache.clear();
    s.cache.set(key, rows);
    return rows;
  };
  const finish = (rows, matchType) => ({
    matches: rows.slice(0, MAX_ROWS).map(toMatch),
    total: Math.min(rows.length, MAX_ROWS),
    truncated: rows.length > MAX_ROWS,
    matchType,
    debug: {
      local: {
        database: path.basename(s.file),
        scanned: String(code),
        digits,
        tried,
        matchType,
        rows: Math.min(rows.length, MAX_ROWS),
        truncated: rows.length > MAX_ROWS,
        ms: Date.now() - t0,
      },
    },
  });

  // A main code is 12 or 13 digits; with a 5-digit add-on it is 17 or 18 (13 or 14 with a 2-digit add-on).
  const hasAddOn = digits.length >= 14;
  const main = hasAddOn ? digits.slice(0, digits.length - (digits.length === 14 || digits.length === 15 ? 2 : 5)) : digits;

  const exactForms = forms(digits);
  tried.push({ step: 'exact', values: exactForms });
  let rows = run('exact', exactForms);
  if (rows.length) return finish(rows, 'exact');

  const mainForms = forms(main);
  tried.push({ step: 'main-code prefix', values: mainForms });
  rows = run('prefix', mainForms);
  if (rows.length) return finish(rows, hasAddOn ? 'upc-fallback' : 'upc-only');
  return finish([], 'none');
}

function status() {
  try {
    const p = (process.env.GCD_DB_PATH || '').trim();
    if (!p) return { configured: false, message: 'Barcode database: GCD_DB_PATH is not set, so barcode scans cannot be matched (use the Cover text or Manual tab).' };
    const s = open();
    const st = fs.statSync(s.file);
    return { configured: true, file: s.file, bytes: st.size, modified: st.mtime.toISOString(), message: `Barcode database: ${path.basename(s.file)} (${(st.size / 1e9).toFixed(1)} GB, modified ${st.mtime.toISOString().slice(0, 10)}).` };
  } catch (e) {
    return { configured: true, error: e.message, message: `Barcode database: could not be opened (${e.message}).` };
  }
}

module.exports = { lookup, status, toMatch };
