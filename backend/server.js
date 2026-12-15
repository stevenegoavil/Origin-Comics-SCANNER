require('dotenv').config();
const path = require('path');
const express = require('express');
const ExcelJS = require('exceljs');
const gcd = require('./src/gcd');
const barcodeDb = require('./src/barcode');
const sheets = require('./src/sheets');
const store = require('./src/store');
const { COLUMNS, SCAN_METHODS, FUNKO_COLUMNS, FUNKO_METHODS, FUNKO_TYPES, toRow, normalize } = require('./src/columns');

const app = express();
app.use(express.json({ limit: '3mb' }));

// Dev: every /api request with its timing, newest last (kept in memory only)
const reqLog = [];
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/dev/')) return next();
  const t0 = process.hrtime.bigint();
  res.on('finish', () => {
    reqLog.push({ at: new Date().toISOString(), method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, ms: Number(process.hrtime.bigint() - t0) / 1e6 });
    if (reqLog.length > 300) reqLog.shift();
  });
  next();
});
app.get('/api/dev/requests', (_req, res) => res.json({ ok: true, requests: reqLog.slice().reverse() }));
app.use(express.static(path.join(__dirname, 'public')));

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    if (e.retryAfter) res.set('Retry-After', String(e.retryAfter));
    res.status(e.status || 500).json({ ok: false, error: e.message, debug: e.trace ? { gcd: e.trace } : undefined });
  });

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Everything confirmed so far, newest first (for the frontend History tab)
app.get('/api/scans', (_req, res) => res.json({ ok: true, scans: store.all().reverse().map(normalize) }));

app.get('/api/photos/:file', (req, res) => {
  if (!/^[\w-]+\.jpg$/.test(req.params.file)) return res.status(400).end();
  const f = path.join(store.photosDir(), req.params.file);
  if (!require('fs').existsSync(f)) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=31536000, immutable');
  res.sendFile(f);
});

app.get('/api/config', (_req, res) => res.json({ ok: true, backupDir: store.backupDir() }));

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

// Layer 4: save. SUCCESS only after the write resolves.
app.post('/api/save', wrap(async (req, res) => {
  const { photo, coverPhoto, ...body } = req.body || {};
  const d = { ...body, scannedAt: new Date().toISOString() };
  if (!d.series || !d.issue) {
    return res.status(400).json({ ok: false, error: 'series and issue are required' });
  }
  if (!SCAN_METHODS.includes(d.scanMethod)) {
    return res.status(400).json({ ok: false, error: `scanMethod must be one of: ${SCAN_METHODS.join(', ')}` });
  }
  // A comic typed in by hand has no barcode to identify it, so a photo of the cover is required.
  if (d.scanMethod === 'manual' && !/^data:image\/jpeg;base64,/.test(coverPhoto || '')) {
    return res.status(400).json({ ok: false, error: 'A cover photo is required for a manual entry.' });
  }
  const id = require('crypto').randomUUID();
  const entry = normalize({ ...d, id });
  try {
    entry.photo = store.savePhoto(id, photo);
    entry.coverPhoto = store.savePhoto(id, coverPhoto, '-cover');
  } catch (e) {
    entry.photo = entry.photo || '';
    entry.coverPhoto = entry.coverPhoto || '';
  }
  const target = process.env.SAVE_TARGET || 'csv';
  if (target === 'csv') {
    store.add({ ...entry, saved: true });
    try {
      store.rebuildCsv();
    } catch (e) {
      store.markFailed(id);
      return res.status(500).json({ ok: false, error: `Notes file write failed: ${e.message}. Nothing saved.` });
    }
  } else {
    try {
      await sheets.appendRow(toRow(entry));
    } catch (e) {
      store.add({ ...entry, saved: false });
      return res.status(502).json({ ok: false, error: `Sheets write failed: ${e.message}. Nothing saved to the sheet.` });
    }
    store.add({ ...entry, saved: true });
  }
  const backup = store.backupLive();
  const where = target === 'csv' ? 'notes file (scans.csv)' : 'Google Sheets';
  res.json({
    ok: true,
    id,
    backup,
    message: `Saved to ${where}.${backup.ok ? ' Backup copy updated.' : ` Backup FAILED: ${backup.error}`}`,
  });
}));

// ---- Funko Pops ----
// The barcode on the box is kept exactly as read (digits only). Funko rows always go to the notes
// file (scans.csv), whatever SAVE_TARGET is.
const zeroless = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, ''); // a 12 digit and a 13 digit read of one box compare equal

