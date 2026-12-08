# Smoke Test - How It Was Conducted

Date run: 2026-12-08
Command: `npm test` (runs `node test/smoke.js`)
Result: `smoke OK` (all assertions passed)
Environment: Node.js on a Linux container (not yet run on the Windows machine)

## Method

- `smoke.js` loads the Express app from `server.js` and starts it on a random free port (port 0) inside the test process.
- Requests are sent with Node's built-in `fetch` against `127.0.0.1`. No external tools are used.
- No outside network calls are made. GCD and Google Sheets are not contacted.
- The test sets `DATA_DIR` to a fresh temporary folder, so it never touches your real `data/` folder.
- Cases 1 to 3c run with `SAVE_TARGET=sheets`. The notes-file cases run with `SAVE_TARGET=csv`, which is the default.

## Cases

| # | Request | Setup | Expected | Checks |
|---|---|---|---|---|
| 1 | `POST /api/save` `{series:"X-Men", issue:"1", scanMethod:"barcode"}` | `src/sheets.js` left as the placeholder (always rejects) | HTTP 502, `ok:false` | A failed Sheets write is never reported as success |
| 2 | `POST /api/save` same body (`scanMethod:"barcode"`) | `sheets.appendRow` replaced in the test with a function that resolves | HTTP 200, `ok:true` | Success is returned only after the Sheets write resolves |
| 3 | `POST /api/save` `{series:"X-Men"}` (no issue) | none | HTTP 400 | Required-field validation |
| 3b | `POST /api/save` with `scanMethod:"guess"`, then with no `scanMethod` | none | HTTP 400 both times | Only `barcode`, `ocr` or `manual` is accepted |
| 3c | `POST /api/save` with `scanMethod:"ocr"`, then `"manual"` | sheets stub resolves | HTTP 200 both times | All three scan methods save |
| 3d | `POST /api/save` with `series:"Spider-Man, Amazing"`, `publisher:'Marvel "Comics"'`, `scanMethod:"manual"`, then a second save with `scanMethod:"ocr"` | `SAVE_TARGET=csv` | HTTP 200 both times | `scans.csv` has a BOM + header row, then one row per save. Commas and quotes are escaped. Last cell is the scan method |
| 3e | `GET /api/export/csv` | notes file exists | HTTP 200 | The notes file downloads |
| 4 | `GET /api/lookup/barcode/75960608239300111` | none | `supported:false` | Barcode lookup reports honestly that the GCD API has no barcode search |
| 5 | `GET /api/export/xlsx` | rows from the earlier saves are in the local log | HTTP 200, file larger than 1000 bytes | The manual .xlsx fallback produces a file |

## Not Tested

- `POST /api/lookup/text` and `GET /api/issue/:id` against the live GCD API. No live call to comics.org was made, so `normalize()` in `src/gcd.js` has not been checked against a real response.
- The 25 requests per minute throttle in `src/gcd.js`.
- A real Google Sheets write. The test uses a stub, not your Sheets file.
- The contents of the exported .xlsx (only that it was produced).
- Opening `scans.csv` in Excel, Google Sheets or R. Only the file's bytes were checked.
- `GET /api/scans`.
- Any frontend, camera, barcode or OCR behavior. The frontend is tried by hand on a phone and has no automated tests.

## Re-running

```
npm install
npm test
```

The test writes only to a temporary folder, so there is nothing to clean up.
