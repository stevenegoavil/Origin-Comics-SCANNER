const assert = require('assert');
const http = require('http');
const app = require('../server');
const sheets = require('../src/sheets');

const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ero-'));

const srv = http.createServer(app).listen(0, async () => {
  const port = srv.address().port;
  const call = async (method, p, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    return { status: r.status, body: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.arrayBuffer() };
  };
  try {
    process.env.SAVE_TARGET = 'sheets';
    // Sheets not connected -> ERROR, never success
    let r = await call('POST', '/api/save', { series: 'X-Men', issue: '1', scanMethod: 'barcode' });
    assert.strictEqual(r.status, 502); assert.strictEqual(r.body.ok, false);
    // Sheets OK -> SUCCESS
    sheets.appendRow = async () => {};
    r = await call('POST', '/api/save', { series: 'X-Men', issue: '1', scanMethod: 'barcode' });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.ok, true);
    // Validation
    r = await call('POST', '/api/save', { series: 'X-Men' });
    assert.strictEqual(r.status, 400);
    // scanMethod must be barcode / ocr / manual
    r = await call('POST', '/api/save', { series: 'X-Men', issue: '1', scanMethod: 'guess' });
    assert.strictEqual(r.status, 400);
    r = await call('POST', '/api/save', { series: 'X-Men', issue: '1' });
    assert.strictEqual(r.status, 400);
    for (const m of ['ocr', 'manual']) {
      r = await call('POST', '/api/save', { series: 'X-Men', issue: '1', scanMethod: m });
      assert.strictEqual(r.status, 200);
    }
    // Notes file (csv) target
    process.env.SAVE_TARGET = 'csv';
    const csvFile = path.join(process.env.DATA_DIR, 'scans.csv');
    r = await call('POST', '/api/save', { series: 'Spider-Man, Amazing', issue: '300', publisher: 'Marvel "Comics"', scanMethod: 'manual' });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.ok, true);
    let lines = fs.readFileSync(csvFile, 'utf8').replace(/\r\n$/, '').split('\r\n');
    assert.strictEqual(lines.length, 2);
    assert(lines[0].startsWith('\uFEFFScanned At,Series,Issue'));
    assert(lines[1].includes('"Spider-Man, Amazing"'));
    assert(lines[1].includes('"Marvel ""Comics"""'));
    assert(lines[1].endsWith(',manual'));
    r = await call('POST', '/api/save', { series: 'X-Men', issue: '2', scanMethod: 'ocr' });
    lines = fs.readFileSync(csvFile, 'utf8').replace(/\r\n$/, '').split('\r\n');
    assert.strictEqual(lines.length, 3);
    r = await call('GET', '/api/export/csv');
    assert.strictEqual(r.status, 200);
    // Barcode: unsupported reported honestly
    r = await call('GET', '/api/lookup/barcode/75960608239300111');
    assert.strictEqual(r.body.supported, false);
    // xlsx export
    r = await call('GET', '/api/export/xlsx');
    assert.strictEqual(r.status, 200); assert(r.body.byteLength > 1000);
    console.log('smoke OK');
  } catch (e) { console.error(e); process.exitCode = 1; }
  srv.close();
});
