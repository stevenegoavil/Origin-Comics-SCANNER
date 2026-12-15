import { useState, useRef, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { RunLog, MethodBadge, PhotoButton } from '@/components/bits';
import { lookupBarcode, lookupText, lookupIssue, lookupIssueFull, saveComic, gcdUrl } from '@/lib/api';
import { readCover, guessFields } from '@/lib/ocr';
import { decodePhoto, readCode } from '@/lib/barcode';
import { useRunner } from '@/lib/use-runner';
import { startTrace, setTrace, getTrace } from '@/lib/trace';

const input = 'w-full text-base px-3 py-3 mt-1 border font-mono bg-background';
const EMPTY = { series: '', issue: '', coverDate: '', publisher: '', creators: '', coverPrice: '', variant: '', barcode: '', gcdId: '', coverUrl: '' };
const NEW_TRACE = { ocrText: null, guess: null, request: null, response: null, matches: [], raws: [], picked: null, detail: null, form: null, error: null };

// A GCD record only overwrites a form field when it actually has a value, so a gap in the GCD
// record can never wipe out what was read from the cover.
const filled = (m) => Object.fromEntries(
  Object.entries(m).filter(([k, v]) => k in EMPTY && v !== '' && v != null),
);
const yearOf = (s) => s?.match(/\b(?:19|20)\d{2}\b/)?.[0] ?? '';

function Review({ method, fields, setFields, onSaved }) {
  const runner = useRunner(onSaved);
  const set = (k) => (e) => setFields({ ...fields, [k]: e.target.value });

  const save = (e) => {
    e.preventDefault();
    runner.run(async (log) => {
      const r = await saveComic({ ...fields, scanMethod: method });
      log(r.message);
    });
  };

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>Review <MethodBadge method={method} /></CardTitle>
        <CardDescription>
          Check the details, fix anything wrong, then save.{' '}
          {fields.gcdId
            ? <a className="underline underline-offset-2" href={gcdUrl(fields.gcdId)} target="_blank" rel="noreferrer">Matched on GCD ↗ check it</a>
            : 'No GCD match, details are as read or typed.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {fields.coverUrl && (
          <img src={fields.coverUrl} alt="Cover from GCD" loading="lazy" referrerPolicy="no-referrer" className="w-28 border mb-4" />
        )}
        <form onSubmit={save} className="space-y-3">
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
            <label className="block text-sm text-muted-foreground">Barcode
              <input className={input} value={fields.barcode} onChange={set('barcode')} />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-sm text-muted-foreground">Creators
              <input className={input} value={fields.creators} onChange={set('creators')} />
            </label>
            <label className="block text-sm text-muted-foreground">Cover price
              <input className={input} value={fields.coverPrice} onChange={set('coverPrice')} />
            </label>
            <label className="block text-sm text-muted-foreground">Variant
              <input className={input} value={fields.variant} onChange={set('variant')} />
            </label>
          </div>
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

function BarcodeTab({ onResult }) {
  const video = useRef(null);
  const canvas = useRef(null);
  const stream = useRef(null);
  const [active, setActive] = useState(false);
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
    let r;
    try {
      r = await lookupBarcode(digits);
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
      const form = { ...EMPTY, ...base, ...filled(full2.issue) };
      setTrace({ picked: r.matches[0], detail: full2, form });
      onResult(form);
      log?.('Review form filled in below.');
    } else if (r.matchType === 'none') {
      onResult(base);
    }
  };

  // A scan gives a main code and maybe an add-on. Only a full code (or the person's choice) goes on to the lookup.
  const accept = (p, log) => {
    setCode(p.main);
    setAddOn(p.addOn);
    if (p.addOn) return lookup(p.full, log);
    log?.(`Read ${p.main} but no add-on. Type the 5 digits printed beside the barcode, or tap "No add-on".`);
    setLook({ rows: [], total: 0, matchType: null, searched: false, busy: false, error: null, note: '' });
  };

  const pickPhoto = (file) => runner.run(async (log) => {
    log(`Photo received (${Math.round(file.size / 1024)} KB), reading barcode…`);
    await accept(await decodePhoto(file, log), log);
  });

  // Focus. Many phones only expose manual focus to web pages, so "refocus" steps through a few
  // focus distances while the scan loop keeps trying each frame. Tapping the camera does a step.
  const focus = useRef({ track: null, caps: null, dists: [], i: -1, log: null });

  const refocus = async () => {
    const { track, caps, dists, log } = focus.current;
    if (!track || !caps) return;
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
    stream.current = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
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
    focus.current = { track, caps, dists, i: -1, log };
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
        const p = await readCode(ctx.getImageData(0, 0, c.width, c.height)).catch(() => null);
        if (p?.addOn) { stop(); await accept(p, log); return; }
        if (p && !mainOnly) { mainOnly = p; log(`Read ${p.main}. Keep going until the add-on is read, or stop and type it.`); setCode(p.main); }
        // Nothing read for a few seconds on a manual-focus camera: try the next focus distance.
        if (!p && !modes.includes('continuous') && Date.now() - lastFocusStep > 2500) { lastFocusStep = Date.now(); await refocus(); }
      }
      if (mainOnly && Date.now() - startedAt > 15000) {
        stop();
        await accept(mainOnly, log);
        return;
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  });

  const typed = (setter, n) => (e) => setter(e.target.value.replace(/\D/g, '').slice(0, n));
  const go = (withAddOn) => runner.run((log) => lookup(withAddOn ? `${code}${addOn}` : code, log));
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
        : <Button variant="secondary" size="lg" className="w-full h-14 text-base" onClick={start} disabled={runner.busy}>Start live camera scan</Button>)}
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
      <div className="flex gap-2">
        <Button type="button" variant="secondary" size="lg" className="flex-1 h-12 text-base" onClick={() => go(true)} disabled={runner.busy || !codeOk || addOn.length !== 5}>
          Look up with add-on
        </Button>
        <Button type="button" variant="outline" size="lg" className="h-12 text-base" onClick={() => go(false)} disabled={runner.busy || !codeOk}>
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
      <Results gcd={gcd} base={{ barcode: `${code}${addOn}`.replace(/\D/g, '') }} onResult={onResult} />
    </div>
  );
}

