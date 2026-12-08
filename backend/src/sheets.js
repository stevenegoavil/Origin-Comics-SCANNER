// PLACEHOLDER: replace with your own Google Sheets file.
// Contract: export appendRow(values: string[]) -> Promise that resolves ONLY when
// the Sheets API write returned OK, and rejects on any failure.
// The server reports SUCCESS to the app only after this resolves.
async function appendRow() {
  throw new Error('Google Sheets module not connected yet (src/sheets.js)');
}
module.exports = { appendRow };
