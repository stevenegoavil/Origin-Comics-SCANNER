import { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getTrace } from '@/lib/trace';
import { devLookups } from '@/lib/api';

// Where each Review field is read from in a raw GCD record (mirrors normalize() in backend/src/gcd.js).
const FIELDS = [
  ['series', ['series_name', 'name']],
  ['issue', ['number', 'descriptor']],
  ['coverDate', ['publication_date', 'key_date']],
  ['publisher', ['publisher', 'indicia_publisher']],
  ['barcode', ['barcode']],
  ['creators', ['story_set']],
  ['coverPrice', ['price']],
  ['variant', ['variant_name']],
  ['coverUrl', ['cover']],
  ['gcdId', ['api_url']],
];

const pretty = (v) => JSON.stringify(v, null, 2);
const short = (v, n = 90) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s && s.length > n ? `${s.slice(0, n)}…` : s;
};

function Pre({ children }) {
  return <pre className="text-xs font-mono whitespace-pre-wrap break-all bg-muted/40 border p-3 max-h-80 overflow-auto">{children}</pre>;
}

function Section({ title, children }) {
  return (
    <div className="mt-6 first:mt-0">
      <div className="text-sm font-semibold mb-2">{title}</div>
      {children}
    </div>
  );
}

function FieldTable({ raw, normalized, form }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs font-mono border-collapse">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="border p-2">Review field</th>
            <th className="border p-2">In the form</th>
            <th className="border p-2">Normalized from GCD</th>
            <th className="border p-2">Raw GCD value (key)</th>
            <th className="border p-2">Check</th>
          </tr>
        </thead>
        <tbody>
          {FIELDS.map(([field, keys]) => {
            const present = keys.filter((k) => raw && raw[k] != null);
            const inForm = form?.[field] ?? '';
            const norm = normalized?.[field] ?? '';
            const flags = [];
            if (!present.length) flags.push('no source key in raw record');
            if (present.length && !norm && field !== 'creators') flags.push('raw has data but normalized is empty');
            if (typeof norm === 'string' && /^https?:\/\//.test(norm) && field !== 'coverUrl') flags.push('value is a URL, not a name');
            if (!inForm && field !== 'variant') flags.push('form field empty');
            return (
              <tr key={field} className="align-top">
                <td className="border p-2">{field}</td>
                <td className="border p-2 break-all">{inForm || <span className="text-muted-foreground">(empty)</span>}</td>
                <td className="border p-2 break-all">{norm || <span className="text-muted-foreground">(empty)</span>}</td>
                <td className="border p-2 break-all">
                  {present.length
                    ? present.map((k) => <div key={k}>{k}: {short(raw[k])}</div>)
                    : <span className="text-muted-foreground">looked for: {keys.join(', ')}</span>}
                </td>
                <td className={`border p-2 ${flags.length ? 'text-destructive' : ''}`}>{flags.length ? flags.join('; ') : 'ok'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function DevPage() {
  const [trace, setTraceState] = useState(getTrace);
  const [lookups, setLookups] = useState(null);
  const [lookupError, setLookupError] = useState(null);

  const loadLookups = useCallback(() => {
    devLookups().then((l) => { setLookups(l); setLookupError(null); }).catch((e) => setLookupError(e.message));
  }, []);
  const refresh = () => { setTraceState(getTrace()); loadLookups(); };
  useEffect(loadLookups, [loadLookups]);

  const matches = trace?.matches ?? [];
  const raws = trace?.raws ?? trace?.response?.raw ?? [];
  const detail = trace?.detail;
  const pickedIdx = trace?.picked ? matches.findIndex((m) => m.gcdId === trace.picked.gcdId) : -1;
  const idx = pickedIdx >= 0 ? pickedIdx : 0;
  const gcd = trace?.response?.gcd ?? trace?.response;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dev: how the last scan was found</CardTitle>
        <CardDescription>
          The trail for the most recent scan on this device: what was read, what was asked of GCD, what came back, and how it landed in the Review form.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button type="button" variant="secondary" size="sm" onClick={refresh}>Refresh</Button>

        {!trace ? (
          <p className="mt-4 text-sm text-muted-foreground">No scan yet. Scan or search on the Scan tab, then come back here.</p>
        ) : (
          <div className="mt-4">
            <Section title="1. Text read from the cover (Tesseract)">
              {trace.ocrText != null ? <Pre>{trace.ocrText || '(nothing read)'}</Pre> : <p className="text-sm text-muted-foreground">Not an OCR scan.</p>}
            </Section>

            <Section title="2. What the app guessed from that text">
              {trace.guess ? <Pre>{pretty(trace.guess)}</Pre> : <p className="text-sm text-muted-foreground">No guess recorded.</p>}
            </Section>

            <Section title="3. Search sent to GCD (latest page)">
              {trace.request ? <Pre>{pretty(trace.request)}</Pre> : <p className="text-sm text-muted-foreground">No lookup was made.</p>}
              {gcd?.url && (
                <Pre>{`${gcd.method} ${gcd.url}\nstatus: ${gcd.status}   time: ${gcd.ms} ms   logged in: ${gcd.authenticated ? 'yes' : 'no (anonymous)'}${trace.response?.count != null ? `\ntotal matches in GCD: ${trace.response.count}   more pages: ${trace.response.hasMore ? 'yes' : 'no'}` : ''}\nrecords kept so far: ${matches.length}`}</Pre>
              )}
              {trace.error && <p className="mt-2 text-sm text-destructive break-words">Error: {trace.error}</p>}
            </Section>

            {trace.response?.debug?.local && (
              <Section title="3b. Local barcode lookup (GCD database file on this computer, no web request)">
                <Pre>{pretty(trace.response.debug.local)}</Pre>
              </Section>
            )}

            <Section title={`4. Raw GCD record vs Review fields (${detail ? 'full issue record fetched when you picked' : trace.picked ? 'picked match' : 'match #1 from the list, nothing picked yet'})`}>
              {matches.length ? (
                <>
                  <p className="text-xs text-muted-foreground mb-2">
                    Record type: <b>{(detail?.issue ?? matches[idx])?.kind}</b>. Raw keys: {(detail?.debug?.raw ?? raws[idx]) ? Object.keys(detail?.debug?.raw ?? raws[idx]).join(', ') : '(none)'}
                  </p>
                  <FieldTable raw={detail?.debug?.raw ?? raws[idx]} normalized={detail?.issue ?? matches[idx]} form={trace.form ?? trace.guess} />
                  <p className="text-xs text-muted-foreground mt-2">The search list leaves out cover, barcode and key date, so a list record shows those as missing. They appear once an issue is fetched.</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No matches to compare.</p>
              )}
            </Section>

            {detail && (
              <Section title="5. Requests made when you picked (issue, then series and publisher for the publisher name)">
                <Pre>{pretty(detail.debug?.chain)}</Pre>
                {detail.debug?.warnings?.length > 0 && <p className="mt-2 text-sm text-destructive break-words">{detail.debug.warnings.join(' ')}</p>}
              </Section>
            )}

            <Section title="6. All raw matches from GCD (every page loaded)">
              {raws.length ? raws.map((r, i) => (
                <details key={i} className="mb-2">
                  <summary className="text-xs font-mono cursor-pointer">
                    #{i + 1} {matches[i]?.series || '(no series name)'} {matches[i]?.issue ? `#${matches[i].issue}` : ''} · {matches[i]?.kind}{matches[i]?.variantOf ? ' · variant' : ''}
                  </summary>
                  <Pre>{pretty(r)}</Pre>
                </details>
              )) : <p className="text-sm text-muted-foreground">Nothing came back.</p>}
            </Section>
          </div>
        )}

        <Section title="Backend log: recent GCD requests (all devices, newest first)">
          {lookupError && <p className="text-sm text-destructive break-words">Could not load: {lookupError}</p>}
          {lookups && !lookups.length && <p className="text-sm text-muted-foreground">No GCD requests since the backend started.</p>}
          {lookups?.map((l, i) => (
            <details key={i} className="mb-2">
              <summary className="text-xs font-mono cursor-pointer break-all">
                {l.at.slice(11, 19)} · {l.status ?? 'no response'} · {l.ms} ms · {l.url}{l.error ? ` · ${l.error}` : ''}
              </summary>
              <Pre>{pretty(l.raw)}</Pre>
            </details>
          ))}
        </Section>
      </CardContent>
    </Card>
  );
}
