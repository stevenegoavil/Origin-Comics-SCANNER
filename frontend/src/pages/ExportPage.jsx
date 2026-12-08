import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { exportUrl } from '@/lib/api';

export default function ExportPage() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>What's happening</CardTitle>
          <CardDescription>
            Every time you press Save on a scan, the backend adds one row to a file called scans.csv on the computer running the app.
            Nothing is uploaded anywhere. This page lets you download copies of that data.
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notes file (.csv)</CardTitle>
          <CardDescription>
            Your full running list, every scan ever saved. Opens in Excel, imports into Google Sheets, and reads in R.
            Use this one for your records.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" size="lg" className="w-full h-12 text-sm" render={<a href={exportUrl('csv')} download />}>Download notes file (.csv)</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Excel file (.xlsx)</CardTitle>
          <CardDescription>
            A ready-made Excel sheet of the scans confirmed since the backend was last started, including any that failed to save,
            marked in an "In Sheet" column. Use it as a quick manual copy if you'd rather not open the .csv.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" size="lg" className="w-full h-12 text-sm" render={<a href={exportUrl('xlsx')} download />}>Download Excel file (.xlsx)</Button>
        </CardContent>
      </Card>
    </div>
  );
}
