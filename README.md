# Ero-jiji エロ爺 Comics-SCAN

Scan a comic or a Funko Pop with your phone, check the details, and save it to a spreadsheet-ready file.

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

Open the **Scan** page. At the top of the card, **Comic | Funko** switches what you are scanning. Leave it on **Comic**, then pick one of two ways:

| Tab | Use it for | How |
|---|---|---|
| **Barcode** | Comics with a barcode | **Scan barcode (take photo)**, or **Start live camera scan** (needs the https address). The 5-digit add-on beside the barcode is read too, or type it in the Add-on box. |
| **Manual** | Anything else, including old comics with no barcode | Search GCD by title and issue, or tap **Enter by hand** and type the details. |

For a comic with no barcode, look it up (Google Lens works) and use Manual.

After a scan you land on the **Review** form:

1. Check every field. Fix anything that's wrong or empty (series and issue are required).
2. Fill in what applies: **Price**, **Stock**, **Paid for** (optional, any text), **Signed** and who signed it, **Graded**, who graded it and the grade, **Wall book**, **Notes**.
3. If you see **Matched on GCD ↗ check it**, tap it to open that comic on comics.org and make sure it's the right one.
4. Tap **Save**.

You'll see a confirmation such as `Saved to notes file (scans.csv). Backup copy updated.` If the save fails you'll see an error instead, and nothing is written.

Every saved row records how it was entered: **barcode photo**, **barcode scan** (live camera), **barcode typed** or **manually inputted**. A half-filled form is kept if you switch tabs or reload.

---

## Scan a Funko Pop

On the **Scan** page, switch the card to **Funko**. Every Pop has a barcode on the box. Pick one way to enter it:

| Button | How |
|---|---|
| **Start live camera scan** | Same camera as the comic scanner: zoom, focus distance and a camera picker appear once it starts. Tap the picture to refocus. The camera you choose is remembered for both. |
| **Scan barcode (take photo)** | Take a photo of the barcode. |
| **Barcode box + Use barcode** | Type the digits on the box (at least 8). |
| **Enter by hand** | Skip the barcode and type everything in. |

The barcode is saved exactly as the box says it, whatever its size or where it was sold. Then the **Review** form opens:

1. If you have saved that barcode before, the name, genre, paid for and price are filled in from the last one. Check them.
2. Fill in **Funko name** (required), **Type** (Regular unless you change it: 6" Super Sized, 10" Jumbo, 18" Jumbo, Deluxe, 2-pack, 3-pack, 4-pack, Pop Rides, Pop Town, Pop Moment or Minis), **Genre**, **Price**, **Stock** (starts at 1), **Paid for** and **Notes**.
3. **Take photo of the Pop** (optional) keeps a picture of the whole figure.
4. Tap **Save**.

The date added and how it was entered are recorded for you. Each save is its own row: scanning the same box twice makes two rows, so change **Stock** instead if you have more than one.

---

## See what you've scanned

- **History** page: a list of everything you've scanned, newest first, with your small photos and the GCD cover. Tabs: **All**, **Comics** and **Funko**. A blue title opens that comic on GCD. A **not exported** tag means it hasn't been downloaded yet. Each row has **Delete**, and the top has **Delete history**. Anything not exported yet asks you twice.
- **Export** page: one button each for `.csv` and `.xlsx`, named `inventory-<date>`. The first columns (Title, Signed by, Payed for, Price, Stock, Notes) follow the inventory sheet. In the `.csv`, the comics come first, then a blank row, then the Funko rows under their own header (Funko Name, Genre, Payed for, Price, Stock, Notes, Type, Date Added, Barcode, Scan Method). The `.xlsx` has a **Comics** sheet and a **Funko** sheet. Photos are not in either file, but the last column, **ID**, is each row's reference number. Its photos in the `photos` folder are named `<ID>.jpg` (the barcode) and `<ID>-cover.jpg` (the cover, or the whole Pop), so a row and its pictures can always be matched. Excel shows long barcodes in a `.csv` as `8.89698E+11`; the `.xlsx` keeps them as text. After a download you can clear the history; everything is copied to the backup folder and checked first.
- **Dev** page: timing for each step of a scan, every request between the phone and the computer, camera diagnostics, and the raw GCD data.
- **Help** page: the same steps as this guide, inside the app.
- **Dark mode / Light mode** button (top right): switches the colors.

Your scans are stored in `backend\data` by default (`scans.csv`, `scans.jsonl`, and a `photos` folder). To keep them somewhere else, such as the D: drive, set `DATA_DIR` in `backend\.env` (for example `DATA_DIR=D:/ORIGIN_backfiles/data`). Funko rows always go to `scans.csv`. Each row's photos are named after the row's id, so they can be matched to it later. A backup copy is kept in `D:\ORIGIN_backfiles` (change it with `BACKUP_DIR` in `backend\.env`): a `live` folder updated after every save, `cleared-...` folders made before history is cleared, and `deleted` for single deletions.

---

## When you're done

Click each terminal window and press **Ctrl + C** to stop. Your saved scans stay in `scans.csv` in your data folder.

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
| No live camera button, or it won't start | Live scanning needs an https address. Open the **Dev** page: it shows whether the page is secure and the exact camera error. The photo button works everywhere. |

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
