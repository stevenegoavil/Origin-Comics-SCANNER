import { useState, useEffect, useCallback } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorCard, MethodBadge } from '@/components/bits';
import { listScans, gcdUrl, photoUrl, deleteScan, clearHistory } from '@/lib/api';

const Thumb = ({ src, alt, referrer }) => (
  <img src={src} alt={alt} loading="lazy" referrerPolicy={referrer ? 'no-referrer' : undefined} className="h-16 w-11 object-cover border bg-muted shrink-0" />
);

// A saved comic that has not been downloaded from the Export tab yet is not in anyone's file.
const notExported = (r) => r.saved && !r.exportedAt;

// What to ask before deleting. Rows not exported yet get two confirmations; exported ones get one.
function Confirm({ steps, onYes, onNo, busy }) {
  const [i, setI] = useState(0);
  const s = steps[i];
  return (
    <div className="mt-2 border border-destructive/60 p-2 text-sm space-y-2">
      <p className="break-words">{s}</p>
      <div className="flex gap-2">
        <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => (i + 1 < steps.length ? setI(i + 1) : onYes())}>
          {i + 1 < steps.length ? 'Yes, continue' : 'Yes, delete'}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onNo}>Cancel</Button>
      </div>
    </div>
  );
}

export default function HistoryPage() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [asking, setAsking] = useState(null); // row id, or 'all'
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);

  const load = useCallback(() => { listScans().then(setRows).catch((e) => setError(e.message)); }, []);
  useEffect(load, [load]);

  const act = async (fn, msg) => {
    setBusy(true); setError(null); setNote(null);
    try { await fn(); setNote(msg); setAsking(null); load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  if (error && !rows) return <ErrorCard>{error}</ErrorCard>;
  if (!rows) return <p className="text-xs text-muted-foreground">loading…</p>;
  if (!rows.length) return <p className="text-xs text-muted-foreground">{note || 'Nothing scanned yet.'}</p>;

  const pending = rows.filter(notExported).length;
  const delAllSteps = [
    pending
      ? `${pending} of these ${rows.length} comics have not been exported yet, so they are not in any file. Delete the whole history anyway?`
      : `Delete all ${rows.length} comics from History? They have all been exported.`,
    ...(pending ? [`Last check: ${pending} comics will leave the app without ever being exported. A copy is kept in the backup folder, but not in a file you can import. Delete everything?`] : []),
  ];

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="text-sm text-muted-foreground">{rows.length} scanned, newest first{pending ? ` · ${pending} not exported yet` : ''}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setAsking(asking === 'all' ? null : 'all')} disabled={busy}>Delete history</Button>
      </div>
      {asking === 'all' && (
        <Confirm
          steps={delAllSteps}
          busy={busy}
          onNo={() => setAsking(null)}
          onYes={() => act(clearHistory, 'History deleted. A copy was saved to the backup folder first.')}
        />
      )}
      {note && <p className="text-sm text-muted-foreground my-2">{note}</p>}
      {error && <p className="text-sm text-destructive break-words my-2">{error}</p>}
      <ul className="divide-y border mt-2">
        {rows.map((r, i) => {
          const title = `${r.series} #${r.issue}${r.variant ? ` ${r.variant}` : ''}`;
          const code = [r.barcode, r.addOn].filter(Boolean).join(' + ');
          const flags = [r.signed && `signed${r.signedBy ? `: ${r.signedBy}` : ''}`, r.graded && `graded${r.gradedBy ? ` ${r.gradedBy}` : ''}${r.grade ? ` ${r.grade}` : ''}`, r.wallBook && 'wall book'].filter(Boolean);
          const open = asking === r.id;
          const steps = notExported(r)
            ? [`"${title}" has not been exported yet, so it is not in any file. Delete it?`, `Last check: delete "${title}" without exporting it? A copy stays in the backup folder.`]
            : [`Delete "${title}" from History?`];
          return (
            <li key={r.id ?? i} className="p-2">
              <div className="flex items-center gap-3">
                <div className="flex gap-1 shrink-0">
                  {r.photo && <Thumb src={photoUrl(r.photo)} alt="your photo" />}
                  {r.coverUrl && <Thumb src={r.coverUrl} alt="GCD cover" referrer />}
                  {!r.photo && !r.coverUrl && <div className="h-16 w-11 border bg-muted" />}
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="truncate text-base">
                    {r.gcdId
                      ? <a className="underline underline-offset-2 text-blue-500 hover:text-blue-400" href={gcdUrl(r.gcdId)} target="_blank" rel="noreferrer">{title}</a>
                      : title}
                  </div>
                  <div className="text-muted-foreground truncate">{[r.publisher, r.coverDate, code].filter(Boolean).join(' · ')}</div>
                  <div className="text-muted-foreground truncate">
                    {[r.price && `$${r.price}`, r.stock && `stock ${r.stock}`, ...flags, new Date(r.scannedAt).toLocaleString()].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <div className="flex flex-col gap-1 items-end shrink-0">
                  <MethodBadge method={r.scanMethod} />
                  {!r.saved && <Badge variant="destructive">not saved</Badge>}
                  {notExported(r) && <Badge variant="outline">not exported</Badge>}
                  {r.id && <button type="button" className="text-xs text-muted-foreground underline underline-offset-2 hover:text-destructive" onClick={() => setAsking(open ? null : r.id)} disabled={busy}>Delete</button>}
                </div>
              </div>
              {open && <Confirm key={r.id} steps={steps} busy={busy} onNo={() => setAsking(null)} onYes={() => act(() => deleteScan(r.id), `Deleted "${title}". A copy was kept in the backup folder.`)} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
