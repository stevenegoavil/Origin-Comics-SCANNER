import { useState, useRef, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { RunLog, MethodBadge } from '@/components/bits';
import { lookupBarcode, lookupText, saveComic, gcdUrl } from '@/lib/api';
import { readCover, guessFields } from '@/lib/ocr';
import { decodePhoto } from '@/lib/barcode';
import { useRunner } from '@/lib/use-runner';

const input = 'w-full text-xs px-3 py-2 border font-mono bg-background';
const EMPTY = { series: '', issue: '', coverDate: '', publisher: '', creators: '', coverPrice: '', variant: '', barcode: '', gcdId: '' };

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
        <form onSubmit={save} className="space-y-3">
          <label className="block text-xs text-muted-foreground">Series
            <input className={input} value={fields.series} onChange={set('series')} required />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-muted-foreground">Issue
              <input className={input} value={fields.issue} onChange={set('issue')} required />
            </label>
            <label className="block text-xs text-muted-foreground">Cover date
              <input className={input} value={fields.coverDate} onChange={set('coverDate')} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-muted-foreground">Publisher
              <input className={input} value={fields.publisher} onChange={set('publisher')} />
            </label>
            <label className="block text-xs text-muted-foreground">Barcode
              <input className={input} value={fields.barcode} onChange={set('barcode')} />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-xs text-muted-foreground">Creators
              <input className={input} value={fields.creators} onChange={set('creators')} />
            </label>
            <label className="block text-xs text-muted-foreground">Cover price
              <input className={input} value={fields.coverPrice} onChange={set('coverPrice')} />
            </label>
            <label className="block text-xs text-muted-foreground">Variant
              <input className={input} value={fields.variant} onChange={set('variant')} />
            </label>
          </div>
          <Button type="submit" variant="outline" disabled={runner.busy}>Save</Button>
        </form>
        <RunLog runner={runner} />
      </CardContent>
    </Card>
  );
}

function BarcodeTab({ onResult }) {
  const video = useRef(null);
  const stream = useRef(null);
  const [active, setActive] = useState(false);
  const supported = typeof window !== 'undefined' && 'BarcodeDetector' in window;
  const runner = useRunner();

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setActive(false);
  };
  useEffect(() => stop, []);

  const found = async (code, log) => {
    log(`Read ${code}, looking up…`);
    const r = await lookupBarcode(code).catch(() => ({ matches: [] }));
    if (!r.supported) log('GCD has no barcode search: fill in the details by hand.');
    onResult({ ...EMPTY, ...(r.matches?.[0] ?? {}), barcode: code });
  };

  const pickPhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    runner.run(async (log) => {
      log('Reading barcode…');
      await found(await decodePhoto(file), log);
    });
  };

  const start = () => runner.run(async (log) => {
    const detector = new window.BarcodeDetector({ formats: ['ean_13', 'upc_a', 'upc_e', 'ean_8'] });
    stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    video.current.srcObject = stream.current;
    await video.current.play();
    setActive(true);
    log('Point the camera at the barcode');
    for (;;) {
      if (!stream.current) return;
      const [hit] = await detector.detect(video.current).catch(() => []);
      if (hit) {
        stop();
        await found(hit.rawValue, log);
        return;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  });

  return (
    <div className="space-y-3">
      {!supported && (
        <p className="text-xs text-muted-foreground">Live camera scanning needs a secure page (https) in this browser. Take a photo of the barcode instead.</p>
      )}
      <video ref={video} playsInline muted className={`w-full border ${active ? '' : 'hidden'}`} />
      {supported && (active
        ? <Button variant="outline" onClick={stop}>Stop camera</Button>
        : <Button variant="outline" onClick={start} disabled={runner.busy}>Start camera</Button>)}
      <div>
        <p className="text-xs text-muted-foreground mb-2">Or photograph the barcode:</p>
        <input type="file" accept="image/*" capture="environment" onChange={pickPhoto} disabled={runner.busy} className="text-xs" />
      </div>
      <RunLog runner={runner} />
    </div>
  );
}

function OcrTab({ onResult }) {
  const runner = useRunner();
  const pick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    runner.run(async (log) => {
      log('Reading cover text…');
      const text = await readCover(file);
      const guess = guessFields(text);
      log('Looking up…');
      const r = guess.series ? await lookupText({ title: guess.series, issue: guess.issue }).catch(() => null) : null;
      const matches = r?.matches ?? [];
      if (matches.length > 1) log(`${matches.length} matches in GCD, using the first. Check it.`);
      onResult({ ...EMPTY, ...guess, ...(matches[0] ?? {}) });
    });
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">For vintage comics without a barcode. Take a photo of the cover; title, issue and date are read with Tesseract.</p>
      <input type="file" accept="image/*" capture="environment" onChange={pick} disabled={runner.busy} className="text-xs" />
      <RunLog runner={runner} />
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
            <TabsContent value="manual" className="pt-4">
              <Button variant="outline" onClick={() => show('manual')({ ...EMPTY })}>Enter by hand</Button>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
      {fields && (
        <Review method={reviewMethod} fields={fields} setFields={setFields} onSaved={() => setFields(null)} />
      )}
    </>
  );
}
