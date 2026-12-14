// GCD (comics.org) lookup. Rate limit: registered 25/min, 2000/day; anonymous 30/hour.
// API field names are documented as unstable, so normalize() is defensive.
const BASE = process.env.GCD_BASE_URL || 'https://www.comics.org/api';
const MAX_PER_MIN = Number(process.env.GCD_MAX_PER_MINUTE || 25);
const stamps = [];

// Dev trace: the last lookups with the exact request and the raw GCD response (no credentials).
const TRACE_LIMIT = 50;
const traces = [];
const recordTrace = (t) => {
  traces.push(t);
  while (traces.length > TRACE_LIMIT) traces.shift();
};
const getTraces = () => [...traces].reverse();

function takeSlot() {
  const now = Date.now();
  while (stamps.length && now - stamps[0] > 60000) stamps.shift();
  if (stamps.length >= MAX_PER_MIN) {
    const wait = Math.ceil((60000 - (now - stamps[0])) / 1000);
    const e = new Error(`GCD rate limit reached, retry in ${wait}s`);
    e.status = 429;
    e.retryAfter = wait;
    throw e;
  }
  stamps.push(now);
}

// Returns { data, trace }. On failure throws an Error that carries e.trace.
async function gcdGet(path) {
  const url = `${BASE}${path}${path.includes('?') ? '&' : '?'}format=json`;
  const trace = { at: new Date().toISOString(), method: 'GET', url, authenticated: Boolean(process.env.GCD_USER && process.env.GCD_PASS), status: null, ms: null, error: null, raw: null };
  const t0 = Date.now();
  try {
    takeSlot();
    const headers = { Accept: 'application/json' };
    if (trace.authenticated) {
      headers.Authorization =
        'Basic ' + Buffer.from(`${process.env.GCD_USER}:${process.env.GCD_PASS}`).toString('base64');
    }
    const res = await fetch(url, { headers });
    trace.status = res.status;
    const body = await res.text();
    trace.ms = Date.now() - t0;
    let parsed = null;
    try { parsed = JSON.parse(body); } catch { /* not JSON, keep the text below */ }
    trace.raw = parsed ?? body.slice(0, 2000);
    if (!res.ok) {
      const e = new Error(`GCD responded ${res.status}`);
      e.status = res.status === 404 ? 404 : res.status === 429 ? 429 : 502;
      e.gcdStatus = res.status;
      trace.error = e.message;
      throw e;
    }
    if (parsed === null) {
      const e = new Error('GCD did not return JSON');
      e.status = 502;
      trace.error = e.message;
      throw e;
    }
    return { data: parsed, trace };
  } catch (e) {
    trace.ms = trace.ms ?? Date.now() - t0;
    trace.error = trace.error || e.message;
    e.trace = trace;
    throw e;
  } finally {
    recordTrace(trace);
  }
}

const gcdInfo = (t) => ({ method: t.method, url: t.url, status: t.status, ms: t.ms, authenticated: t.authenticated });

// ---- small caches so a cover thumbnail row or a repeated pick never costs another GCD request ----
const memo = new Map();
const MEMO_LIMIT = 800;
async function cached(key, fn) {
  if (memo.has(key)) return { ...memo.get(key), cached: true };
  const out = await fn();
  memo.set(key, out);
  while (memo.size > MEMO_LIMIT) memo.delete(memo.keys().next().value);
  return { ...out, cached: false };
}

// ---- helpers ----
const isUrl = (v) => typeof v === 'string' && /^https?:\/\//i.test(v);
// "https://www.comics.org/api/issue/1326619/?format=json" -> "1326619"
const idOf = (url) => (String(url || '').match(/\/(\d+)\/?(?:\?.*)?$/) || [])[1] || '';
// absolute API url -> path below BASE, e.g. "/series/86879/"
const pathOf = (url) => String(url).replace(/^https?:\/\/[^/]+\/api/, '').split('?')[0];

const list = (d) => (Array.isArray(d) ? d : d && Array.isArray(d.results) ? d.results : d ? [d] : []);
// Display text only: a URL is a link to another record, never a value to show.
const text = (v) => (v == null ? '' : typeof v === 'number' ? String(v) : typeof v === 'string' ? (isUrl(v) ? '' : v) : v.name || v.title || '');

const NOT_A_NAME = new Set(['none', 'typeset', 'n/a', '?', 'unknown', 'uncredited']);
function creators(issue) {
  const out = new Set();
  for (const s of issue.story_set || []) {
    for (const k of ['script', 'pencils', 'inks', 'colors', 'letters', 'editing']) {
      if (typeof s[k] !== 'string') continue;
      for (const part of s[k].split(/[;,]/)) {
        // GCD credits look like "Robbi Rodriguez (credited)" or "Name [real name]"
        const name = part.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim();
        if (name && !NOT_A_NAME.has(name.toLowerCase())) out.add(name);
      }
    }
  }
  return [...out].join('; ');
}

