import { useState, useRef, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RunLog, MethodBadge, PhotoButton } from '@/components/bits';
import { lookupFunko, saveFunko } from '@/lib/api';
import { decodePhoto, readCode } from '@/lib/barcode';
import { useRunner } from '@/lib/use-runner';
import { FUNKO_EMPTY, FUNKO_TYPES } from '@/lib/fields';
import { canvasToJpeg, fileToJpeg } from '@/lib/photo';

const input = 'w-full text-base px-3 py-3 mt-1 border font-mono bg-background';

// Live camera for a Funko box. Same camera handling as the comic scanner on the Scan page (zoom,
// focus distance, camera picker, stepped refocus), but it reads the first barcode it sees, with no
// add-on to wait for, and hands the digits back exactly as read.
function LiveCamera({ onRead, disabled }) {
  const video = useRef(null);
  const canvas = useRef(null);
  const stream = useRef(null);
  const focus = useRef({ track: null, caps: null, dists: [], i: -1, manual: false });
  const [active, setActive] = useState(false);
  const [ranges, setRanges] = useState(null); // what this phone's camera lets the page change
  const [zoomV, setZoomV] = useState(1);
  const [focusV, setFocusV] = useState(null);
  const [cams, setCams] = useState([]);
  // same saved choice as the comic scanner, so the camera picked there is used here too
  const [camId, setCamId] = useState(() => { try { return localStorage.getItem('comics-scan-camera') || ''; } catch { return ''; } });
  const runner = useRunner();
  const canLive = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setActive(false);
  };
  useEffect(() => stop, []);

  // Many phones only expose manual focus to web pages, so "refocus" steps through a few focus
  // distances while the scan loop keeps trying each frame. Tapping the picture does one step.
  const refocus = async () => {
    const { track, caps, dists, manual } = focus.current;
    if (!track || !caps || manual) return; // once you move the Focus slider, the app stops changing focus by itself
    try {
      if (caps.focusMode?.includes('single-shot')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
      } else if (dists.length) {
        focus.current.i = (focus.current.i + 1) % dists.length;
        await track.applyConstraints({ advanced: [{ focusMode: 'manual', focusDistance: dists[focus.current.i] }] });
      }
    } catch { /* not every camera allows it */ }
  };

  const applyLive = (c) => focus.current.track?.applyConstraints({ advanced: [c] }).catch(() => {});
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
    if (active) { stop(); setTimeout(() => document.getElementById('start-live-funko')?.click(), 400); }
  };

  const start = () => runner.run(async (log) => {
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
      throw new Error(`Camera did not start (${e.name}: ${e.message}). Page is ${window.isSecureContext ? 'secure' : 'NOT secure (needs https)'}.`);
    }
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
    focus.current = { track, caps, dists, i: -1, manual: false };
    setRanges({ zoom: caps.zoom ?? null, focus: fd && Number.isFinite(fd.min) ? fd : null });
    setFocusV(track.getSettings?.().focusDistance ?? null);
    try { setCams((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')); } catch { /* list is optional */ }
    // A fixed-focus camera is sharp only at arm's length, where a barcode is small, so start zoomed in.
    if (caps.zoom && caps.zoom.max > 1) {
      const z = Math.min(caps.zoom.max, Math.max(caps.zoom.min ?? 1, 2));
      try { await track.applyConstraints({ advanced: [{ zoom: z }] }); setZoomV(z); } catch { /* keep the default zoom */ }
    } else {
      setZoomV(1);
    }
    try {
      if (modes.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
      else await refocus();
    } catch { /* optional */ }
    log('Hold the barcode about 15 cm away and keep it still. Tap the picture if it looks blurry.');
    let lastFocusStep = Date.now();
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
        if (p) {
          const photo = canvasToJpeg(c);
          stop();
          log(`Read ${p.full}.`);
          await onRead(p.full, 'barcode-live', photo);
          return;
        }
        // Nothing read for a few seconds on a manual-focus camera: try the next focus distance.
        if (!modes.includes('continuous') && Date.now() - lastFocusStep > 2500) { lastFocusStep = Date.now(); await refocus(); }
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  });

  return (
    <div className="space-y-3">
      <video ref={video} playsInline muted onClick={refocus} className={`w-full aspect-video object-cover bg-black border ${active ? '' : 'hidden'}`} />
      <canvas ref={canvas} className="hidden" />
      {canLive && (active
        ? <Button variant="secondary" size="lg" className="w-full h-14 text-base" onClick={stop}>Stop camera</Button>
        : <Button id="start-live-funko" variant="secondary" size="lg" className="w-full h-14 text-base" onClick={start} disabled={disabled || runner.busy}>Start live camera scan</Button>)}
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
      <RunLog runner={runner} />
    </div>
  );
}

// The scan controls inside the Scan card. When a barcode is read (or typed) it checks your own
// records for that barcode, then hands { fields, method, photo, note } up to open the review form.
export function FunkoScanner({ onResult, formOpen, onClose }) {
  const [typed, setTyped] = useState('');
  const runner = useRunner();

  const found = async (code, method, photo) => {
    let note = 'New barcode. Fill in the details.';
    let rec = null;
    try {
      const r = await lookupFunko(code);
      rec = r.record;
      if (rec) note = `Already in your records (${r.count} saved with this barcode). Name, genre, paid for and price are filled in from the last one. Check them, then save.`;
    } catch (e) {
      note = `Could not check your records (${e.message}). Fill it in by hand.`;
    }
    onResult({
      fields: { ...FUNKO_EMPTY, barcode: code, ...(rec ? { name: rec.name, genre: rec.genre, paidFor: rec.paidFor, price: rec.price, funkoType: rec.funkoType || FUNKO_TYPES[0] } : {}) },
      method,
      photo: photo || '',
      note,
    });
  };

  const pickPhoto = (file) => runner.run(async (log) => {
    log(`Photo received (${Math.round(file.size / 1024)} KB), reading barcode…`);
    const [p, photo] = await Promise.all([decodePhoto(file, log, { addOn: false }), fileToJpeg(file).catch(() => '')]);
    log(`Read ${p.full}.`);
    await found(p.full, 'barcode-photo', photo);
  });

  return (
    <div className="space-y-3">
      <LiveCamera onRead={found} disabled={runner.busy} />
      <PhotoButton onFile={pickPhoto} disabled={runner.busy}>Scan barcode (take photo)</PhotoButton>

      <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
        <label className="block text-sm text-muted-foreground">Barcode (the digits on the box)
          <input className={input} value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').slice(0, 14))} placeholder="889698475785" inputMode="numeric" />
        </label>
        <Button type="button" variant="secondary" size="lg" className="h-12 text-base" disabled={runner.busy || typed.length < 8} onClick={() => runner.run(() => found(typed, 'barcode-typed', ''))}>
          Use barcode
        </Button>
      </div>
      <RunLog runner={runner} />

      <Button
        variant={formOpen ? 'outline' : 'secondary'}
        size="lg"
        className="w-full h-14 text-base"
        aria-expanded={formOpen}
        onClick={() => (formOpen ? onClose() : onResult({ fields: { ...FUNKO_EMPTY }, method: 'manual', photo: '', note: 'Entered by hand. Add the barcode if the box has one.' }))}
      >
        {formOpen ? 'Close form' : 'Enter by hand'}
      </Button>
    </div>
  );
}

// The form under the card. state is { fields, method, photo, note }; Save writes one Funko row.
export function FunkoReview({ state, setState, onSaved }) {
  const runner = useRunner();
  const { fields, method, photo, popPhoto, note } = state;
  const setFields = (f) => setState({ ...state, fields: f });
  const set = (k) => (e) => setFields({ ...fields, [k]: e.target.value });
  const digits = (k, n) => (e) => setFields({ ...fields, [k]: e.target.value.replace(/\D/g, '').slice(0, n) });

  const save = (e) => {
    e.preventDefault();
    runner.run(async (log) => {
      const r = await saveFunko({ ...fields, scanMethod: method, photo: photo || undefined, coverPhoto: popPhoto || undefined });
      log(r.message);
      onSaved(r, fields.name);
    });
  };

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>Review <MethodBadge method={method} /></CardTitle>
        <CardDescription>{note || 'Check the details, then save.'}</CardDescription>
      </CardHeader>
      <CardContent>
        {(photo || popPhoto) && (
          <div className="flex gap-3 mb-4">
            {popPhoto && <img src={popPhoto} alt="Your photo of the Pop" className="h-28 border" />}
            {photo && <img src={photo} alt="Your barcode photo" className="h-28 border" />}
          </div>
        )}
        <form onSubmit={save} className="space-y-3 [&_label]:min-w-0">
          <PhotoButton onFile={async (f) => setState({ ...state, popPhoto: await fileToJpeg(f).catch(() => '') })}>
            {popPhoto ? 'Retake photo of the Pop' : 'Take photo of the Pop'}
          </PhotoButton>
          <label className="block text-sm text-muted-foreground">Barcode (exactly as on the box)
            <input className={input} value={fields.barcode} onChange={digits('barcode', 14)} inputMode="numeric" />
          </label>
          <label className="block text-sm text-muted-foreground">Funko name
            <input className={input} value={fields.name} onChange={set('name')} required placeholder="Mr. Meeseeks B&N excl." />
          </label>
          <label className="block text-sm text-muted-foreground">Type
            <select className={input} value={fields.funkoType || FUNKO_TYPES[0]} onChange={set('funkoType')}>
              {FUNKO_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="block text-sm text-muted-foreground">Genre
            <input className={input} value={fields.genre} onChange={set('genre')} placeholder="Marvel, TV, Anime…" />
          </label>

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
          <label className="block text-sm text-muted-foreground">Notes
            <input className={input} value={fields.notes} onChange={set('notes')} placeholder="Chase, LE 4000, no sticker…" />
          </label>
          <Button type="submit" variant="secondary" size="lg" className="w-full h-12 text-base" disabled={runner.busy}>Save</Button>
        </form>
        <RunLog runner={runner} />
      </CardContent>
    </Card>
  );
}
