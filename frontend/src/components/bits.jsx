import { useRef } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { METHOD_LABEL } from '@/lib/fields';

export function MethodBadge({ method }) {
  const variant = method === 'manual' ? 'outline' : method?.startsWith('barcode') ? 'default' : 'secondary';
  return <Badge variant={variant}>{METHOD_LABEL[method] ?? method}</Badge>;
}

export function Row({ label, value }) {
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b last:border-b-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm text-right break-all max-w-[65%]">{value}</span>
    </div>
  );
}

export function ErrorCard({ children }) {
  return (
    <Card className="mb-6"><CardContent><p className="text-sm text-destructive break-words">{children}</p></CardContent></Card>
  );
}

export function RunLog({ runner }) {
  if (!runner.lines.length && !runner.error && !runner.busy) return null;
  return (
    <div className="mt-4 text-sm font-mono space-y-1">
      {runner.lines.map((l, i) => <div key={i} className="text-muted-foreground">{l.text}</div>)}
      {runner.busy && <div className="text-muted-foreground">working…</div>}
      {runner.error && <div className="text-destructive break-words">{runner.error}</div>}
    </div>
  );
}

// A soft push button that opens the phone camera and hands back the photo.
export function PhotoButton({ children, onFile, disabled }) {
  const input = useRef(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
      <Button variant="secondary" size="lg" className="w-full h-14 text-base" disabled={disabled} onClick={() => input.current?.click()}>
        {children}
      </Button>
    </>
  );
}