// 'issue' / 'series' / 'publisher' from the record's own api_url, with field-based fallbacks.
function kindOf(r) {
  const m = String(r.api_url || '').match(/\/api\/(issue|series|publisher)\//);
  if (m) return m[1];
  if (r.number != null || r.descriptor != null || r.story_set || r.series_name || r.publication_date || r.key_date) return 'issue';
  if (r.issue_descriptors || r.active_issues != null || r.first_issue || r.last_issue || r.issue_count != null) return 'series';
  return 'unknown';
}

function normalize(rec, series) {
  const kind = kindOf(rec);
  const pages = parseFloat(rec.page_count);
  return {
    kind,
    gcdId: idOf(rec.api_url) || (rec.id != null ? String(rec.id) : ''),
    series: text(rec.series_name || series?.name || (kind === 'series' ? rec.name : '') || rec.series),
    issue: text(rec.number ?? rec.descriptor),
    coverDate: text(rec.publication_date || rec.key_date),
    publisher: text(rec.publisher || series?.publisher),
    creators: creators(rec),
    coverPrice: text(rec.price),
    variant: text(rec.variant_name),
    variantOf: Boolean(rec.variant_of),
    pageCount: Number.isFinite(pages) ? String(pages) : '',
    coverUrl: typeof rec.cover === 'string' && isUrl(rec.cover) ? rec.cover : '',
    barcode: text(rec.barcode),
  };
}

// ---- lookups ----

// One page of GCD matches for title (+ issue number, + year). Page size is GCD's (10 when observed).
async function searchByText({ title, issue, year, page }) {
  if (!title) throw Object.assign(new Error('title is required'), { status: 400 });
  let path = `/series/name/${encodeURIComponent(title)}`;
  if (issue) path += `/issue/${encodeURIComponent(issue)}`;
  if (year) path += `/year/${encodeURIComponent(year)}`;
  path += '/';
  const pg = Number(page) > 1 ? Math.floor(Number(page)) : 1;
  if (pg > 1) path += `?page=${pg}`;
  const { data, trace } = await gcdGet(path);
  const raw = list(data).slice(0, 25);
  return {
    matches: raw.map((r) => normalize(r)),
    page: pg,
    total: typeof data?.count === 'number' ? data.count : raw.length,
    hasMore: Boolean(data && data.next),
    debug: {
      request: { title, issue: issue || null, year: year || null, page: pg },
      gcd: gcdInfo(trace),
      count: data?.count ?? null,
      hasMore: Boolean(data && data.next),
      totalReturned: raw.length,
      raw,
    },
  };
}

// The full issue record (has cover, barcode, price, credits that the search list leaves out).
async function issueRaw(id) {
  return cached(`issue:${id}`, async () => {
    const { data, trace } = await gcdGet(`/issue/${encodeURIComponent(id)}/`);
    return { raw: data, trace };
  });
}

async function getIssue(id) {
  const { raw, trace, cached: hit } = await issueRaw(id);
  return { issue: normalize(raw), debug: { gcd: gcdInfo(trace), cached: hit, raw } };
}

// Issue + the publisher's name. The issue only carries the series as a link, and the series only
// carries its publisher as a link, so this is up to 2 extra requests (cached). If they fail the
// issue's own indicia publisher is used and the reason is returned in debug.warnings.
async function getIssueFull(id) {
  const { raw, trace, cached: hit } = await issueRaw(id);
  const issue = normalize(raw);
  const chain = [{ step: 'issue', ...gcdInfo(trace), cached: hit }];
  const warnings = [];
  const seriesRaw = [];

  let publisher = '';
  if (isUrl(raw.series)) {
    try {
      const s = await cached(`series:${idOf(raw.series)}`, async () => {
        const r = await gcdGet(pathOf(raw.series));
        return { raw: r.data, trace: r.trace };
      });
      chain.push({ step: 'series', ...gcdInfo(s.trace), cached: s.cached });
      seriesRaw.push(s.raw);
      if (isUrl(s.raw.publisher)) {
        const p = await cached(`publisher:${idOf(s.raw.publisher)}`, async () => {
          const r = await gcdGet(pathOf(s.raw.publisher));
          return { raw: r.data, trace: r.trace };
        });
        chain.push({ step: 'publisher', ...gcdInfo(p.trace), cached: p.cached });
        seriesRaw.push(p.raw);
        publisher = text(p.raw.name);
      } else {
        publisher = text(s.raw.publisher);
      }
    } catch (e) {
      warnings.push(`Publisher name could not be fetched (${e.message}).`);
      if (e.trace) chain.push({ step: 'series/publisher', ...gcdInfo(e.trace), error: e.message });
    }
  }
  if (!publisher && typeof raw.indicia_publisher === 'string' && raw.indicia_publisher) {
    publisher = raw.indicia_publisher;
    warnings.push('Publisher is the indicia publisher printed in the book, not the series publisher.');
  }
  issue.publisher = publisher;
  return { issue, debug: { chain, warnings, raw, related: seriesRaw } };
}

// The documented GCD API has no barcode search. Reported honestly so the app
// drops to the manual fallback instead of pretending.
async function searchByBarcode() {
  return { supported: false, matches: [] };
}

// Startup check: one small authenticated request, so a bad login shows up when the server
// starts and not on the first scan. Uses 1 of the per-minute GCD requests.
async function checkLogin() {
  const hasLogin = Boolean(process.env.GCD_USER && process.env.GCD_PASS);
  if (!hasLogin) {
    return 'GCD login: none set in .env, using anonymous access (30 lookups an hour).';
  }
  try {
    await gcdGet('/publisher/519/');
    return `GCD login: OK for ${process.env.GCD_USER} (${MAX_PER_MIN} lookups a minute, 2,000 a day).`;
  } catch (e) {
    if (e.gcdStatus === 401 || e.gcdStatus === 403) {
      return `GCD login: REJECTED (${e.gcdStatus}). Check GCD_USER and GCD_PASS in .env, and that you clicked the confirmation link in the GCD email.`;
    }
    return `GCD login: could not be checked (${e.message}). Check your internet connection.`;
  }
}

module.exports = { searchByText, getIssue, getIssueFull, searchByBarcode, normalize, checkLogin, getTraces, idOf };
