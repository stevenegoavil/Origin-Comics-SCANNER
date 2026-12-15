import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ErrorCard } from '@/components/bits';
import { listScans, gcdUrl, photoUrl, deleteScan, clearHistory } from '@/lib/api';
import { METHOD_LABEL } from '@/lib/fields';

const PAGE = 50;

const Thumb = ({ src, alt, referrer }) => (
  <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy={referrer ? 'no-referrer' : undefined} className="h-12 w-8 object-cover border bg-muted shrink-0" />
);

// A saved comic that has not been downloaded from the Export tab yet is not in anyone's file.
const notExported = (r) => r.saved && !r.exportedAt;
const isFunko = (r) => r.type === 'funko';

// What to ask before deleting. Rows not exported yet get two confirmations; exported ones get one.
function Confirm({ steps, onYes, onNo, busy }) {
  const [i, setI] = useState(0);
  return (
    <div className="mt-2 border border-destructive/60 p-2 text-sm space-y-2">
      <p className="break-words">{steps[i]}</p>
      <div className="flex gap-2">
        <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => (i + 1 < steps.length ? setI(i + 1) : onYes())}>
          {i + 1 < steps.length ? 'Yes, continue' : 'Yes, delete'}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onNo}>Cancel</Button>
      </div>
    </div>
  );
}

function Row({ r, asking, setAsking, busy, onDelete }) {
  const funko = isFunko(r);
  const title = funko ? r.name : `${r.series} #${r.issue}${r.variant ? ` ${r.variant}` : ''}`;
  const code = funko ? r.barcode : [r.barcode, r.addOn].filter(Boolean).join(' + ');
  const flags = funko ? [] : [r.signed && 'signed', r.graded && `graded${r.grade ? ` ${r.grade}` : ''}`, r.wallBook && 'wall'].filter(Boolean);
  const open = asking === r.id;
  const steps = notExported(r)
    ? [`"${title}" has not been exported yet, so it is not in any file. Delete it?`, `Last check: delete "${title}" without exporting it? A copy stays in the backup folder.`]
    : [`Delete "${title}" from History?`];
  return (
    <li className="px-2 py-1.5">
      <div className="flex items-center gap-2">
        <div className="flex gap-0.5 shrink-0">
          {r.coverPhoto && <Thumb src={photoUrl(r.coverPhoto)} alt="your cover photo" />}
          {r.photo && <Thumb src={photoUrl(r.photo)} alt="your barcode photo" />}
          {r.coverUrl && <Thumb src={r.coverUrl} alt="GCD cover" referrer />}
          {!r.photo && !r.coverPhoto && !r.coverUrl && <div className="h-12 w-8 border bg-muted" />}
        </div>
        <div className="min-w-0 flex-1 text-xs leading-tight space-y-0.5">
          <div className="truncate text-sm">
            {r.gcdId
              ? <a className="underline underline-offset-2 text-blue-500 hover:text-blue-400" href={gcdUrl(r.gcdId)} target="_blank" rel="noreferrer">{title}</a>
              : title}
          </div>
          <div className="text-muted-foreground truncate">{(funko ? [r.genre, r.funkoType && r.funkoType !== 'Regular' ? r.funkoType : '', code] : [r.publisher, r.coverDate, code]).filter(Boolean).join(' · ')}</div>
          <div className="text-muted-foreground truncate">
            {[METHOD_LABEL[r.scanMethod] ?? r.scanMethod, r.price && `$${r.price}`, r.stock && `x${r.stock}`, ...flags].filter(Boolean).join(' · ')}
            {!r.saved && <span className="text-destructive"> · not saved</span>}
            {notExported(r) && <span className="text-amber-500"> · not exported</span>}
          </div>
        </div>
        {r.id && (
          <button type="button" className="text-xs text-muted-foreground underline underline-offset-2 hover:text-destructive shrink-0 px-1 py-2" onClick={() => setAsking(open ? null : r.id)} disabled={busy}>
            Delete
          </button>
        )}
      </div>
      {open && <Confirm key={r.id} steps={steps} busy={busy} onNo={() => setAsking(null)} onYes={() => onDelete(r, title)} />}
    </li>
  );
}

