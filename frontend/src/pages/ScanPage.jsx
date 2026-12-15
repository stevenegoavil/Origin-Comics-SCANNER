import { useState, useRef, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { RunLog, MethodBadge, PhotoButton } from '@/components/bits';
import { lookupBarcode, lookupText, lookupIssue, lookupIssueFull, saveComic, gcdUrl } from '@/lib/api';
import { decodePhoto, readCode } from '@/lib/barcode';
import { useRunner } from '@/lib/use-runner';
import { startTrace, setTrace, getTrace } from '@/lib/trace';
import { EMPTY, withSplitBarcode } from '@/lib/fields';
import { canvasToJpeg, fileToJpeg } from '@/lib/photo';
import { tlReset, tlMark } from '@/lib/timing';
import { FunkoScanner, FunkoReview } from '@/pages/FunkoScan';

const input = 'w-full text-base px-3 py-3 mt-1 border font-mono bg-background';
const NEW_TRACE = { request: null, response: null, matches: [], raws: [], picked: null, detail: null, form: null, error: null };

// A GCD record only overwrites a form field when it actually has a value, so a gap in the GCD
// record can never wipe out what was read from the cover.
const filled = (m) => Object.fromEntries(
  Object.entries(m).filter(([k, v]) => k in EMPTY && v !== '' && v != null),
);

const check = 'size-5 accent-current';

function Review({ method, fields, setFields, photo, setPhoto, coverPhoto, setCoverPhoto, onSaved }) {
  const runner = useRunner();
  const set = (k) => (e) => setFields({ ...fields, [k]: e.target.value });
  const toggle = (k) => (e) => setFields({ ...fields, [k]: e.target.checked });
  const digits = (k, n) => (e) => setFields({ ...fields, [k]: e.target.value.replace(/\D/g, '').slice(0, n) });

  const save = (e) => {
    e.preventDefault();
    runner.run(async (log) => {
      if (method === 'manual' && !coverPhoto) throw new Error('Take a photo of the cover first. It is required for a manual entry.');
      tlMark('save sent');
      const { coverUrl, ...rest } = fields;
      const r = await saveComic({ ...rest, coverUrl, scanMethod: method, photo: photo || undefined, coverPhoto: coverPhoto || undefined });
      tlMark('save done');
      log(r.message);
      onSaved(r, `${fields.series} #${fields.issue}`);
    });
  };

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>Review <MethodBadge method={method} /></CardTitle>
        <CardDescription>
          Check the details, fix anything wrong, then save.{' '}
          {fields.gcdId
            ? <a className="underline underline-offset-2 text-blue-500" href={gcdUrl(fields.gcdId)} target="_blank" rel="noreferrer">Matched on GCD ↗ check it</a>
            : 'No GCD match, details are as read or typed.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {(fields.coverUrl || photo || coverPhoto) && (
          <div className="flex gap-3 mb-4">
            {coverPhoto && <img src={coverPhoto} alt="Your cover photo" className="h-28 border" />}
            {photo && <img src={photo} alt="Your barcode photo" className="h-28 border" />}
            {fields.coverUrl && <img src={fields.coverUrl} alt="Cover from GCD" loading="lazy" referrerPolicy="no-referrer" className="h-28 border" />}
          </div>
        )}
        <form onSubmit={save} className="space-y-3 [&_label]:min-w-0">
          {method === 'manual' && (
            <div className="space-y-2">
              <PhotoButton onFile={async (f) => setCoverPhoto(await fileToJpeg(f).catch(() => ''))}>
                {coverPhoto ? 'Retake cover photo' : 'Take cover photo (required)'}
              </PhotoButton>
              <PhotoButton onFile={async (f) => setPhoto(await fileToJpeg(f).catch(() => ''))}>
                {photo ? 'Retake barcode photo' : 'Take barcode photo (optional)'}
              </PhotoButton>
              {!coverPhoto && <p className="text-sm text-amber-500">A cover photo is required before you can save.</p>}
            </div>
          )}
          <label className="block text-sm text-muted-foreground">Series
            <input className={input} value={fields.series} onChange={set('series')} required />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-muted-foreground">Issue
              <input className={input} value={fields.issue} onChange={set('issue')} required />
            </label>
            <label className="block text-sm text-muted-foreground">Cover date
              <input className={input} value={fields.coverDate} onChange={set('coverDate')} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-muted-foreground">Publisher
              <input className={input} value={fields.publisher} onChange={set('publisher')} />
            </label>
            <label className="block text-sm text-muted-foreground">Variant
              <input className={input} value={fields.variant} onChange={set('variant')} />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="col-span-2 block text-sm text-muted-foreground">Barcode (12 or 13 digits)
              <input className={input} value={fields.barcode} onChange={digits('barcode', 13)} inputMode="numeric" />
            </label>
            <label className="block text-sm text-muted-foreground">Add-on (5)
              <input className={input} value={fields.addOn} onChange={digits('addOn', 5)} inputMode="numeric" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-muted-foreground">Creators
              <input className={input} value={fields.creators} onChange={set('creators')} />
            </label>
            <label className="block text-sm text-muted-foreground">Cover price
              <input className={input} value={fields.coverPrice} onChange={set('coverPrice')} />
            </label>
          </div>

          <div className="pt-3 border-t text-sm font-semibold">Inventory</div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-sm text-muted-foreground">Price ($)
              <input className={input} value={fields.price} onChange={set('price')} inputMode="decimal" />
            </label>
            <label className="block text-sm text-muted-foreground">Stock
              <input className={input} value={fields.stock} onChange={digits('stock', 4)} inputMode="numeric" />
            </label>
            <label className="block text-sm text-muted-foreground">Paid for ($)
              <input className={input} value={fields.paidFor} onChange={set('paidFor')} />
            </label>
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-3 items-end">
            <label className="flex items-center gap-2 text-sm pb-3"><input type="checkbox" className={check} checked={fields.signed} onChange={toggle('signed')} />Signed</label>
            <label className="block text-sm text-muted-foreground">Signed by
              <input className={input} value={fields.signedBy} onChange={set('signedBy')} disabled={!fields.signed} placeholder="artist or whoever" />
            </label>
          </div>
          <div className="grid grid-cols-[auto_1fr_4.5rem] gap-3 items-end">
            <label className="flex items-center gap-2 text-sm pb-3"><input type="checkbox" className={check} checked={fields.graded} onChange={toggle('graded')} />Graded</label>
            <label className="block text-sm text-muted-foreground">Graded by
              <input className={input} value={fields.gradedBy} onChange={set('gradedBy')} disabled={!fields.graded} placeholder="CGC, CBCS…" />
            </label>
            <label className="block text-sm text-muted-foreground">Grade
              <input className={input} value={fields.grade} onChange={set('grade')} disabled={!fields.graded} placeholder="9.8" />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className={check} checked={fields.wallBook} onChange={toggle('wallBook')} />Wall book (high value or sought after)</label>
          <label className="block text-sm text-muted-foreground">Notes
            <input className={input} value={fields.notes} onChange={set('notes')} />
          </label>
          <Button type="submit" variant="secondary" size="lg" className="w-full h-12 text-base" disabled={runner.busy}>Save</Button>
        </form>
        <RunLog runner={runner} />
      </CardContent>
    </Card>
  );
}

