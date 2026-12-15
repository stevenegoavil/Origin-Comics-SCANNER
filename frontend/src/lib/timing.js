// Timing for the Dev tab. Browser -> backend requests, and a step timeline for the last scan.
// Kept in sessionStorage so it survives switching tabs.
const K_REQ = 'comics-scan-requests';
const K_TL = 'comics-scan-timeline';

const read = (k, d) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const write = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* only a convenience */ } };

export function logRequest(r) {
  const list = read(K_REQ, []);
  list.push({ at: new Date().toISOString(), ...r });
  write(K_REQ, list.slice(-150));
}
export const getRequests = () => read(K_REQ, []).slice().reverse();

export function tlReset(label) {
  write(K_TL, { t0: Date.now(), steps: [{ label, at: 0 }] });
}
export function tlMark(label, detail) {
  const tl = read(K_TL, null);
  if (!tl) return;
  tl.steps.push({ label, at: Date.now() - tl.t0, ...(detail ? { detail } : {}) });
  write(K_TL, tl);
}
export const getTimeline = () => read(K_TL, null);
