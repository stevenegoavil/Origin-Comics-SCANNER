const assert = require('assert');
const http = require('http');
const app = require('../server');
const sheets = require('../src/sheets');

const srv = http.createServer(app).listen(0, async () => {
  const port = srv.address().port;
  const call = async (method, p, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    return { status: r.status, body: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.arrayBuffer() };
  };
  try {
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
