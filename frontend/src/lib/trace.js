// Keeps the trail of the most recent scan so the Dev page can show how the result was found:
// OCR text -> parsed guess -> lookup request -> raw GCD response -> what was put in the form.
// Stored in sessionStorage so it survives switching tabs.
const KEY = 'comics-scan-trace';

export function setTrace(patch) {
  try {
    const cur = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    sessionStorage.setItem(KEY, JSON.stringify({ ...cur, ...patch, updatedAt: new Date().toISOString() }));
  } catch { /* storage can be unavailable; the trace is only a convenience */ }
}

export function startTrace(initial) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...initial, startedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));
  } catch { /* see above */ }
}

export function getTrace() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}
