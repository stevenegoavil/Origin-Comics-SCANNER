import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

export function MethodBadge({ method }) {
  const variant = method === 'barcode' ? 'default' : method === 'ocr' ? 'secondary' : 'outline';
  return <Badge variant={variant}>{method}</Badge>;
}

export function Row({ label, value }) {
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b last:border-b-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs text-right break-all max-w-[65%]">{value}</span>
    </div>
  );
}

export function ErrorCard({ children }) {
  return (
    <Card className="mb-6"><CardContent><p className="text-xs text-destructive break-words">{children}</p></CardContent></Card>
  );
}

export function RunLog({ runner }) {
  if (!runner.lines.length && !runner.error && !runner.busy) return null;
  return (
    <div className="mt-4 text-xs font-mono space-y-1">
      {runner.lines.map((l, i) => <div key={i} className="text-muted-foreground">{l.text}</div>)}
      {runner.busy && <div className="text-muted-foreground">working…</div>}
      {runner.error && <div className="text-destructive break-words">{runner.error}</div>}
    </div>
  );
}
