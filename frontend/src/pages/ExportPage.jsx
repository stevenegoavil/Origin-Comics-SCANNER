import { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { exportUrl, getConfig, clearHistory } from '@/lib/api';
import { logRequest } from '@/lib/timing';

// Downloads through fetch so the page knows the file really arrived before it offers to clear history.
async function download(kind) {
  const t0 = performance.now();
  const res = await fetch(exportUrl(kind));
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `${res.status} ${res.statusText}`);
  const blob = await res.blob();
  logRequest({ method: 'GET', path: `/export/${kind}`, status: res.status, ms: Math.round(performance.now() - t0), bytesOut: 0, bytesIn: blob.size });
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || `inventory.${kind}`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return name;
}

export default function ExportPage() {
  const [backupDir, setBackupDir] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [got, setGot] = useState(null);     // name of the file just downloaded
  const [confirming, setConfirming] = useState(false);
  const [cleared, setCleared] = useState(null);

  useEffect(() => { getConfig().then((c) => setBackupDir(c.backupDir)).catch(() => {}); }, []);

  const go = async (kind) => {
    setBusy(true); setError(null); setCleared(null); setConfirming(false);
    try { setGot(await download(kind)); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const clear = async () => {
    setBusy(true); setError(null);
    try { setCleared(await clearHistory()); setGot(null); setConfirming(false); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>What's happening</CardTitle>
          <CardDescription>
            Every Save adds the comic or Funko to this computer and updates a backup copy in <b>{backupDir || 'the backup folder'}</b>.
            The columns start with Title, Signed by, Payed for, Price, Stock and Notes, in the same order as the inventory sheet. Funko rows come after the comics under their own header (Funko Name, Genre, Payed for, Price, Stock, Notes).
            Nothing is uploaded anywhere.
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notes file (.csv)</CardTitle>
          <CardDescription>Everything saved so far: the comics first, then a blank row and the Funko list. Opens in Excel, imports into Google Sheets.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" size="lg" className="w-full h-14 text-base" onClick={() => go('csv')} disabled={busy}>Download notes file (.csv)</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Excel file (.xlsx)</CardTitle>
          <CardDescription>The same rows as an Excel workbook: a Comics sheet and a Funko sheet, header rows frozen and prices as numbers.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" size="lg" className="w-full h-14 text-base" onClick={() => go('xlsx')} disabled={busy}>Download Excel file (.xlsx)</Button>
        </CardContent>
      </Card>

      {error && <p className="text-sm text-destructive break-words">{error}</p>}

      {got && (
        <Card>
          <CardHeader>
            <CardTitle>Downloaded {got}</CardTitle>
            <CardDescription>
              Once it is in your main file you can clear the history here. A full copy is saved to {backupDir || 'the backup folder'} first,
              the copy is checked, and only then is anything deleted.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {!confirming
              ? <Button variant="outline" size="lg" onClick={() => setConfirming(true)} disabled={busy}>Clear history…</Button>
              : (
                <>
                  <Button variant="destructive" size="lg" onClick={clear} disabled={busy}>Yes, back up and clear history</Button>
                  <Button variant="outline" size="lg" onClick={() => setConfirming(false)} disabled={busy}>Keep it</Button>
                </>
              )}
          </CardContent>
        </Card>
      )}

      {cleared && (
        <Card>
          <CardHeader>
            <CardTitle>History cleared</CardTitle>
            <CardDescription>{cleared.cleared} scans and {cleared.photos} photos were copied to {cleared.backup} and removed from the app.</CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