function List({ rows, asking, setAsking, busy, onDelete }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <>
      <ul className="divide-y border">
        {rows.slice(0, shown).map((r, i) => <Row key={r.id ?? i} r={r} asking={asking} setAsking={setAsking} busy={busy} onDelete={onDelete} />)}
      </ul>
      {rows.length > shown && (
        <Button type="button" variant="outline" size="sm" className="w-full mt-2" onClick={() => setShown((n) => n + PAGE)}>
          Show more ({rows.length - shown} left)
        </Button>
      )}
    </>
  );
}

export default function HistoryPage() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [asking, setAsking] = useState(null); // row id, or 'all'
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [tab, setTab] = useState('all');

  const load = useCallback(() => { listScans().then(setRows).catch((e) => setError(e.message)); }, []);
  useEffect(load, [load]);

  const act = async (fn, msg) => {
    setBusy(true); setError(null); setNote(null);
    try { await fn(); setNote(msg); setAsking(null); load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  if (error && !rows) return <ErrorCard>{error}</ErrorCard>;
  if (!rows) return <p className="text-xs text-muted-foreground">loading…</p>;
  if (!rows.length) return <p className="text-xs text-muted-foreground">{note || 'Nothing scanned yet.'}</p>;

  const comics = rows.filter((r) => !isFunko(r));
  const funkos = rows.filter(isFunko);
  const pending = rows.filter(notExported).length;
  const delAllSteps = [
    pending
      ? `${pending} of these ${rows.length} items have not been exported yet, so they are not in any file. Delete the whole history anyway?`
      : `Delete all ${rows.length} items from History? They have all been exported.`,
    ...(pending ? [`Last check: ${pending} items will leave the app without ever being exported. A copy is kept in the backup folder, but not in a file you can import. Delete everything?`] : []),
  ];
  const del = (r, title) => act(() => deleteScan(r.id), `Deleted "${title}". A copy was kept in the backup folder.`);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="text-xs text-muted-foreground">{rows.length} total, newest first{pending ? ` · ${pending} not exported` : ''}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setAsking(asking === 'all' ? null : 'all')} disabled={busy}>Delete history</Button>
      </div>
      {asking === 'all' && (
        <Confirm steps={delAllSteps} busy={busy} onNo={() => setAsking(null)} onYes={() => act(clearHistory, 'History deleted. A copy was saved to the backup folder first.')} />
      )}
      {note && <p className="text-sm text-muted-foreground my-2">{note}</p>}
      {error && <p className="text-sm text-destructive break-words my-2">{error}</p>}

      <Tabs value={tab} onValueChange={(t) => { setTab(t); setAsking(null); }}>
        <TabsList variant="line">
          <TabsTrigger value="all">All ({rows.length})</TabsTrigger>
          <TabsTrigger value="comics">Comics ({comics.length})</TabsTrigger>
          <TabsTrigger value="funko">Funko ({funkos.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="all" className="pt-3">
          <List rows={rows} asking={asking} setAsking={setAsking} busy={busy} onDelete={del} />
        </TabsContent>
        <TabsContent value="comics" className="pt-3">
          {comics.length
            ? <List rows={comics} asking={asking} setAsking={setAsking} busy={busy} onDelete={del} />
            : <p className="text-xs text-muted-foreground">No comics.</p>}
        </TabsContent>
        <TabsContent value="funko" className="pt-3">
          {funkos.length
            ? <List rows={funkos} asking={asking} setAsking={setAsking} busy={busy} onDelete={del} />
            : <p className="text-xs text-muted-foreground">No Funko yet.</p>}
        </TabsContent>
      </Tabs>
    </div>
  );
}
