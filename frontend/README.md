# Ero-jiji Comics-SCAN frontend

Mobile-first React app for scanning comics into the log. Same scaffold as the CrunchesAudit frontend: Vite, React 19, React Router, Tailwind 4, shadcn-style components on base-ui, JetBrains Mono, oxlint, Vercel rewrites.

## Pages

| Route | What it does |
|---|---|
| `/` | Scan by barcode (Barcode Detection API), cover text (Tesseract.js) or by hand, review, save. |
| `/export` | Download the notes file (.csv) or the .xlsx dump. |

## Backend

Matches `../backend/server.js`: `POST /api/lookup/text`, `GET /api/lookup/barcode/:code`, `POST /api/save`, `GET /api/export/csv|xlsx`. In dev, `/api` is proxied to `http://localhost:3000` (`API_TARGET` overrides). Start the backend first with `npm start` in the `backend` folder.

## Run

```bash
npm install
npm run dev
```

Camera access needs https or localhost. For testing on a phone over the LAN, use an https tunnel.