// ---- GCD search: editable title / issue / year, numbered results with covers, "More" for the next page ----

function useGcdSearch() {
  const [s, setS] = useState({ rows: [], page: 0, total: 0, hasMore: false, busy: false, error: null, searched: false, query: null });

  const search = useCallback(async (query, page = 1) => {
    setS((p) => ({ ...p, busy: true, error: null, ...(page === 1 ? { rows: [], total: 0, hasMore: false, searched: false } : {}) }));
    if (page === 1) setTrace({ request: query, response: null, matches: [], raws: [], picked: null, detail: null, form: null, error: null });
    try {
      const r = await lookupText({ ...query, page });
      const prev = page === 1 ? { matches: [], raws: [] } : getTrace() ?? { matches: [], raws: [] };
      setTrace({
        request: { ...query, page },
        response: r.debug ?? null,
        matches: [...(prev.matches ?? []), ...r.matches],
        raws: [...(prev.raws ?? []), ...(r.debug?.raw ?? [])],
      });
      setS((p) => ({
        ...p, busy: false, searched: true, query,
        page: r.page ?? page, total: r.total ?? r.matches.length, hasMore: Boolean(r.hasMore),
        rows: page === 1 ? r.matches : [...p.rows, ...r.matches],
      }));
    } catch (e) {
      setTrace({ error: e.message, response: e.debug ?? null });
      setS((p) => ({ ...p, busy: false, error: e.message }));
    }
  }, []);

  return { ...s, search };
}

function SearchForm({ query, setQuery, onSearch, busy }) {
  const set = (k) => (e) => setQuery({ ...query, [k]: e.target.value });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSearch(); }} className="space-y-3">
      <label className="block text-sm text-muted-foreground">Series title
        <input className={input} value={query.title} onChange={set('title')} placeholder="Spider-Gwen" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm text-muted-foreground">Issue number
          <input className={input} value={query.issue} onChange={set('issue')} placeholder="1" inputMode="numeric" />
        </label>
        <label className="block text-sm text-muted-foreground">Year (optional)
          <input className={input} value={query.year} onChange={set('year')} placeholder="2015" inputMode="numeric" />
        </label>
      </div>
      <Button type="submit" variant="secondary" size="lg" className="w-full h-12 text-base" disabled={busy || !query.title.trim()}>
        {busy ? 'Searching…' : 'Search GCD'}
      </Button>
    </form>
  );
}

