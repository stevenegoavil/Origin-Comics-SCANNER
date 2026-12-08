# ERO JIJI エロ爺じじい Comics-ScAN - Prototype
Description: building a mobile application using third party api's to help categorize comic collects for the purpose building a database for POS system. 

We are at prototype phase - Ideas will change with time.

## Scan-to-Sheet flow (mobile-first web app)
**Capture:** Open the app on the phone and point the camera at the comic.

**Layer 1: Barcode** ([Barcode Detection API](https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API)). If the book has a barcode, read it in the browser and get the number.

**Layer 2: Cover text fallback** ([Tesseract.js](https://github.com/naptha/tesseract.js)). If there's no barcode (vintage books), photograph the cover and OCR the title, issue number and cover date. Reference script: [picture-to-Excel](https://github.com/NripeshN/picture-to-Excel).

**Layer 3: Lookup** ([GCD, the Grand Comics Database](https://www.comics.org/), [source code](https://github.com/GrandComicsDatabase/gcd-django), [API docs](https://github.com/GrandComicsDatabase/gcd-django/wiki/API), [Python wrapper Grayven](https://grayven.readthedocs.io/en/stable)). Search by barcode or by the OCR text. Return the series, issue, publisher, creators, cover price, and variant info. For OCR results, show the top matches with covers, and you tap the correct one. Content license: [CC BY-SA 4.0](https://www.comics.org/contact/).

**Layer 4: Export.** Write the confirmed details as one row in Google Sheets ([free API](https://developers.google.com/sheets/api/limits)), with a manual .xlsx dump as the fallback.

**Success confirmation:** The app shows success only after the Sheets write returns OK. A failed write shows an error.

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

    I --> J[Layer 4: Google Sheets API<br/>write one row]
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
   Layer 4: Google Sheets API, write one row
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
| [Google Sheets API](https://developers.google.com/sheets/api/limits) | 4 | Writes one row per confirmed comic to the shared sheet. | Free (see Limitations) |

Reference only, not wired in: [picture-to-Excel](https://github.com/NripeshN/picture-to-Excel) (Tesseract OCR script that writes to Excel, MIT).

Data license: GCD content is CC BY-SA 4.0 (commercial use with attribution, derived data shared under the same license). GCD code is GPL-3.0.

## Limitations

- **Sheets API quota:** 300 reads and 300 writes per minute per project, 60 of each per minute per user per project. At 1 write per scan that is 3,600 scans an hour per user, 18,000 an hour per project. A service account counts as a single user. A batch request counts as one request. Working target: under 30 scans a minute.
- **Sheets billing:** One Google page says exceeding quota may be billed later in 2026, others say it is not. Confirm on Google's current page.
- **GCD rate limit:** The API has one, but its number is not known yet. It sets the real hourly ceiling.
- **GCD barcode search:** Not confirmed that the API can search by barcode.
- **GCD data:** Bibliographic data and original cover price only. No market value, so real-time selling prices are not covered yet.
- **Barcode Detection API:** Experimental, limited browser availability, HTTPS only. Supported devices and browsers need testing. It returns the number only, it does not identify the comic.
- **Vintage books:** Many older comics have no barcode, so they depend on OCR.
- **OCR accuracy:** Not measured on comic covers. Stylized logos and small corner text are likely misses, so results are matched against GCD and confirmed by tap before saving.
- **Duplicates:** The sheet is raw data and does not flag duplicates. The sheet is checked at the end of every session before shutdown, and a duplicate check on write costs one read per scan.
- **Google Lens:** No official public API. Used by hand only, as the manual fallback.
- **Prototype:** Ideas will change with time.


``` 
This is a product of NobleCockStudio 
```