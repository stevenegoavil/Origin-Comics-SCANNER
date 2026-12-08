import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { exportUrl } from '@/lib/api';

export default function ExportPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Export</CardTitle>
        <CardDescription>
          Scans are saved to the notes file (scans.csv) by default. Download it, or the .xlsx dump of everything confirmed this session.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex gap-3">
        <Button variant="outline" render={<a href={exportUrl('csv')} download />}>Notes file (.csv)</Button>
        <Button variant="outline" render={<a href={exportUrl('xlsx')} download />}>Excel (.xlsx)</Button>
      </CardContent>
    </Card>
  );
}
