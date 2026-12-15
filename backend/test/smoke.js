process.env.GCD_DB_PATH = ''; // these tests run without a GCD database
const assert = require('assert');
const http = require('http');
const app = require('../server');
const sheets = require('../src/sheets');

const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ero-'));
process.env.BACKUP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ero-bak-'));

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
    r = await call('POST', '/api/save', { series: 'X-Men', issue: '1', scanMethod: 'manual' });
    assert.strictEqual(r.status, 400); // a manual entry needs a cover photo
    r = await call('POST', '/api/save', { series: 'X-Men' });
    assert.strictEqual(r.status, 400);
    // scanMethod must be barcode / ocr / manual
    r = await call('POST', '/api/save', { series: 'X-Men', issue: '1', scanMethod: 'guess' });
    assert.strictEqual(r.status, 400);
    r = await call('POST', '/api/save', { series: 'X-Men', issue: '1' });
    assert.strictEqual(r.status, 400);
    for (const m of ['ocr', 'manual']) {
      r = await call('POST', '/api/save', { series: 'X-Men', issue: '1', scanMethod: m, coverPhoto: 'data:image/jpeg;base64,AAAA' });
      assert.strictEqual(r.status, 200);
    }
    // Notes file (csv) target
    process.env.SAVE_TARGET = 'csv';
    const csvFile = path.join(process.env.DATA_DIR, 'scans.csv');
    const jpeg = 'data:image/jpeg;base64,' + Buffer.from('fakejpeg').toString('base64');
    r = await call('POST', '/api/save', { series: 'Spider-Man, Amazing', issue: '300', publisher: 'Marvel "Comics"', scanMethod: 'manual', coverPhoto: jpeg,
      barcode: '75960608196700111', signed: true, signedBy: 'Todd McFarlane', graded: true, gradedBy: 'CGC', grade: '9.8', wallBook: true, paidFor: 'Kyles friend', price: '40', photo: jpeg });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.ok, true); assert.strictEqual(r.body.backup.ok, true);
    let lines = fs.readFileSync(csvFile, 'utf8').replace(/\r\n$/, '').split('\r\n');
    const before = lines.length; // header + earlier saves that were logged
    assert(lines[0].replace(/^\uFEFF/, '').startsWith('Title,Signed by,Payed for ($),Price ($),Stock,Notes,Date Added,Signed,Graded,Graded by,Grade,Wall Book,Series'));
    const last = lines[lines.length - 1];
    assert(last.startsWith('"Spider-Man, Amazing #300",Todd McFarlane,Kyles friend,40,1,,'));
    assert(last.includes('"Marvel ""Comics"""'));
    assert(last.includes(',TRUE,TRUE,CGC,9.8,TRUE,'));
    assert(last.includes(',759606081967,00111,manual,')); // 17-digit scan split into barcode + add-on; scan method next to barcode
    assert(/,manual,,[0-9a-f-]{36}$/.test(last)); // empty GCD ID, then the row's reference ID last
    r = await call('POST', '/api/save', { series: 'X-Men', issue: '2', scanMethod: 'barcode-live', barcode: '759606081967', addOn: '00211' });
    lines = fs.readFileSync(csvFile, 'utf8').replace(/\r\n$/, '').split('\r\n');
    assert.strictEqual(lines.length, before + 1);
    r = await call('GET', '/api/scans');
    assert.strictEqual(r.body.scans[0].addOn, '00211'); assert.strictEqual(r.body.scans[1].signed, true); assert.strictEqual(r.body.scans[0].signed, false);
    const { splitBarcode } = require('../src/columns');
    assert.deepStrictEqual(splitBarcode('07098933130308', ''), { barcode: '070989331303', addOn: '08' });
    assert(r.body.scans[1].photo.endsWith('.jpg'));
    r = await call('GET', '/api/photos/' + r.body.scans[1].photo);
    assert.strictEqual(r.status, 200);
    r = await call('GET', '/api/photos/..%2Fscans.jsonl');
    assert.notStrictEqual(r.status, 200);
    assert(fs.existsSync(path.join(process.env.BACKUP_DIR, 'live', 'scans.csv')));
    assert.deepStrictEqual(fs.readdirSync(path.join(process.env.BACKUP_DIR, 'live', 'photos')).sort(), fs.readdirSync(path.join(process.env.DATA_DIR, 'photos')).sort()); // backup mirrors the photos, covers included
    assert(fs.readdirSync(path.join(process.env.BACKUP_DIR, 'live', 'photos')).some((f) => f.endsWith('-cover.jpg')));
    r = await call('GET', '/api/export/csv');
    assert.strictEqual(r.status, 200);
    // exporting stamps rows as exported
    r = await call('GET', '/api/scans');
    assert(r.body.scans.filter((x) => x.saved).every((x) => x.exportedAt));
    // delete one: 404 for unknown, row + photo gone, copy kept in backup
    r = await call('DELETE', '/api/scans/nope');
    assert.strictEqual(r.status, 404);
    {
      const list = (await call('GET', '/api/scans')).body.scans;
      const withPhoto = list.find((x) => x.photo);
      r = await call('DELETE', '/api/scans/' + withPhoto.id);
      assert.strictEqual(r.status, 200);
      assert((await call('GET', '/api/scans')).body.scans.every((x) => x.id !== withPhoto.id));
      assert(!fs.existsSync(path.join(process.env.DATA_DIR, 'photos', withPhoto.photo)));
      assert(!fs.existsSync(path.join(process.env.DATA_DIR, 'photos', withPhoto.coverPhoto)));
      assert(fs.existsSync(path.join(process.env.BACKUP_DIR, 'deleted', 'photos', withPhoto.coverPhoto)));
      assert(fs.existsSync(path.join(process.env.BACKUP_DIR, 'deleted', 'photos', withPhoto.photo)));
      assert(!fs.readFileSync(csvFile, 'utf8').includes('Spider-Man, Amazing #300'));
      await call('POST', '/api/save', { series: 'Spider-Man, Amazing', issue: '300', scanMethod: 'manual', coverPhoto: jpeg });
    }
    r = await call('GET', '/api/dev/requests');
    assert(r.body.requests.some((q) => q.path === '/api/save' && q.ms >= 0));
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
    // Funko: saved with the barcode exactly as read, found again by a 12 or 13 digit read, listed after the comics in the csv
    r = await call('POST', '/api/save/funko', { name: 'Rock Lee', scanMethod: 'barcode-typed', barcode: '0889698475785', genre: 'Anime', price: '20', paidFor: '12' });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.ok, true);
    r = await call('POST', '/api/save/funko', { scanMethod: 'manual' });
    assert.strictEqual(r.status, 400); // a name is required
    r = await call('POST', '/api/save/funko', { name: 'X', scanMethod: 'ocr' });
    assert.strictEqual(r.status, 400); // not a Funko scan method
    r = await call('POST', '/api/save/funko', { name: 'X', scanMethod: 'manual', funkoType: 'Giant' });
    assert.strictEqual(r.status, 400); // not one of the listed types
    r = await call('GET', '/api/lookup/funko/889698475785');
    assert.strictEqual(r.body.count, 1); assert.strictEqual(r.body.record.name, 'Rock Lee'); assert.strictEqual(r.body.record.price, '20');
    assert.strictEqual(r.body.record.funkoType, 'Regular'); // no type chosen counts as Regular
    r = await call('GET', '/api/lookup/funko/889698999999');
    assert.strictEqual(r.body.count, 0); assert.strictEqual(r.body.record, null);
    assert.strictEqual((await call('GET', '/api/scans')).body.scans.find((x) => x.type === 'funko').barcode, '0889698475785');
    {
      const t = fs.readFileSync(csvFile, 'utf8');
      const head = '\r\n\r\nFunko Name,Genre,Payed for ($),Price ($),Stock,Notes,Type,Date Added,Barcode,Scan Method,ID\r\n';
      assert(t.indexOf(head) > 0);
      assert(t.indexOf('Rock Lee,Anime,12,20,1,') > t.indexOf(head));
    }
    // xlsx export
    r = await call('GET', '/api/export/xlsx');
    assert.strictEqual(r.status, 200); assert(r.body.byteLength > 1000);
    // Clearing needs confirm:true, backs up first, then empties the history
    r = await call('POST', '/api/history/clear', {});
    assert.strictEqual(r.status, 400);
    const n = (await call('GET', '/api/scans')).body.scans.length;
    r = await call('POST', '/api/history/clear', { confirm: true });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.cleared, n);
    assert(fs.existsSync(path.join(r.body.backup, 'scans.jsonl')));
    assert.strictEqual((await call('GET', '/api/scans')).body.scans.length, 0);
    assert(!fs.existsSync(csvFile));
    console.log('smoke OK');
  } catch (e) { console.error(e); process.exitCode = 1; }
  srv.close();
});
