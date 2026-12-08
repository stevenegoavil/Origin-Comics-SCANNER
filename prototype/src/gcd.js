// GCD (comics.org) lookup. Rate limit: registered 25/min, 2000/day; anonymous 30/hour.
// API field names are documented as unstable, so normalize() is defensive.
const BASE = process.env.GCD_BASE_URL || 'https://www.comics.org/api';
const MAX_PER_MIN = Number(process.env.GCD_MAX_PER_MINUTE || 25);
const stamps = [];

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

async function gcdGet(path) {
  takeSlot();
  const headers = { Accept: 'application/json' };
  if (process.env.GCD_USER && process.env.GCD_PASS) {
    headers.Authorization =
      'Basic ' + Buffer.from(`${process.env.GCD_USER}:${process.env.GCD_PASS}`).toString('base64');
  }
  const url = `${BASE}${path}${path.includes('?') ? '&' : '?'}format=json`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const e = new Error(`GCD responded ${res.status}`);
    e.status = res.status === 404 ? 404 : 502;
    throw e;
  }
  return res.json();
}

const list = (d) => (Array.isArray(d) ? d : d && Array.isArray(d.results) ? d.results : d ? [d] : []);
const text = (v) => (v == null ? '' : typeof v === 'string' ? v : v.name || v.title || String(v));

function creators(issue) {
  const out = new Set();
  for (const s of issue.story_set || []) {
    for (const k of ['script', 'pencils', 'inks', 'colors', 'letters', 'editing']) {
      if (typeof s[k] === 'string') s[k].split(/[;,]/).forEach((n) => n.replace(/\[.*?\]/g, '').trim() && out.add(n.replace(/\[.*?\]/g, '').trim()));
    }
  }
  return [...out].join('; ');
}

function normalize(issue, series) {
  const id = issue.api_url ? String(issue.api_url).split('/').filter(Boolean).pop() : issue.id;
  return {
    gcdId: id || '',
    series: text(issue.series_name || series?.name || issue.series),
    issue: text(issue.number || issue.descriptor),
    coverDate: text(issue.publication_date || issue.key_date),
    publisher: text(issue.publisher || series?.publisher),
    creators: creators(issue),
    coverPrice: text(issue.price),
    variant: text(issue.variant_name),
    coverUrl: text(issue.cover),
    barcode: text(issue.barcode),
  };
}

async function searchByText({ title, issue, year }) {
  if (!title) throw Object.assign(new Error('title is required'), { status: 400 });
  let path = `/series/name/${encodeURIComponent(title)}`;
  if (issue) path += `/issue/${encodeURIComponent(issue)}`;
  if (year) path += `/year/${encodeURIComponent(year)}`;
  const data = await gcdGet(path + '/');
  return list(data).slice(0, 10).map((i) => normalize(i));
}

async function getIssue(id) {
  return normalize(await gcdGet(`/issue/${encodeURIComponent(id)}/`));
}

// The documented GCD API has no barcode search. Reported honestly so the app
// drops to the manual fallback instead of pretending.
async function searchByBarcode() {
  return { supported: false, matches: [] };
}

module.exports = { searchByText, getIssue, searchByBarcode, normalize };
