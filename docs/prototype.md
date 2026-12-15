# ERO JIJI エロ爺じじい Comics-ScAN - Prototype
Description: building a mobile application using third party api's to help categorize comic collects for the purpose building a database for POS system. 

We are at prototype phase - Ideas will change with time.

## Update (2026-12-15)

Decisions from the review with the customer's old inventory sheet (`Comics Inventory 03-16-2021`):
- **Cover Text tab removed.** Old comics with no barcode are looked up by hand (Google Lens) and entered under Manual.
- **Row columns now start with the inventory sheet's:** Title, Signed by, Payed for ($), Price ($), Stock, Notes; then Grade, Graded by, Date Added (automatic), Signed, Graded, Wall Book, and the scan data (series, issue, cover date, publisher, creators, cover price, variant, barcode, add-on, GCD ID, scan method).
- **Signed, Graded and Wall Book are checkboxes** (with Signed by, Graded by and Grade fields). "Paid for" is optional free text.
- **Scan Method values:** barcode photo, barcode scan (live camera), barcode typed, manually inputted.
- **History** is a compact list with a small photo of the barcode and the GCD cover. Single delete and delete-all ask twice when the comics have not been exported.
- **Backups** go to `D:\ORIGIN_backfiles` (live copy after every save, a dated copy before clearing, a copy of single deletions).
- **Dev tab** shows step timing, browser-to-backend requests, backend request timing and camera diagnostics.
- **Later:** Funko database and barcode lookup (source not chosen); booths and the "is this a wall book?" prompt (needs a pricing API) belong to the POS stage.

## Update (2026-12-15, Funko section)

