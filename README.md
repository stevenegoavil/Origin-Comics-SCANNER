# Ero-jiji エロ爺 Comics-SCAN

Scan a comic with your phone, check the details, and save it to a spreadsheet-ready file.

This guide gets you from nothing to your first saved scan. Project notes and decisions are in [`docs/prototype.md`](docs/prototype.md).

---

## What you need

- A Windows computer with **Node.js** installed (check by typing `node -v` in a terminal; any recent version works).
- A phone on the **same Wi-Fi** as the computer.
- Internet, for looking comics up on the Grand Comics Database (GCD).

Nothing else. No accounts, no cloud services.

---

## First time only: install

Open a terminal in each folder and run `npm install`. This downloads what each part needs.

```
cd Origin_Comics\backend
npm install

cd ..\frontend
npm install
```

---

## Every time: start the app

The app has two parts. Start the backend first, then the frontend. Each one needs its own terminal window, and both must stay open while you scan.

**1. Backend** (saves and looks things up)

```
cd Origin_Comics\backend
npm start
```

You should see: `Ero Jiji Comics-SCAN on :3000`

**2. Frontend** (the screen you use)

```
cd Origin_Comics\frontend
npm run dev
```

You should see a few lines with web addresses. Look for the one that says **Wi-Fi**, for example:

```
➜  Network: http://10.80.102.213:5173/  Wi-Fi
```

---

## Open it

- **On the computer:** go to `http://localhost:5173`
- **On your phone:** open your browser and type the **Wi-Fi** address from the terminal, for example `http://10.80.102.213:5173`

Ignore the address that says "Ethernet". Your phone can't reach it.

---

## Scan a comic

Open the **Scan** page. Pick one of three ways:

| Tab | Use it for | How |
|---|---|---|
| **Barcode** | Newer comics with a barcode | Tap **Browse…**, take a photo of the barcode, keep it flat, close and in focus. |
| **Cover text** | Older comics with no barcode | Tap **Browse…**, take a photo of the front cover. The title, issue and date are read from it. |
| **Manual** | Anything else | Tap **Enter by hand** and type the details. |

After a scan you land on the **Review** form:

1. Check every field. Fix anything that's wrong or empty (series and issue are required).
2. If you see **Matched on GCD ↗ check it**, tap it to open that comic on comics.org and make sure it's the right one.
3. Tap **Save**.

You'll see a confirmation such as `Saved to notes file (scans.csv)`. If the save fails you'll see an error instead, and nothing is written.

**Good to know:** barcode scans can't be looked up automatically (GCD has no barcode search), so after a barcode scan only the barcode is filled in and you type the rest. Every saved row records how it was scanned: `barcode`, `ocr` or `manual`.

---

## See what you've scanned

- **History** page: every comic you've scanned, newest first. Tap a title to open it on GCD. A red **not saved** tag means that scan failed to write.
- **Export** page: explains what is saved and where, and lets you download your list as a `.csv` (opens in Excel or imports into Google Sheets) or as an `.xlsx` Excel file.
- **Help** page: the same steps as this guide, inside the app.
- **Dark mode / Light mode** button (top right): switches the colors. It remembers your choice.

Your scans are also stored on the computer at `backend\data\scans.csv`.

---

## When you're done

Click each terminal window and press **Ctrl + C** to stop. Your saved scans stay in `backend\data\scans.csv`.

---

## If something goes wrong

| What you see | What to do |
|---|---|
| `Cannot find module 'dotenv'` (or `express`) | Run `npm install` in the `backend` folder. |
| Phone can't open the page | Check the phone is on the same Wi-Fi, you used the **Wi-Fi** address, and both terminals are still running. Some public Wi-Fi blocks phones from reaching computers; try a home network or the phone's hotspot. |
| Windows asks about the firewall | Click **Allow** for private networks. |
| Page opens but saving or lookups fail | The backend isn't running. Start it first (`npm start` in `backend`). |
| `GCD rate limit reached` | Wait the number of seconds shown. Without a GCD login the limit is 30 lookups an hour. |
| No barcode found in the photo | Move closer, keep the barcode flat and well lit, and try again, or use **Manual**. |
| No live camera button | Normal. Live scanning only works in Chrome over https. The photo button works everywhere. |

---

## Optional: a GCD login for more lookups

1. Make a free account on comics.org and click the confirmation link in the email.
2. In `backend`, copy `.env.example` and name the copy `.env`.
3. In `.env`, fill in `GCD_USER` (your email) and `GCD_PASS` (your password).
4. Restart the backend (Ctrl + C, then `npm start`).

This raises the limit from 30 lookups an hour to 25 a minute (2,000 a day).

**Keep your password in `.env` only.** `.env` is ignored by git. `.env.example` is shared, so leave its `GCD_USER` and `GCD_PASS` empty.

---

## Folders

```
Origin_Comics\
  backend\    the server: lookups and saving
  frontend\   the app you see and use
  docs\       project notes
```
