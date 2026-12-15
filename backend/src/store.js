// Local logs.
//  scans.jsonl  every confirmed comic (saved or failed), one JSON object per line. The source of truth.
//  scans.csv    the "notes file": rebuilt from scans.jsonl after every save, so its columns always match
//               the current layout. UTF-8 with BOM and a header row; opens in Excel, imports to Sheets.
//  photos/      small JPEG of each scanned barcode.
// Backups go to BACKUP_DIR (default D:/ORIGIN_backfiles); a failed backup never blocks a save.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { COLUMNS, FUNKO_COLUMNS, toRow, toFunkoRow } = require('./columns');

const dir = () => process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const JSONL = () => path.join(dir(), 'scans.jsonl');
const CSV = () => path.join(dir(), 'scans.csv');
const PHOTOS = () => path.join(dir(), 'photos');
const backupDir = () => process.env.BACKUP_DIR || 'D:/ORIGIN_backfiles';

const cell = (v) => (/[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
// Comics first. Funko rows, when there are any, follow after one blank row under their own header.
const csvText = (rows) => {
  const comics = rows.filter((r) => r.type !== 'funko');
  const funko = rows.filter((r) => r.type === 'funko');
  const lines = [COLUMNS.map(([, h]) => cell(h)), ...comics.map((r) => toRow(r).map(cell))];
  if (funko.length) lines.push([], FUNKO_COLUMNS.map(([, h]) => cell(h)), ...funko.map((r) => toFunkoRow(r).map(cell)));
  return '\uFEFF' + lines.map((l) => l.join(',')).join('\r\n') + '\r\n';
};

function all() {
  if (!fs.existsSync(JSONL())) return [];
  const rows = fs.readFileSync(JSONL(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  // rows saved before ids existed get one, so they can be deleted one by one
  if (rows.some((r) => !r.id)) {
    rows.forEach((r) => { r.id ??= crypto.randomUUID(); });
    atomicWrite(JSONL(), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  }
  return rows;
}

const atomicWrite = (file, text) => {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
};

// Writes a small JPEG sent as a data URL. Returns the file name, or '' if there was none.
function savePhoto(id, dataUrl, suffix = '') {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) return '';
  fs.mkdirSync(PHOTOS(), { recursive: true });
  const name = `${id}${suffix}.jpg`;
  fs.writeFileSync(path.join(PHOTOS(), name), Buffer.from(m[1], 'base64'));
  return name;
}

function add(entry) {
  fs.mkdirSync(dir(), { recursive: true });
  const e = { id: crypto.randomUUID(), ...entry };
  fs.appendFileSync(JSONL(), JSON.stringify(e) + '\n');
  return e;
}

// Flags one logged row as not saved (used if the notes file could not be written after the log was).
function markFailed(id) {
  atomicWrite(JSONL(), all().map((r) => JSON.stringify(r.id === id ? { ...r, saved: false } : r)).join('\n') + '\n');
}

// Stamps rows as exported (downloaded) so History can tell what has not been taken out yet.
function markExported() {
  const rows = all();
  if (!rows.some((r) => r.saved && !r.exportedAt)) return 0;
  const at = new Date().toISOString();
  let n = 0;
  atomicWrite(JSONL(), rows.map((r) => JSON.stringify(r.saved && !r.exportedAt ? (n++, { ...r, exportedAt: at }) : r)).join('\n') + '\n');
  return n;
}

// Deletes one row and its photo. A copy of both goes to BACKUP_DIR/deleted first; throws if that copy fails.
function remove(id) {
  const rows = all();
  const row = rows.find((r) => r.id === id);
  if (!row) return null;
  const dest = path.join(backupDir(), 'deleted');
  fs.mkdirSync(dest, { recursive: true });
  fs.appendFileSync(path.join(dest, 'deleted.jsonl'), JSON.stringify({ ...row, deletedAt: new Date().toISOString() }) + '\n');
  const files = [row.photo, row.coverPhoto].filter(Boolean);
  for (const f of files) {
    if (!fs.existsSync(path.join(PHOTOS(), f))) continue;
    fs.mkdirSync(path.join(dest, 'photos'), { recursive: true });
    fs.copyFileSync(path.join(PHOTOS(), f), path.join(dest, 'photos', f));
  }
  const rest = rows.filter((r) => r.id !== id);
  atomicWrite(JSONL(), rest.length ? rest.map((r) => JSON.stringify(r)).join('\n') + '\n' : '');
  for (const f of files) fs.rmSync(path.join(PHOTOS(), f), { force: true });
  rebuildCsv();
  return row;
}

// Rebuilds scans.csv from the log (saved rows only). Throws if the file cannot be written.
function rebuildCsv() {
  fs.mkdirSync(dir(), { recursive: true });
  atomicWrite(CSV(), csvText(all().filter((r) => r.saved)));
}

// Keeps a second copy of the data and photos in BACKUP_DIR/live. Returns { ok, error? }.
function backupLive() {
  try {
    const live = path.join(backupDir(), 'live');
    fs.mkdirSync(live, { recursive: true });
    for (const f of [JSONL(), CSV()]) if (fs.existsSync(f)) fs.copyFileSync(f, path.join(live, path.basename(f)));
    if (fs.existsSync(PHOTOS())) fs.cpSync(PHOTOS(), path.join(live, 'photos'), { recursive: true });
    return { ok: true, dir: live };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// Copies everything to a dated folder in BACKUP_DIR, checks the copy, then empties the history.
// Throws before deleting anything if the backup cannot be verified.
function clearHistory() {
  const rows = all();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(backupDir(), `cleared-${stamp}`);
  fs.mkdirSync(dest, { recursive: true });
  for (const f of [JSONL(), CSV()]) if (fs.existsSync(f)) fs.copyFileSync(f, path.join(dest, path.basename(f)));
  if (fs.existsSync(PHOTOS())) fs.cpSync(PHOTOS(), path.join(dest, 'photos'), { recursive: true });
  const copied = fs.existsSync(path.join(dest, 'scans.jsonl')) ? fs.readFileSync(path.join(dest, 'scans.jsonl'), 'utf8').split('\n').filter(Boolean).length : 0;
  if (copied !== rows.length) throw new Error(`Backup check failed (${copied} of ${rows.length} rows copied). Nothing was deleted.`);
  const nPhotos = fs.existsSync(PHOTOS()) ? fs.readdirSync(PHOTOS()).length : 0;
  const bPhotos = fs.existsSync(path.join(dest, 'photos')) ? fs.readdirSync(path.join(dest, 'photos')).length : 0;
  if (bPhotos !== nPhotos) throw new Error(`Backup check failed (${bPhotos} of ${nPhotos} photos copied). Nothing was deleted.`);
  fs.rmSync(JSONL(), { force: true });
  fs.rmSync(CSV(), { force: true });
  fs.rmSync(PHOTOS(), { recursive: true, force: true });
  return { cleared: rows.length, photos: nPhotos, backup: dest };
}

module.exports = { add, markFailed, markExported, remove, all, savePhoto, rebuildCsv, backupLive, clearHistory, csvText, csvPath: CSV, photosDir: PHOTOS, backupDir };
