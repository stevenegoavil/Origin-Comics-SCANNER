import { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ErrorCard, MethodBadge } from '@/components/bits';
import { listScans, gcdUrl } from '@/lib/api';

export default function HistoryPage() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    listScans().then(setRows).catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorCard>{error}</ErrorCard>;
  if (!rows) return <p className="text-xs text-muted-foreground">loading…</p>;
  if (!rows.length) return <p className="text-xs text-muted-foreground">Nothing scanned yet.</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{rows.length} scanned, newest first</p>
      {rows.map((r, i) => (
        <Card key={i} size="sm">
          <CardContent className="flex justify-between items-start gap-4">
            <div className="min-w-0">
              <div className="text-base">
                {r.gcdId
                  ? <a className="underline underline-offset-2" href={gcdUrl(r.gcdId)} target="_blank" rel="noreferrer">{r.series} #{r.issue}</a>
                  : <>{r.series} #{r.issue}</>}
              </div>
              <div className="text-sm text-muted-foreground break-words">
                {[r.publisher, r.coverDate, r.barcode].filter(Boolean).join(' · ')}
              </div>
              <div className="text-sm text-muted-foreground">{new Date(r.scannedAt).toLocaleString()}</div>
            </div>
            <div className="flex flex-col gap-1 items-end shrink-0">
              <MethodBadge method={r.scanMethod} />
              {!r.saved && <Badge variant="destructive">not saved</Badge>}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