function OcrTab({ onResult }) {
  const runner = useRunner();
  const gcd = useGcdSearch();
  const [scanned, setScanned] = useState(false);
  const [query, setQuery] = useState({ title: '', issue: '', year: '' });
  const [base, setBase] = useState({});

  const pick = (file) => {
    runner.run(async (log) => {
      log('Reading cover text…');
      const text = await readCover(file);
      const g = guessFields(text);
      startTrace({ ...NEW_TRACE, ocrText: text, guess: g });
      setBase(g);
      setQuery({ title: g.series, issue: g.issue, year: yearOf(g.coverDate) });
      setScanned(true);
      onResult({ ...EMPTY, ...g }); // what OCR read, shown right away; nothing from GCD is applied until you pick
      log(g.series
        ? `Read "${g.series}"${g.issue ? ` #${g.issue}` : ''}. Fix it below if it is wrong, then search.`
        : 'No title could be read. Type it below, then search.');
    });
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">For vintage comics without a barcode. Take a photo of the cover; title, issue and date are read with Tesseract, then you check them and search GCD.</p>
      <PhotoButton onFile={pick} disabled={runner.busy}>Scan cover (take photo)</PhotoButton>
      <RunLog runner={runner} />
      {scanned && (
        <>
          <SearchForm query={query} setQuery={setQuery} onSearch={() => gcd.search(query, 1)} busy={gcd.busy} />
          <Results gcd={gcd} base={base} onResult={onResult} />
        </>
      )}
    </div>
  );
}

function ManualTab({ onResult }) {
  const gcd = useGcdSearch();
  const [query, setQuery] = useState({ title: '', issue: '', year: '' });
  const search = () => {
    startTrace(NEW_TRACE);
    gcd.search(query, 1);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Type what you know and search GCD, or skip it and enter everything by hand.</p>
      <SearchForm query={query} setQuery={setQuery} onSearch={search} busy={gcd.busy} />
      <Results gcd={gcd} base={{}} onResult={onResult} />
      <Button variant="secondary" size="lg" className="w-full h-14 text-base" onClick={() => onResult({ ...EMPTY })}>Enter by hand</Button>
    </div>
  );
}

export default function ScanPage() {
  const [method, setMethod] = useState('barcode');
  const [fields, setFields] = useState(null);
  const [reviewMethod, setReviewMethod] = useState('barcode');

  const show = (m) => (f) => { setReviewMethod(m); setFields(f); };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Scan a comic</CardTitle>
          <CardDescription>Barcode first, cover text for older books, manual as the fallback.</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={method} onValueChange={setMethod}>
            <TabsList variant="line">
              <TabsTrigger value="barcode">Barcode</TabsTrigger>
              <TabsTrigger value="ocr">Cover text</TabsTrigger>
              <TabsTrigger value="manual">Manual</TabsTrigger>
            </TabsList>
            <TabsContent value="barcode" className="pt-4"><BarcodeTab onResult={show('barcode')} /></TabsContent>
            <TabsContent value="ocr" className="pt-4"><OcrTab onResult={show('ocr')} /></TabsContent>
            <TabsContent value="manual" className="pt-4"><ManualTab onResult={show('manual')} /></TabsContent>
          </Tabs>
        </CardContent>
      </Card>
      {fields && (
        <Review method={reviewMethod} fields={fields} setFields={setFields} onSaved={() => setFields(null)} />
      )}
    </>
  );
}
