// Local logs. scans.jsonl keeps every confirmed comic (saved or failed) for the .xlsx fallback.
// scans.csv is the "notes file": UTF-8 CSV with a header row. Opens in Excel, imports to Sheets, reads in R.
const fs = require('fs');
const path = require('path');
const { COLUMNS } = require('./columns');

const dir = () => process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const JSONL = () => path.join(dir(), 'scans.jsonl');
const CSV = () => path.join(dir(), 'scans.csv');

function add(entry) {
  fs.mkdirSync(dir(), { recursive: true });
  fs.appendFileSync(JSONL(), JSON.stringify(entry) + '\n');
}

const cell = (v) => (/[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);

function appendCsv(values) {
  fs.mkdirSync(dir(), { recursive: true });
  const f = CSV();
  let out = '';
  if (!fs.existsSync(f) || fs.statSync(f).size === 0) {
    out += '﻿' + COLUMNS.map(([, h]) => cell(h)).join(',') + '\r\n';
  }
  out += values.map((v) => cell(String(v))).join(',') + '\r\n';
  fs.appendFileSync(f, out, 'utf8');
}

function all() {
  if (!fs.existsSync(JSONL())) return [];
  return fs.readFileSync(JSONL(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

module.exports = { add, all, appendCsv, csvPath: CSV };
