# _to_delete

Files and folders moved here instead of being deleted outright, because they weren't safe to permanently remove at the time (no delete permission granted, or kept as a safety net). Nothing in here is part of the active app — it's held for reference or final cleanup.

## Contents

- **`_tab.jsx.txt`** — a React component (originally a `.jsx` file), renamed with a `.txt` extension to pull it out of the build without deleting it.
- **`ocr.js.removed`** — an OCR-related script, renamed with a `.removed` extension for the same reason.
- **`stray-test-backup/ORIGIN_backfiles/live/`** — a backup of live scan data (`scans.csv`, `scans.jsonl`) pulled out of the working tree, likely before a test run or cleanup that could have overwritten it.

## Convention

Files headed for deletion are renamed (`.txt`, `.removed`) or moved into this folder rather than deleted, when permanent deletion wasn't authorized. Review periodically and delete for real once confirmed unneeded — nothing here is referenced by the running app.