// Saved before? Returns the last record with this barcode so the form can be filled in.
app.get('/api/lookup/funko/:code', (req, res) => {
  const key = zeroless(req.params.code);
  const hits = key ? store.all().filter((r) => r.saved && r.type === 'funko' && zeroless(r.barcode) === key) : [];
  const last = hits[hits.length - 1];
  res.json({
    ok: true,
    count: hits.length,
    record: last ? { name: last.name || '', genre: last.genre || '', paidFor: last.paidFor || '', price: last.price || '', funkoType: last.funkoType || FUNKO_TYPES[0] } : null,
  });
});

app.post('/api/save/funko', wrap(async (req, res) => {
  const { photo, coverPhoto, ...body } = req.body || {};
  const d = { ...body, type: 'funko', scannedAt: new Date().toISOString() };
  if (!String(d.name || '').trim()) return res.status(400).json({ ok: false, error: 'name is required' });
  if (!FUNKO_METHODS.includes(d.scanMethod)) {
    return res.status(400).json({ ok: false, error: `scanMethod must be one of: ${FUNKO_METHODS.join(', ')}` });
  }
  if (d.funkoType && !FUNKO_TYPES.includes(d.funkoType)) {
    return res.status(400).json({ ok: false, error: `funkoType must be one of: ${FUNKO_TYPES.join(', ')}` });
  }
  const id = require('crypto').randomUUID();
  const entry = normalize({ ...d, id });
  try {
    entry.photo = store.savePhoto(id, photo);
    entry.coverPhoto = store.savePhoto(id, coverPhoto, '-cover'); // the photo of the whole Pop
  } catch (e) {
    entry.photo = entry.photo || '';
    entry.coverPhoto = entry.coverPhoto || '';
  }
  store.add({ ...entry, saved: true });
  try {
    store.rebuildCsv();
  } catch (e) {
    store.markFailed(id);
    return res.status(500).json({ ok: false, error: `Notes file write failed: ${e.message}. Nothing saved.` });
  }
  const backup = store.backupLive();
  res.json({
    ok: true,
    id,
    backup,
    message: `Saved to notes file (scans.csv).${backup.ok ? ' Backup copy updated.' : ` Backup FAILED: ${backup.error}`}`,
  });
}));

function savedRows() { return store.all().filter((r) => r.saved); }

app.get('/api/export/csv', (_req, res) => {
  const rows = savedRows();
  if (!rows.length) return res.status(404).json({ ok: false, error: 'Nothing saved yet' });
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="inventory-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(store.csvText(rows));
  store.markExported();
});

// Manual .xlsx dump of everything saved so far, same columns as the notes file
app.get('/api/export/xlsx', wrap(async (_req, res) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Comics');
  ws.columns = COLUMNS.map(([k, h]) => ({ header: h, key: k, width: k === 'title' ? 36 : k === 'creators' || k === 'notes' ? 30 : 16 }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const num = (v) => (v !== '' && v != null && Number.isFinite(Number(v)) ? Number(v) : v);
  const saved = savedRows();
  saved.filter((r) => r.type !== 'funko').forEach((r) => {
    const n = normalize(r);
    ws.addRow({ ...n, price: num(n.price), stock: num(n.stock), grade: num(n.grade) });
  });
  // Funko rows get their own sheet (only once there are some)
  const funko = saved.filter((r) => r.type === 'funko');
  if (funko.length) {
    const wf = wb.addWorksheet('Funko');
    wf.columns = FUNKO_COLUMNS.map(([k, h]) => ({ header: h, key: k, width: k === 'name' ? 36 : k === 'notes' ? 30 : 16 }));
    wf.getRow(1).font = { bold: true };
    wf.views = [{ state: 'frozen', ySplit: 1 }];
    funko.forEach((r) => {
      const n = normalize(r);
      wf.addRow({ ...n, price: num(n.price), stock: num(n.stock) });
    });
  }
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="inventory-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
  store.markExported();
}));

// Deletes one comic from the history (a copy goes to BACKUP_DIR/deleted first).
app.delete('/api/scans/:id', wrap(async (req, res) => {
  let row;
  try { row = store.remove(req.params.id); } catch (e) { return res.status(500).json({ ok: false, error: `${e.message}. Nothing deleted.` }); }
  if (!row) return res.status(404).json({ ok: false, error: 'No such scan' });
  store.backupLive();
  res.json({ ok: true });
}));

// Empties the history (log, notes file, photos) after copying it to BACKUP_DIR and checking the copy.
app.post('/api/history/clear', wrap(async (req, res) => {
  if (!req.body || req.body.confirm !== true) return res.status(400).json({ ok: false, error: 'confirm:true is required' });
  try {
    const r = store.clearHistory();
    res.json({ ok: true, ...r });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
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
