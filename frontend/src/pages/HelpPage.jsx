import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';

const Step = ({ n, title, children }) => (
  <div className="flex gap-3 py-3 border-b last:border-b-0">
    <span className="text-sm text-muted-foreground w-4 shrink-0">{n}</span>
    <div>
      <div className="text-base font-medium">{title}</div>
      <div className="text-sm text-muted-foreground mt-1 leading-relaxed">{children}</div>
    </div>
  </div>
);

export default function HelpPage() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>How scanning works</CardTitle>
          <CardDescription>Scan a comic, check what the app found, save it. Each save adds one row to your list.</CardDescription>
        </CardHeader>
        <CardContent>
          <Step n="1" title="Pick how to scan">
            On the Scan page choose a tab: Barcode for comics with a barcode, Manual to type everything yourself. For a comic with no barcode, look it up (Google Lens works) and use Manual.
          </Step>
          <Step n="2" title="Take the photo">
            Tap the big button. Your phone camera opens. Keep the barcode or cover flat, close and in focus.
          </Step>
          <Step n="3" title="The app looks it up">
            The barcode (with its 5 digit add-on) is read from the photo or the live camera and matched against the Grand Comics Database (GCD, comics.org).
            In Manual you can search GCD by title and issue, or type everything.
          </Step>
          <Step n="4" title="Review">
            Check every field and fix mistakes. Series and issue are required. Fill in Signed, Graded, Wall book, Price, Stock and Paid for if they apply. If it says "Matched on GCD", tap the link to see that comic
            on comics.org and confirm it's the right one.
          </Step>
          <Step n="5" title="Save">
            Tap Save. You'll see a confirmation. If the save fails you'll see an error and nothing is written.
          </Step>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>The scan types</CardTitle></CardHeader>
        <CardContent>
          <Step n="·" title="Barcode">Reads the barcode number and add-on from a photo or the live camera. Fastest for modern comics.</Step>
          <Step n="·" title="Manual">Type the details by hand. Use it when a photo can't be read.</Step>
          <p className="text-sm text-muted-foreground pt-3">Each saved row records how it was entered: barcode photo, barcode scan, barcode typed or manually inputted.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Where things are</CardTitle></CardHeader>
        <CardContent>
          <Step n="·" title="History">Everything you've scanned, newest first. A red "not saved" tag means that scan failed to write.</Step>
          <Step n="·" title="Export">Download your list as .csv or .xlsx, then clear the history if you want. A backup copy is kept first.</Step>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>If something isn't working</CardTitle></CardHeader>
        <CardContent>
          <Step n="·" title="Page loads but lookups or saving fail">The backend isn't running on the computer. Start it first, then reload.</Step>
          <Step n="·" title="Rate limit message">GCD limits how many lookups you can make. Wait the number of seconds shown.</Step>
          <Step n="·" title="No barcode found in the photo">Move closer, keep it flat and well lit, or use Manual.</Step>
          <Step n="·" title="No live camera button">Normal. Live scanning only works in Chrome over https. The photo button works everywhere.</Step>
        </CardContent>
      </Card>
    </div>
  );
}
