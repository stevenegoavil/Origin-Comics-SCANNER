// Checks backend/src/gcd.js against mocked GCD responses shaped like the real ones seen for
// Spider-Gwen (2015 series) #1 = issue 1326619. No network. Run: node test/gcd-mock.js
const assert = require('assert');
process.env.GCD_MAX_PER_MINUTE = '1000';
delete process.env.GCD_USER;
delete process.env.GCD_PASS;
const gcd = require('../src/gcd');

const API = 'https://www.comics.org/api';
const calls = [];
const routes = {
  [`${API}/series/name/Spider-Gwen/issue/1/?format=json`]: {
    count: 183,
    next: `${API}/series/name/Spider-Gwen/issue/1/?page=2&format=json`,
    previous: null,
    results: [
      { api_url: `${API}/issue/2613921/?format=json`, series_name: 'Giant-Size Spider-Gwen (2024 series)', descriptor: '1', publication_date: 'May 2024', price: '6.99 USD', page_count: '52.000', variant_of: null, series: `${API}/series/209646/?format=json` },
      { api_url: `${API}/issue/2614219/?format=json`, series_name: 'Giant-Size Spider-Gwen (2024 series)', descriptor: '1 [Dave Bardin Deadly Foes Cover]', publication_date: 'May 2024', price: '6.99 USD', page_count: '52.000', variant_of: `${API}/issue/2613921/?format=json`, series: `${API}/series/209646/?format=json` },
    ],
  },
  [`${API}/series/name/Spider-Gwen/issue/1/?page=2&format=json`]: {
    count: 183, next: null, previous: `${API}/series/name/Spider-Gwen/issue/1/?format=json`,
    results: [{ api_url: `${API}/issue/1326619/?format=json`, series_name: 'Spider-Gwen (2015 series)', descriptor: '1', publication_date: 'April 2015', price: '3.99 USD', page_count: '32.000', variant_of: null, series: `${API}/series/86879/?format=json` }],
  },
  [`${API}/series/name/RL/?format=json`]: {
    count: 1, next: null, previous: null,
    results: [{ api_url: `${API}/series/59113/?format=json`, name: 'RL', country: 'no', language: 'nb', active_issues: [`${API}/issue/1/?format=json`], issue_descriptors: ['1'], publisher: `${API}/publisher/16870/?format=json` }],
  },
  [`${API}/issue/1326619/?format=json`]: {
    api_url: `${API}/issue/1326619/?format=json`, series_name: 'Spider-Gwen (2015 series)', descriptor: '1', number: '1', variant_name: '',
    publication_date: 'April 2015', key_date: '2015-04-00', price: '3.99 USD', page_count: '32.000',
    indicia_publisher: 'Marvel Worldwide Inc.', barcode: '75960608196700111', variant_of: null,
    series: `${API}/series/86879/?format=json`,
    cover: 'https://files1.comics.org/img/gcd/covers_by_id/1001/w400/1001159.jpg',
    story_set: [
      { type: 'cover', script: 'None', pencils: 'Robbi Rodriguez (credited)', inks: 'Robbi Rodriguez (credited)', colors: 'Robbi Rodriguez (credited)', letters: 'None', editing: 'None' },
      { type: 'recap', script: 'Nick Lowe; Jason Latour', pencils: 'Robbi Rodriguez', colors: 'Rico Renzi', letters: "Clayton Cowles of Virtual Calligraphy (credited as VC's Clayton Cowles)", editing: 'None' },
      { type: 'foreword', script: 'Nick Lowe (credited as Nick)', letters: 'typeset' },
    ],
  },
  [`${API}/series/86879/?format=json`]: { api_url: `${API}/series/86879/?format=json`, name: 'Spider-Gwen', publisher: `${API}/publisher/78/?format=json` },
  [`${API}/publisher/78/?format=json`]: { api_url: `${API}/publisher/78/?format=json`, name: 'Marvel' },
  // an issue whose series/publisher lookups fail
  [`${API}/issue/999/?format=json`]: { api_url: `${API}/issue/999/?format=json`, series_name: 'Test', descriptor: '5', number: '5', indicia_publisher: 'Indicia Co', series: `${API}/series/111/?format=json` },
};

