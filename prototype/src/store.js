// Local append-only log of every confirmed comic, so nothing is lost when a
// Sheets write fails and so the .xlsx fallback has data.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'data', 'scans.jsonl');

function add(entry) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.appendFileSync(FILE, JSON.stringify(entry) + '\n');
}
function all() {
  if (!fs.existsSync(FILE)) return [];
  return fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}
module.exports = { add, all };
