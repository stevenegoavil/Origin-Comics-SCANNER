# Ero-jiji Comics-SCAN frontend

Mobile-first React app for scanning comics into the log. Same scaffold as the CrunchesAudit frontend: Vite, React 19, React Router, Tailwind 4, shadcn-style components on base-ui, JetBrains Mono, oxlint, Vercel rewrites.

## Pages

| Route | What it does |
|---|---|
| `/` | Scan by barcode (photo, plus a live camera button where the browser supports it), cover text (Tesseract.js) or by hand, review, save. |
| `/history` | Everything scanned so far, newest first. Links to the GCD page when there was a match. |
| `/export` | Explains what is saved and where, and downloads the notes file (.csv) or the .xlsx. |
| `/help` | The scan steps, scan types and a troubleshooting list. |

A button in the header switches light and dark mode (saved in the browser). The small round logo next to it switches to the Origin Comics theme (red, black and gold); press it again to go back to dark.

## Backend

Matches `../backend/server.js`: `POST /api/lookup/text`, `GET /api/lookup/barcode/:code`, `POST /api/save`, `GET /api/scans`, `GET /api/export/csv|xlsx`. In dev, `/api` is proxied to `http://localhost:3000` (`API_TARGET` overrides). Start the backend first with `npm start` in the `backend` folder.

## Run

```bash
npm install
npm run dev
```

Open the **Wi-Fi** address Vite prints (for example `http://10.80.102.213:5173`) on a phone on the same network.

Barcodes are read from a photo, which works over plain http in any browser. Live camera scanning needs the Barcode Detection API (Chrome on Android) and a secure page (https or localhost), so it is hidden otherwise.
