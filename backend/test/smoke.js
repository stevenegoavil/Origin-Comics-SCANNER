process.env.GCD_DB_PATH = ''; // these tests run without a GCD database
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
    // Barcode with a small temporary database shaped like the GCD dump
    {
      const { DatabaseSync } = require('node:sqlite');
      const dbFile = path.join(process.env.DATA_DIR, 'gcd.db');
      const db = new DatabaseSync(dbFile);
      db.exec(`CREATE TABLE gcd_publisher(id INTEGER, name TEXT, deleted INTEGER);
        CREATE TABLE gcd_series(id INTEGER, name TEXT, year_began INTEGER, publisher_id INTEGER, deleted INTEGER);
        CREATE TABLE gcd_issue(id INTEGER, number TEXT, publication_date TEXT, key_date TEXT, price TEXT, page_count TEXT, variant_of_id INTEGER, variant_name TEXT, barcode TEXT, series_id INTEGER, deleted INTEGER);
        INSERT INTO gcd_publisher VALUES (1,'Marvel',0);
        INSERT INTO gcd_series VALUES (1,'Spider-Gwen',2015,1,0);
        INSERT INTO gcd_issue VALUES (10,'1','February 2016','2016-02-00','$3.99','32',NULL,'','75960608196700111',1,0);
        INSERT INTO gcd_issue VALUES (11,'1','February 2016','2016-02-00','$3.99','32',10,'Dynamic Forces','75960608196700111',1,0);
        INSERT INTO gcd_issue VALUES (12,'1','March 2016','2016-03-00','$3.99','32',10,'2nd printing','75960608196700112',1,0);
        INSERT INTO gcd_issue VALUES (13,'1','x','x','','',NULL,'','75960608196700111',1,1);`);
      db.close();
      process.env.GCD_DB_PATH = dbFile;
      const bc = require('../src/barcode');
      let x = bc.lookup('075960608196700111');
      assert.strictEqual(x.matchType, 'exact'); assert.deepStrictEqual(x.matches.map((m) => m.gcdId), ['10', '11']);
      assert.strictEqual(x.matches[0].publisher, 'Marvel'); assert.strictEqual(x.matches[0].series, 'Spider-Gwen (2015 series)');
      assert.strictEqual(x.matches[1].variantOf, true);
      x = bc.lookup('759606081967');
      assert.strictEqual(x.matchType, 'upc-only'); assert.strictEqual(x.total, 3);
      x = bc.lookup('75960608196799999');
      assert.strictEqual(x.matchType, 'upc-fallback');
      x = bc.lookup('012345678905');
      assert.strictEqual(x.matchType, 'none');
      r = await call('GET', '/api/lookup/barcode/75960608196700112');
      assert.strictEqual(r.body.supported, true); assert.strictEqual(r.body.total, 1);
    }
    // xlsx export
    r = await call('GET', '/api/export/xlsx');
    assert.strictEqual(r.status, 200); assert(r.body.byteLength > 1000);
    console.log('smoke OK');
  } catch (e) { console.error(e); process.exitCode = 1; }
  srv.close();
});