function Results({ gcd, base, onResult }) {
  const [details, setDetails] = useState({});
  const [tick, setTick] = useState(0);
  const [pickedId, setPickedId] = useState(null);
  const seen = useRef(new Set());
  const pickRunner = useRunner();
  const { rows } = gcd;

  // The search list has no cover, so each row's issue record is fetched one at a time (the backend
  // caches them). Stops on a rate limit; "Retry covers" continues.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const r of rows) {
        if (cancelled) return;
        if (!r.gcdId || r.kind !== 'issue' || seen.current.has(r.gcdId)) continue;
        seen.current.add(r.gcdId);
        try {
          const { issue } = await lookupIssue(r.gcdId);
          setDetails((d) => ({ ...d, [r.gcdId]: issue }));
        } catch (e) {
          seen.current.delete(r.gcdId);
          setDetails((d) => ({ ...d, [r.gcdId]: { error: e.message } }));
          if (e.httpStatus === 429) return;
        }
      }
    })();
    return () => { cancelled = true; };
  }, [rows, tick]);

  const retry = () => {
    setDetails((d) => Object.fromEntries(Object.entries(d).filter(([, v]) => !v.error)));
    setTick((t) => t + 1);
  };

  const choose = (m) => pickRunner.run(async (log) => {
    setPickedId(m.gcdId);
    log('Fetching the full issue record…');
    const r = await lookupIssueFull(m.gcdId);
    const form = { ...EMPTY, ...base, ...filled(r.issue) };
    setTrace({ picked: m, detail: r, form });
    (r.debug?.warnings ?? []).forEach((w) => log(w));
    onResult(form);
    log('Review form filled in below.');
  });

  if (gcd.error) return <p className="text-sm text-destructive break-words">{gcd.error}</p>;
  if (gcd.searched && !rows.length) {
    return <p className="text-sm text-muted-foreground">No matches in GCD. Try a shorter title or remove the year.</p>;
  }
  if (!rows.length) return null;

  const failed = Object.values(details).some((d) => d?.error);

  return (
    <div className="mt-2 space-y-2">
      <div className="text-sm text-muted-foreground">
        Showing {rows.length} of {gcd.total}. Tap the one that is your comic.
      </div>
      {rows.map((m, i) => {
        const d = details[m.gcdId];
        const picked = pickedId === m.gcdId;
        return (
          <div key={`${m.gcdId}-${i}`} className={`border p-3 text-sm font-mono ${picked ? 'border-foreground' : ''}`}>
            <div className="flex gap-3">
              <div className="w-16 shrink-0">
                {d?.coverUrl ? (
                  <img src={d.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-16 border" />
                ) : (
                  <div className="w-16 h-24 border grid place-items-center text-xs text-muted-foreground text-center">
                    {m.kind !== 'issue' ? 'n/a' : d ? (d.error ? 'cover failed' : 'no cover') : 'loading…'}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="break-words">
                  {i + 1}. {m.series || '(no series name)'}{m.issue ? ` #${m.issue}` : ''}
                  {m.variantOf && <Badge variant="outline" className="ml-2">variant</Badge>}
                </div>
                <div className="text-muted-foreground break-words">
                  {[m.coverDate, m.coverPrice, m.pageCount ? `${m.pageCount} pages` : ''].filter(Boolean).join(' · ') || '(no details in list)'}
                </div>
                {d?.barcode && <div className="text-muted-foreground break-all">barcode {d.barcode}</div>}
                {m.kind !== 'issue' && <div className="text-muted-foreground">record type: {m.kind}</div>}
              </div>
              <div className="flex flex-col items-end gap-2 shrink-0">
                <Button type="button" variant={picked ? 'default' : 'secondary'} size="sm" onClick={() => choose(m)} disabled={pickRunner.busy || m.kind !== 'issue'}>
                  {picked && !pickRunner.busy && !pickRunner.error ? 'Using this' : 'Use this'}
                </Button>
                {m.gcdId && (
                  <a className="underline underline-offset-2 text-muted-foreground" href={gcdUrl(m.gcdId)} target="_blank" rel="noreferrer">GCD ↗</a>
                )}
              </div>
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        {gcd.hasMore && (
          <Button type="button" variant="secondary" size="lg" className="flex-1 h-12 text-base" onClick={() => gcd.search(gcd.query, gcd.page + 1)} disabled={gcd.busy}>
            {gcd.busy ? 'Loading…' : 'More results'}
          </Button>
        )}
        {failed && <Button type="button" variant="outline" size="lg" className="h-12 text-base" onClick={retry}>Retry covers</Button>}
      </div>
      <RunLog runner={pickRunner} />
    </div>
  );
}

function BarcodeTab({ onResult: emitResult }) {
  // how this scan arrived and the small photo of it; attached to whatever the review form gets
  const src = useRef({ method: 'barcode-typed', photo: '' });
  const onResult = (f) => emitResult(f, src.current.method, src.current.photo);
  const video = useRef(null);
  const canvas = useRef(null);
  const stream = useRef(null);
  const [active, setActive] = useState(false);
  // live camera controls: what this phone's camera lets the page change, and the current values
  const [ranges, setRanges] = useState(null);
  const [zoomV, setZoomV] = useState(1);
  const [focusV, setFocusV] = useState(null);
  const [cams, setCams] = useState([]);
  const [camId, setCamId] = useState(() => { try { return localStorage.getItem('comics-scan-camera') || ''; } catch { return ''; } });
  const [code, setCode] = useState('');
  const [addOn, setAddOn] = useState('');
  const [shown, setShown] = useState(10);
  const [look, setLook] = useState({ rows: [], total: 0, matchType: null, searched: false, busy: false, error: null, note: '' });
  const runner = useRunner();
  const canLive = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setActive(false);
  };
  useEffect(() => stop, []);

  const lookup = async (full, log) => {
    const digits = full.replace(/\D/g, '');
    setShown(10);
    setLook((l) => ({ ...l, busy: true, error: null, searched: false, rows: [] }));
    log?.(`Looking up ${digits} in the local GCD database…`);
    tlMark('lookup sent', digits);
    let r;
    try {
      r = await lookupBarcode(digits);
      tlMark('lookup done', `${r.total ?? 0} matches (${r.matchType ?? 'unsupported'})`);
    } catch (e) {
      startTrace({ ...NEW_TRACE, barcode: digits, request: { barcode: digits }, response: e.debug ?? null, error: e.message });
      setLook((l) => ({ ...l, busy: false, searched: true, error: e.message }));
      throw e;
    }
    startTrace({ ...NEW_TRACE, barcode: digits, request: { barcode: digits }, response: r, matches: r.matches ?? [] });
    const base = { ...EMPTY, barcode: digits };
    if (!r.supported) {
      setLook({ rows: [], total: 0, matchType: 'none', searched: true, busy: false, error: null, note: r.reason });
      onResult(base);
      return;
    }
    const note = {
      exact: '',
      'upc-only': 'No add-on was given, so these are every issue that shares the main code. Enter the 5-digit add-on to narrow it down.',
      'upc-fallback': 'That exact code is not in GCD. These share its main code; the right issue may not be listed.',
      none: 'Nothing in GCD has that barcode. Fill in the details by hand, or try the cover text.',
    }[r.matchType];
    setLook({ rows: r.matches, total: r.total, matchType: r.matchType, searched: true, busy: false, error: null, note });
    if (r.matchType === 'exact' && r.matches.length === 1) {
      log?.('One exact match, fetching the full issue record…');
      const full2 = await lookupIssueFull(r.matches[0].gcdId);
      tlMark('full issue fetched');
      const form = { ...EMPTY, ...base, ...filled(full2.issue) };
      setTrace({ picked: r.matches[0], detail: full2, form });
      onResult(form);
      tlMark('review form filled');
      log?.('Review form filled in below.');
    } else if (r.matchType === 'none') {
      onResult(base);
    }
  };

  // A scan gives a main code and maybe an add-on. Only a full code (or the person's choice) goes on to the lookup.
  const accept = (p, log, method, photo) => {
    src.current = { method, photo: photo || '' };
    setCode(p.main);
    setAddOn(p.addOn);
    if (p.addOn) return lookup(p.full, log);
    log?.(`Read ${p.main} but no add-on. Type the 5 digits printed beside the barcode, or tap "No add-on".`);
    setLook({ rows: [], total: 0, matchType: null, searched: false, busy: false, error: null, note: '' });
  };

  const pickPhoto = (file) => runner.run(async (log) => {
    tlReset('photo taken');
    log(`Photo received (${Math.round(file.size / 1024)} KB), reading barcode…`);
    const [code2, photo] = await Promise.all([decodePhoto(file, log), fileToJpeg(file).catch(() => '')]);
    tlMark('barcode decoded', code2.addOn ? `${code2.main} + ${code2.addOn}` : `${code2.main}, no add-on`);
    await accept(code2, log, 'barcode-photo', photo);
  });

  // Focus. Many phones only expose manual focus to web pages, so "refocus" steps through a few
  // focus distances while the scan loop keeps trying each frame. Tapping the camera does a step.
  const focus = useRef({ track: null, caps: null, dists: [], i: -1, log: null });

  const refocus = async () => {
    const { track, caps, dists, log, manual } = focus.current;
    if (!track || !caps || manual) return; // once you move the Focus slider, the app stops changing focus by itself
    try {
      if (caps.focusMode?.includes('single-shot')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
        log?.('Refocusing…');
      } else if (dists.length) {
        focus.current.i = (focus.current.i + 1) % dists.length;
        const d = dists[focus.current.i];
        await track.applyConstraints({ advanced: [{ focusMode: 'manual', focusDistance: d }] });
        log?.(`Focus distance ${d.toFixed(2)}`);
      }
    } catch (e) {
      log?.(`Focus change failed: ${e.message}`);
    }
  };

  const start = () => runner.run(async (log) => {
    tlReset('live camera requested');
    const cam = { secure: window.isSecureContext, protocol: location.protocol, host: location.host, hasMediaDevices: Boolean(navigator.mediaDevices?.getUserMedia), ua: navigator.userAgent, frames: 0, decodeMsTotal: 0, reads: 0 };
    setTrace({ camera: cam });
    try {
      const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
      try {
        stream.current = await navigator.mediaDevices.getUserMedia({
          video: camId ? { deviceId: { exact: camId }, ...size } : { facingMode: { ideal: 'environment' }, ...size },
        });
      } catch (e) {
        if (!camId) throw e;
        log('The chosen camera is not available, using the default back camera.');
        stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, ...size } });
      }
    } catch (e) {
      setTrace({ camera: { ...cam, error: `${e.name}: ${e.message}` } });
      throw new Error(`Camera did not start (${e.name}: ${e.message}). Page is ${window.isSecureContext ? 'secure' : 'NOT secure (needs https)'}.`);
    }
    tlMark('camera opened');
    video.current.srcObject = stream.current;
    await video.current.play();
    setActive(true);
    const track = stream.current.getVideoTracks()[0];
    let caps = {};
    try { caps = track.getCapabilities?.() ?? {}; } catch { /* some browsers have no capabilities */ }
    const modes = caps.focusMode ?? [];
    const fd = caps.focusDistance;
    const dists = fd && Number.isFinite(fd.min) && Number.isFinite(fd.max)
      ? [0.1, 0.14, 0.2, 0.28, 0.4].map((d) => Math.min(fd.max, Math.max(fd.min, d))).filter((d, i, arr) => arr.indexOf(d) === i)
      : [];
    focus.current = { track, caps, dists, i: -1, log, manual: false };
    cam.capabilities = { zoom: caps.zoom, focusDistance: caps.focusDistance, focusMode: caps.focusMode };
    setRanges({ zoom: caps.zoom ?? null, focus: fd && Number.isFinite(fd.min) ? fd : null });
    const cur = track.getSettings?.() ?? {};
    setFocusV(cur.focusDistance ?? null);
    try { setCams((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')); } catch { /* list is optional */ }
    // A fixed-focus camera is sharp only at arm's length, where a barcode is small, so start zoomed in.
    if (caps.zoom && caps.zoom.max > 1) {
      const z = Math.min(caps.zoom.max, Math.max(caps.zoom.min ?? 1, 2));
      try { await track.applyConstraints({ advanced: [{ zoom: z }] }); setZoomV(z); log(`Zoom ${z}x (range ${caps.zoom.min} to ${caps.zoom.max}).`); } catch (e) { log(`Zoom failed: ${e.message}`); }
    } else {
      setZoomV(1);
    }
    try {
      if (modes.includes('continuous')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
        log('Autofocus: continuous.');
      } else {
        log(`Focus modes offered by this camera: ${modes.join(', ') || 'none'}${dists.length ? '; focus distance can be set' : '; no focus distance control'}. Tap the camera to refocus.`);
        await refocus();
      }
    } catch (e) {
      log(`Autofocus request failed: ${e.message}`);
    }
    log('Hold the barcode about 15 cm away, keep it still, and tap the camera if it looks blurry.');
    let mainOnly = null;
    let mainPhoto = '';
    let lastTrace = Date.now();
    let lastFocusStep = Date.now();
    const startedAt = Date.now();
    while (stream.current) {
      const v = video.current;
      if (v.videoWidth) {
        // Read exactly what the box shows: the middle of the frame, cropped to the box's 16:9 shape.
        const A = 16 / 9;
        let sx = 0; let sy = 0; let sw = v.videoWidth; let sh = v.videoHeight;
        if (sw / sh < A) { sh = Math.round(sw / A); sy = Math.round((v.videoHeight - sh) / 2); }
        else { sw = Math.round(sh * A); sx = Math.round((v.videoWidth - sw) / 2); }
        const k = Math.min(1, 1600 / Math.max(sw, sh));
        const c = canvas.current;
        c.width = Math.round(sw * k); c.height = Math.round(sh * k);
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
        const td = performance.now();
        const p = await readCode(ctx.getImageData(0, 0, c.width, c.height)).catch(() => null);
        cam.frames += 1; cam.decodeMsTotal += performance.now() - td; if (p) cam.reads += 1;
        if (Date.now() - lastTrace > 2000) {
          lastTrace = Date.now();
          setTrace({ camera: { ...cam, avgDecodeMs: Math.round(cam.decodeMsTotal / cam.frames), frameSize: `${c.width}x${c.height}`, track: track.label, settings: track.getSettings?.() } });
        }
        if (p?.addOn) {
          const photo = canvasToJpeg(c);
          stop();
          tlMark('barcode decoded', `${p.main} + ${p.addOn}`);
          await accept(p, log, 'barcode-live', photo);
          return;
        }
        if (p && !mainOnly) { mainOnly = p; mainPhoto = canvasToJpeg(c); log(`Read ${p.main}. Keep going until the add-on is read, or stop and type it.`); setCode(p.main); }
        // Nothing read for a few seconds on a manual-focus camera: try the next focus distance.
        if (!p && !modes.includes('continuous') && Date.now() - lastFocusStep > 2500) { lastFocusStep = Date.now(); await refocus(); }
      }
      if (mainOnly && Date.now() - startedAt > 15000) {
        stop();
        tlMark('barcode decoded', `${mainOnly.main}, no add-on`);
        await accept(mainOnly, log, 'barcode-live', mainPhoto);
        return;
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  });

  const applyLive = async (c) => {
    try { await focus.current.track?.applyConstraints({ advanced: [c] }); } catch (e) { setTrace({ cameraError: e.message }); }
  };
  const onZoom = (e) => { const v = Number(e.target.value); setZoomV(v); applyLive({ zoom: v }); };
  const onFocus = (e) => {
    const v = Number(e.target.value);
    focus.current.manual = true;
    setFocusV(v);
    applyLive({ focusMode: 'manual', focusDistance: v });
  };
  const pickCam = (e) => {
    const id = e.target.value;
    setCamId(id);
    try { localStorage.setItem('comics-scan-camera', id); } catch { /* optional */ }
    if (active) { stop(); setTimeout(() => document.getElementById('start-live')?.click(), 400); }
  };

  const typed = (setter, n) => (e) => setter(e.target.value.replace(/\D/g, '').slice(0, n));
  const go = (withAddOn) => runner.run((log) => {
    // keep the photo if this lookup is for the code just scanned; a freshly typed number has none
    if (src.current.method === 'barcode-typed') src.current = { method: 'barcode-typed', photo: '' };
    tlReset('barcode typed');
    return lookup(withAddOn ? `${code}${addOn}` : code, log);
  });
  const codeOk = code.length >= 12;

  const gcd = {
    rows: look.rows.slice(0, shown), total: look.total, hasMore: shown < look.rows.length, busy: false,
    error: null, searched: false, query: null, page: 1,
    search: () => setShown((n) => n + 10),
  };

  return (
    <div className="space-y-3">
      <video ref={video} playsInline muted onClick={refocus} className={`w-full aspect-video object-cover bg-black border ${active ? '' : 'hidden'}`} />
      <canvas ref={canvas} className="hidden" />
      {canLive && (active
        ? <Button variant="secondary" size="lg" className="w-full h-14 text-base" onClick={stop}>Stop camera</Button>
        : <Button id="start-live" variant="secondary" size="lg" className="w-full h-14 text-base" onClick={start} disabled={runner.busy}>Start live camera scan</Button>)}
      {canLive && active && ranges && (
        <div className="space-y-3 border p-3 text-sm text-muted-foreground">
          {ranges.zoom && ranges.zoom.max > ranges.zoom.min && (
            <label className="block">Zoom {zoomV.toFixed(1)}x
              <input type="range" className="w-full" min={ranges.zoom.min} max={ranges.zoom.max} step={ranges.zoom.step || 0.1} value={zoomV} onChange={onZoom} />
            </label>
          )}
          {ranges.focus && focusV != null && (
            <label className="block">Focus distance {Number(focusV).toFixed(2)} (drag until the barcode is sharp)
              <input type="range" className="w-full" min={ranges.focus.min} max={ranges.focus.max} step={ranges.focus.step || 0.01} value={focusV} onChange={onFocus} />
            </label>
          )}
          {cams.length > 1 && (
            <label className="block">Camera
              <select className={input} value={camId || cams.find((c) => /back|environment/i.test(c.label))?.deviceId || ''} onChange={pickCam}>
                {cams.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {!canLive && (
        <p className="text-sm text-muted-foreground">Live camera scanning needs a secure page (https) in this browser. Take a photo of the barcode instead.</p>
      )}
      <PhotoButton onFile={pickPhoto} disabled={runner.busy}>Scan barcode (take photo)</PhotoButton>

      <div className="grid grid-cols-3 gap-3 items-end">
        <label className="col-span-2 block text-sm text-muted-foreground">Barcode (12 or 13 digits)
          <input className={input} value={code} onChange={typed(setCode, 13)} placeholder="759606081967" inputMode="numeric" />
        </label>
        <label className="block text-sm text-muted-foreground">Add-on (5)
          <input className={input} value={addOn} onChange={typed(setAddOn, 5)} placeholder="00111" inputMode="numeric" />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="lg" className="flex-1 min-w-[10rem] h-auto min-h-12 whitespace-normal text-base" onClick={() => go(true)} disabled={runner.busy || !codeOk || addOn.length !== 5}>
          Look up with add-on
        </Button>
        <Button type="button" variant="outline" size="lg" className="flex-1 min-w-[8rem] h-auto min-h-12 whitespace-normal text-base" onClick={() => go(false)} disabled={runner.busy || !codeOk}>
          No add-on
        </Button>
      </div>
      <RunLog runner={runner} />

      {look.error && <p className="text-sm text-destructive break-words">{look.error}</p>}
      {look.note && <p className="text-sm text-muted-foreground">{look.note}</p>}
      {look.searched && look.rows.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {look.matchType === 'exact' ? `${look.total} exact match${look.total === 1 ? '' : 'es'}` : `${look.total} possible match${look.total === 1 ? '' : 'es'}`} (base issue first, then variants).
        </p>
      )}
      <Results gcd={gcd} base={{ barcode: code, addOn }} onResult={onResult} />
    </div>
  );
}

function ManualTab({ onResult, formOpen, onClose }) {
  const gcd = useGcdSearch();
  const [query, setQuery] = useState({ title: '', issue: '', year: '' });
  const search = () => {
    startTrace(NEW_TRACE);
    tlReset('manual search');
    gcd.search(query, 1);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Type what you know and search GCD, or skip it and enter everything by hand.</p>
      <SearchForm query={query} setQuery={setQuery} onSearch={search} busy={gcd.busy} />
      <Results gcd={gcd} base={{}} onResult={onResult} />
      <Button
        variant={formOpen ? 'outline' : 'secondary'}
        size="lg"
        className="w-full h-14 text-base"
        aria-expanded={formOpen}
        onClick={() => (formOpen ? onClose() : onResult({ ...EMPTY }))}
      >
        {formOpen ? 'Close form' : 'Enter by hand'}
      </Button>
    </div>
  );
}

const DRAFT = 'comics-scan-draft';
const loadDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch { return null; } };

function AddedBanner({ added, onClose }) {
  return (
    <div role="status" className="mb-6 border-2 border-green-600 p-4 flex gap-4 items-start">
      <svg viewBox="0 0 24 24" className="size-12 shrink-0 text-green-500" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M7 12.5l3.2 3.2L17 9" />
      </svg>
      <div className="min-w-0 flex-1">
        <div className="text-xl font-semibold text-green-500">Added!</div>
        <div className="text-sm break-words">{added.title}</div>
        <div className="text-base mt-1">Safe to scan the next item.</div>
        {!added.backup?.ok && <div className="text-sm text-amber-500 mt-1 break-words">Saved, but the backup copy failed: {added.backup?.error ?? 'unknown error'}</div>}
      </div>
      <button type="button" aria-label="Dismiss" onClick={onClose} className="text-muted-foreground text-xl leading-none px-1">×</button>
    </div>
  );
}

export default function ScanPage() {
  const [kind, setKind] = useState('comic'); // what is being scanned: 'comic' or 'funko'
  const [funko, setFunko] = useState(null); // the open Funko review: { fields, method, photo, note }
  const [method, setMethod] = useState('barcode');
  // A half-filled form survives switching tabs or reloading the page; it is cleared on a successful save.
  const [draft] = useState(loadDraft);
  const [fields, setFields] = useState(draft?.fields ? { ...EMPTY, ...draft.fields } : null);
  const [reviewMethod, setReviewMethod] = useState(draft?.method || 'manual');
  const [photo, setPhoto] = useState(draft?.photo || '');
  const [coverPhoto, setCoverPhoto] = useState(draft?.coverPhoto || '');
  const [added, setAdded] = useState(null);

  // Leaving the Scan page drops an unsaved review.
  useEffect(() => () => { try { localStorage.removeItem(DRAFT); } catch { /* optional */ } }, []);

  useEffect(() => {
    try {
      if (fields) localStorage.setItem(DRAFT, JSON.stringify({ fields, method: reviewMethod, photo, coverPhoto }));
      else localStorage.removeItem(DRAFT);
    } catch { /* storage full or unavailable: the draft is only a convenience */ }
  }, [fields, reviewMethod, photo, coverPhoto]);

  const show = (defaultMethod) => (f, m, p) => {
    setAdded(null);
    setReviewMethod(m || defaultMethod);
    setPhoto(p || '');
    setCoverPhoto('');
    setFields(withSplitBarcode({ ...EMPTY, ...f }));
  };

  // Pressing "Enter by hand" again closes the form. Ask first if something was already typed or photographed.
  const closeForm = () => {
    const typed = fields && ['series', 'issue', 'coverDate', 'publisher', 'creators', 'coverPrice', 'variant', 'barcode', 'addOn', 'price', 'paidFor', 'notes', 'signedBy', 'gradedBy', 'grade']
      .some((k) => String(fields[k] ?? '').trim()) ;
    if ((typed || photo || coverPhoto) && !window.confirm('Close the form and discard what you entered?')) return;
    setFields(null); setPhoto(''); setCoverPhoto('');
  };

  const switchKind = (k) => {
    if (k === kind) return;
    setKind(k); setFields(null); setPhoto(''); setCoverPhoto(''); setFunko(null);
  };
  const showFunko = (f) => { setAdded(null); setFunko(f); };
  // Pressing "Enter by hand" again closes the Funko form. Ask first if something was typed.
  const closeFunko = () => {
    const f = funko?.fields;
    const typed = f && ['name', 'genre', 'barcode', 'paidFor', 'price', 'notes'].some((k) => String(f[k] ?? '').trim());
    if ((typed || funko?.photo || funko?.popPhoto) && !window.confirm('Close the form and discard what you entered?')) return;
    setFunko(null);
  };
  const funkoSaved = (r, title) => { setFunko(null); setAdded({ title, backup: r.backup }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <>
      {added && <AddedBanner added={added} onClose={() => setAdded(null)} />}
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-3">
            <span role="group" aria-label="What are you scanning" className="inline-flex border">
              {[['comic', 'Comic'], ['funko', 'Funko']].map(([k, label], i) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => switchKind(k)}
                  className={`px-4 py-1 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring ${i ? 'border-l' : ''} ${kind === k ? 'bg-foreground text-background' : 'text-muted-foreground'}`}
                >
                  {label}
                </button>
              ))}
            </span>
          </CardTitle>
          <CardDescription>{kind === 'comic' ? 'Barcode first, manual as the fallback.' : 'Scan the barcode on the box, or enter it by hand.'}</CardDescription>
        </CardHeader>
        <CardContent>
          {kind === 'funko' && <FunkoScanner onResult={showFunko} formOpen={Boolean(funko) && funko.method === 'manual'} onClose={closeFunko} />}
          {kind === 'comic' && (
          <Tabs value={method} onValueChange={(m) => { setMethod(m); setFields(null); setPhoto(''); setCoverPhoto(''); }}>
            <TabsList variant="line">
              <TabsTrigger value="barcode">Barcode</TabsTrigger>
              <TabsTrigger value="manual">Manual</TabsTrigger>
            </TabsList>
            <TabsContent value="barcode" className="pt-4"><BarcodeTab onResult={show('barcode-typed')} /></TabsContent>
            <TabsContent value="manual" className="pt-4">
              <ManualTab onResult={show('manual')} formOpen={Boolean(fields) && reviewMethod === 'manual'} onClose={closeForm} />
            </TabsContent>
          </Tabs>
          )}
        </CardContent>
      </Card>
      {kind === 'funko' && funko && <FunkoReview state={funko} setState={setFunko} onSaved={funkoSaved} />}
      {kind === 'comic' && fields && (
        <Review method={reviewMethod} fields={fields} setFields={setFields} photo={photo} setPhoto={setPhoto} coverPhoto={coverPhoto} setCoverPhoto={setCoverPhoto} onSaved={(r, title) => { setFields(null); setPhoto(''); setCoverPhoto(''); setAdded({ title, backup: r.backup }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
      )}
    </>
  );
}
