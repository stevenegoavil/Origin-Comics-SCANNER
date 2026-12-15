require('dotenv').config();
const path = require('path');
const express = require('express');
const ExcelJS = require('exceljs');
const gcd = require('./src/gcd');
const barcodeDb = require('./src/barcode');
const sheets = require('./src/sheets');
const store = require('./src/store');
const { COLUMNS, SCAN_METHODS, toRow } = require('./src/columns');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    if (e.retryAfter) res.set('Retry-After', String(e.retryAfter));
    res.status(e.status || 500).json({ ok: false, error: e.message, debug: e.trace ? { gcd: e.trace } : undefined });
  });

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Everything confirmed so far, newest first (for the frontend History tab)
app.get('/api/scans', (_req, res) => res.json({ ok: true, scans: store.all().reverse() }));

// Layer 3: lookups
app.post('/api/lookup/text', wrap(async (req, res) => {
  const { matches, page, total, hasMore, debug } = await gcd.searchByText(req.body || {});
  res.json({ ok: true, matches, page, total, hasMore, debug });
}));

app.get('/api/lookup/barcode/:code', wrap(async (req, res) => {
  const r = barcodeDb.lookup(req.params.code);
  if (!r) {
    return res.json({ ok: true, supported: false, matches: [], total: 0, matchType: 'none',
      reason: 'GCD_DB_PATH is not set in backend/.env, so barcodes cannot be matched.', barcode: req.params.code });
  }
  res.json({ ok: true, supported: true, ...r, barcode: req.params.code });
}));

app.get('/api/issue/:id', wrap(async (req, res) => {
  const { issue, debug } = await gcd.getIssue(req.params.id);
  res.json({ ok: true, issue, debug });
}));

// Issue plus the publisher's name (resolved through the series record). Used when you pick a match.
app.get('/api/issue/:id/full', wrap(async (req, res) => {
  const { issue, debug } = await gcd.getIssueFull(req.params.id);
  res.json({ ok: true, issue, debug });
}));

// Dev: the last GCD requests with the raw responses, newest first (no credentials in them)
app.get('/api/dev/lookups', (_req, res) => res.json({ ok: true, lookups: gcd.getTraces() }));

// Layer 4: save. SUCCESS only after the Sheets write resolves.
app.post('/api/save', wrap(async (req, res) => {
  const d = { ...(req.body || {}), scannedAt: new Date().toISOString() };
  if (!d.series || !d.issue) {
    return res.status(400).json({ ok: false, error: 'series and issue are required' });
  }
  if (!SCAN_METHODS.includes(d.scanMethod)) {
    return res.status(400).json({ ok: false, error: `scanMethod must be one of: ${SCAN_METHODS.join(', ')}` });
  }
  const target = process.env.SAVE_TARGET || 'csv';
  if (target === 'csv') {
    try {
      store.appendCsv(toRow(d));
    } catch (e) {
      store.add({ ...d, saved: false });
      return res.status(500).json({ ok: false, error: `Notes file write failed: ${e.message}. Nothing saved.` });
    }
    store.add({ ...d, saved: true });
    return res.json({ ok: true, message: 'Saved to notes file (scans.csv)' });
  }
  try {
    await sheets.appendRow(toRow(d));
  } catch (e) {
    store.add({ ...d, saved: false });
    return res.status(502).json({ ok: false, error: `Sheets write failed: ${e.message}. Nothing saved to the sheet.` });
  }
  store.add({ ...d, saved: true });
  res.json({ ok: true, message: 'Saved to Google Sheets' });
}));

app.get('/api/export/csv', (_req, res) => {
  const f = store.csvPath();
  if (!require('fs').existsSync(f)) return res.status(404).json({ ok: false, error: 'No notes file yet' });
  res.download(f, 'scans.csv');
});

// Fallback: manual .xlsx dump of everything confirmed this far
app.get('/api/export/xlsx', wrap(async (_req, res) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Comics');
  ws.columns = [...COLUMNS.map(([k, h]) => ({ header: h, key: k, width: 18 })), { header: 'In Sheet', key: 'saved', width: 10 }];
  store.all().forEach((r) => ws.addRow({ ...r, saved: r.saved ? 'yes' : 'no' }));
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', 'attachment; filename="comics-export.xlsx"');
  await wb.xlsx.write(res);
  res.end();
}));

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Ero Jiji Comics-SCAN on :${PORT}`);
    console.log(`Saving to: ${process.env.SAVE_TARGET || 'csv'}${(process.env.SAVE_TARGET || 'csv') === 'csv' ? ' (data/scans.csv)' : ''}`);
    console.log(barcodeDb.status().message);
    gcd.checkLogin().then(console.log);
  });
}
module.exports = app;