- **Scan page:** the card title is now `Scan  Comic | Funko`. Comic is unchanged. Funko has a barcode scan (live camera, photo, or typed digits) and "Enter by hand".
- **Funko Type:** a dropdown in the review form, default Regular: 6" Super Sized, 10" Jumbo, 18" Jumbo, Deluxe, 2-pack, 3-pack, 4-pack, Pop Rides, Pop Town, Pop Moment, Minis. Saved as `funkoType`, exported as the `Type` column (after Notes), filled in from the last record for a known barcode. Rows saved before this count as Regular. The list lives in `FUNKO_TYPES` (`backend/src/columns.js` and `frontend/src/lib/fields.js`).
- **Funko camera** matches the comic one: zoom, focus distance, camera picker (the saved camera is shared with comics) and stepped refocus. It reads the first barcode, with no add-on to wait for.
- **Funko fields** follow the customer's Funko tabs: Funko Name, Genre, Payed for ($), Price ($), Stock, Notes; plus Date Added (automatic), Barcode and Scan Method (barcode photo, barcode scan, barcode typed, manually inputted).
- **Barcode** is saved exactly as read (digits only, no add-on, no normalizing). When a barcode was saved before (a 12 digit and a 13 digit read of the same box count as the same), the form is filled from the last record: name, genre, paid for, price. That is the start of the owned Funko database; there is no outside Funko source.
- **Storage:** Funko rows are in the same `scans.jsonl` with `type: "funko"`, and always go to the notes file (`scans.csv`). `POST /api/save/funko`, `GET /api/lookup/funko/:code`.
- **Pop photo:** the Funko review form has an optional "Take photo of the Pop", saved like a comic cover photo (`<id>-cover.jpg` in `photos/`). Photos are not in the CSV or xlsx, only in History and the photos folder, backed up with everything else. Both exports end with an `ID` column (the row's reference number); its photos are `<ID>.jpg` and `<ID>-cover.jpg`, so rows and pictures match in the database.
- **History:** tabs All (first, the default), Comics and Funko. **Export:** one button per format. The CSV lists the comics, then a blank row, then the Funko header and rows. The .xlsx has a Comics sheet and a Funko sheet. Download names are now `inventory-<date>`.
- **Data location:** set `DATA_DIR` in `backend/.env` to keep scans, the notes file and photos outside the app folder. Currently `D:/ORIGIN_backfiles/data`, with backups in `D:/ORIGIN_backfiles` (`BACKUP_DIR`). The app code stays in `Documents\Origin_Comics`.
- **Not done:** eBay lookup by barcode (deferred), a photo reference in the exports, genre clean-up.

## Status as of 2026-12-08

**Built:** the JavaScript backend (Node + Express) in the `backend` folder. Smoke test passes (see `backend/test/README.md`). The React frontend is in the `frontend` folder (see `frontend/README.md`).
- `POST /api/lookup/text` searches GCD by title, issue and year (OCR path).
- `GET /api/lookup/barcode/:code` reports `supported:false`, because the GCD API docs list no barcode search. Barcode scans go to the manual fallback for now.
- `POST /api/save` writes one row and returns success only after the write completes. A failed write returns an error.
- `GET /api/scans` lists every confirmed scan, newest first (History page).
- `GET /api/export/csv` downloads the notes file. `GET /api/export/xlsx` downloads the manual .xlsx dump.
- GCD requests are throttled to 25 per minute.

**Notes file (default save target):** each confirmed comic is appended to `data/scans.csv` (UTF-8 CSV with a header row). It opens in Excel, imports to Google Sheets and reads in R. Set `SAVE_TARGET=sheets` in `.env` to write through `src/sheets.js` (Google Sheets) instead.

**Row columns (A to K):** Scanned At, Series, Issue, Cover Date, Publisher, Creators, Cover Price, Variant, Barcode, GCD ID, Scan Method. Scan Method is `barcode`, `ocr` or `manual`, and every save must include one.

**Frontend (built):** React app in `frontend`. Scan page (barcode photo, live camera where supported, cover-text OCR with Tesseract.js, manual entry), review form with a GCD link, History, Export, Help, light/dark mode. Barcodes are read from a photo with `@zxing/library`, so they work on plain http and in Firefox.

**Not built yet:** a match-picker screen (cover text uses the first GCD match, and the review form links to it for checking); `src/sheets.js` is a placeholder until the Google Sheets file is written.

**Checked:** the GCD routes `series/name/<title>/issue/<n>/` and `issue/<id>/` exist and return JSON with `count`, `next`, `previous` and `results`. Search results carry no publisher or creators, so those fields come back empty after a cover-text scan.

**Not verified yet:** the backend has not been run against live GCD with a registered login, and the field mapping in `src/gcd.js` has not been checked on a real backend response. The smoke test ran on Linux, not on the Windows machine.

## Scan-to-Sheet flow (mobile-first web app)
**Capture:** Open the app on the phone and point the camera at the comic.

**Layer 1: Barcode** ([Barcode Detection API](https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API)). If the book has a barcode, read it in the browser and get the number.

**Layer 2: Cover text fallback** ([Tesseract.js](https://github.com/naptha/tesseract.js)). If there's no barcode (vintage books), photograph the cover and OCR the title, issue number and cover date. Reference script: [picture-to-Excel](https://github.com/NripeshN/picture-to-Excel).

**Layer 3: Lookup** ([GCD, the Grand Comics Database](https://www.comics.org/), [source code](https://github.com/GrandComicsDatabase/gcd-django), [API docs](https://github.com/GrandComicsDatabase/gcd-django/wiki/API), [Python wrapper Grayven](https://grayven.readthedocs.io/en/stable)). Search by barcode or by the OCR text. Return the series, issue, publisher, creators, cover price, and variant info. For OCR results, show the top matches with covers, and you tap the correct one. Content license: [CC BY-SA 4.0](https://www.comics.org/contact/).

**Layer 4: Export.** Write the confirmed details as one row. Default: the notes file (`data/scans.csv`). Optional: Google Sheets ([free API](https://developers.google.com/sheets/api/limits)). A manual .xlsx dump is the fallback.

**Success confirmation:** The app shows success only after the write returns OK (the notes file write by default, the Sheets write when `SAVE_TARGET=sheets`). A failed write shows an error.

**Manual fallback:** If GCD finds nothing, you look the book up yourself ([Google Lens](https://lens.google.com/), for example) and type the details into the app, then export as normal.

**Later phase:** Replace Excel/Sheets with a database for the POS system, and add real-time selling prices.

## Visual flow

```mermaid
flowchart TD
    A([Open app on phone<br/>point camera at comic]) --> B{Has a barcode?}

    B -- Yes --> C[Layer 1: Barcode Detection API<br/>read barcode number]
    B -- No --> D[Layer 2: Tesseract.js OCR<br/>read title, issue number, cover date]

    C --> E[Layer 3: GCD lookup<br/>search by barcode]
    D --> F[Layer 3: GCD lookup<br/>search by OCR text]

    F --> G[Show top matches with covers<br/>tap the correct one]
    E --> H{Match found?}
    G --> H

    H -- No --> M[Manual fallback<br/>look it up yourself, e.g. Google Lens<br/>type details into the app]
    H -- Yes --> I[Confirmed comic details<br/>series, issue, publisher, creators,<br/>cover price, variants]
    M --> I

    I --> J[Layer 4: write one row<br/>notes file by default, Google Sheets optional]
    J --> K{Write returned OK?}
    K -- Yes --> L([Show SUCCESS])
    K -- No --> N([Show ERROR<br/>nothing saved])
    N -. fallback .-> O[Manual .xlsx dump]

    L --> P[End of session:<br/>check sheet for duplicates<br/>before shutdown]
```

Plain-text version (for viewers that do not render the diagram above):

```
 [Open app, point camera at comic]
               |
        Has a barcode?
         /           \
       Yes            No
        |              |
 Layer 1: Barcode   Layer 2: Tesseract.js OCR
 Detection API      (title, issue #, cover date)
        |              |
 Layer 3: GCD       Layer 3: GCD lookup
 (by barcode)       (by OCR text)
        |              |
        |        Show top matches + covers,
        |        tap the correct one
        \              /
         Match found?
          /         \
        Yes          No
         |            |
         |     Manual fallback (e.g. Google Lens),
         |     type details into the app
         \           /
     Confirmed comic details
               |
   Layer 4: write one row (notes file by default,
   Google Sheets optional)
               |
       Write returned OK?
         /           \
       Yes            No
        |              |
     SUCCESS        ERROR, nothing saved
        |              |
        |        Manual .xlsx dump
        |
 End of session: check sheet for duplicates
 before shutdown
```

## Third Party API's being used and their Purpose

| Tool | Layer | Purpose | Cost |
|---|---|---|---|
| [Barcode Detection API](https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API) (browser) | 1 | Reads UPC / EAN barcodes from the camera feed or a photo. Runs on the phone, no outside calls. | Free |
| [Tesseract.js](https://github.com/naptha/tesseract.js) (OCR in the browser) | 2 | Reads the title, issue number, and cover date from covers with no barcode. | Free |
| [GCD API](https://github.com/GrandComicsDatabase/gcd-django/wiki/API) (comics.org) | 3 | Looks up series, issue, publisher, creators, cover price, and variants. Python wrapper: [Grayven](https://grayven.readthedocs.io/en/stable). | Free |
| [Google Sheets API](https://developers.google.com/sheets/api/limits) (optional) | 4 | Writes one row per confirmed comic to the shared sheet when `SAVE_TARGET=sheets`. Needs a Google Cloud project and a service account (no billing account required). | Free (see Limitations) |

Reference only, not wired in: [picture-to-Excel](https://github.com/NripeshN/picture-to-Excel) (Tesseract OCR script that writes to Excel, MIT).

Data license: GCD content is CC BY-SA 4.0 (commercial use with attribution, derived data shared under the same license). GCD code is GPL-3.0.

## Limitations

- **Sheets API quota:** 300 reads and 300 writes per minute per project, 60 of each per minute per user per project. At 1 write per scan that is 3,600 scans an hour per user, 18,000 an hour per project. A service account counts as a single user. A batch request counts as one request. Working target: under 30 scans a minute.
- **Sheets billing:** One Google page says exceeding quota may be billed later in 2026, others say it is not. Confirm on Google's current page.
- **GCD rate limit:** Per the API docs (which say they may change): registered accounts 25 requests per minute and 2,000 per day, anonymous 30 per hour. The backend throttles itself to 25 per minute and needs a GCD login in `.env` to get the registered limit. At the daily cap and about 1 request per scan, that is about 2,000 scans a day.
- **GCD barcode search:** The API docs list no barcode search, so the backend returns `supported:false` and barcode scans fall to the manual fallback until another route is found.
- **GCD API stability:** The docs warn that fields and data format are not yet stable, and anonymous access may be disabled.
- **GCD data:** Bibliographic data and original cover price only. No market value, so real-time selling prices are not covered yet.
- **Barcode Detection API:** Experimental, limited browser availability (no Firefox), HTTPS only. The app also reads barcodes from a photo, which avoids both limits. It returns the number only, it does not identify the comic.
- **Vintage books:** Many older comics have no barcode, so they depend on OCR.
- **OCR accuracy:** Not measured on comic covers. Stylized logos and small corner text are likely misses, so results are matched against GCD and confirmed by tap before saving.
- **Duplicates:** The sheet is raw data and does not flag duplicates. The sheet is checked at the end of every session before shutdown, and a duplicate check on write costs one read per scan.
- **Google Lens:** No official public API. Used by hand only, as the manual fallback.
- **Common titles:** a title search can return thousands of matches (Batman #1 returned 2,997). The first is used, so check the GCD link before saving.
- **Prototype:** Ideas will change with time.


``` 
This is a product of NobleCockStudio 
```