global.fetch = async (url) => {
  calls.push(url);
  if (url.includes('/series/111/')) return { ok: false, status: 500, text: async () => 'boom' };
  const body = routes[url];
  if (!body) return { ok: false, status: 404, text: async () => '{"detail":"Not found."}' };
  return { ok: true, status: 200, text: async () => JSON.stringify(body) };
};

(async () => {
  // id parsing: the bug that produced "?format=json" as the id
  assert.strictEqual(gcd.idOf(`${API}/issue/1326619/?format=json`), '1326619');
  assert.strictEqual(gcd.idOf(`${API}/issue/1326619/`), '1326619');

  // search page 1: issue records, ids, variant flag, paging info
  let r = await gcd.searchByText({ title: 'Spider-Gwen', issue: '1' });
  assert.strictEqual(r.matches.length, 2);
  assert.strictEqual(r.matches[0].gcdId, '2613921');
  assert.strictEqual(r.matches[0].kind, 'issue');
  assert.strictEqual(r.matches[0].series, 'Giant-Size Spider-Gwen (2024 series)');
  assert.strictEqual(r.matches[0].issue, '1');
  assert.strictEqual(r.matches[0].coverDate, 'May 2024');
  assert.strictEqual(r.matches[0].coverPrice, '6.99 USD');
  assert.strictEqual(r.matches[0].pageCount, '52');
  assert.strictEqual(r.matches[0].variantOf, false);
  assert.strictEqual(r.matches[1].variantOf, true);
  assert.strictEqual(r.matches[0].publisher, ''); // no URL leaking into the publisher field
  assert.strictEqual(r.total, 183);
  assert.strictEqual(r.hasMore, true);
  assert.strictEqual(r.debug.gcd.status, 200);

  // page 2 uses ?page=2 and ends the list
  r = await gcd.searchByText({ title: 'Spider-Gwen', issue: '1', page: 2 });
  assert(calls.at(-1).includes('?page=2&format=json'), calls.at(-1));
  assert.strictEqual(r.matches[0].gcdId, '1326619');
  assert.strictEqual(r.hasMore, false);

  // series records (the "RL" case) now show their name and are labelled as series
  r = await gcd.searchByText({ title: 'RL' });
  assert.strictEqual(r.matches[0].kind, 'series');
  assert.strictEqual(r.matches[0].series, 'RL');
  assert.strictEqual(r.matches[0].gcdId, '59113');
  assert.strictEqual(r.matches[0].publisher, '');

  // single issue: everything the review form needs
  let n = calls.length;
  const one = await gcd.getIssue('1326619');
  assert.strictEqual(one.issue.series, 'Spider-Gwen (2015 series)');
  assert.strictEqual(one.issue.issue, '1');
  assert.strictEqual(one.issue.coverDate, 'April 2015');
  assert.strictEqual(one.issue.coverPrice, '3.99 USD');
  assert.strictEqual(one.issue.barcode, '75960608196700111');
  assert.strictEqual(one.issue.coverUrl, 'https://files1.comics.org/img/gcd/covers_by_id/1001/w400/1001159.jpg');
  assert.strictEqual(one.issue.gcdId, '1326619');
  assert.strictEqual(one.issue.creators, 'Robbi Rodriguez; Nick Lowe; Jason Latour; Rico Renzi; Clayton Cowles of Virtual Calligraphy');
  assert.strictEqual(calls.length, n + 1);

  // full: publisher resolved issue -> series -> publisher, then served from cache
  n = calls.length;
  const full = await gcd.getIssueFull('1326619');
  assert.strictEqual(full.issue.publisher, 'Marvel');
  assert.deepStrictEqual(full.debug.chain.map((c) => c.step), ['issue', 'series', 'publisher']);
  assert.strictEqual(calls.length, n + 2); // issue was already cached
  n = calls.length;
  await gcd.getIssueFull('1326619');
  assert.strictEqual(calls.length, n);

  // series/publisher lookup failing falls back to the indicia publisher and says so
  const bad = await gcd.getIssueFull('999');
  assert.strictEqual(bad.issue.publisher, 'Indicia Co');
  assert(bad.debug.warnings.length >= 1);

  // the dev log recorded the requests with raw bodies
  const log = gcd.getTraces();
  assert(log.length > 5);
  assert(log.some((t) => t.status === 500));
  console.log('gcd mock OK');
})().catch((e) => { console.error(e); process.exit(1); });
