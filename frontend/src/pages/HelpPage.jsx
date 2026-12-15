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
          <CardDescription>Scan a comic or a Funko Pop, check the details, save it. Each save adds one row to your list.</CardDescription>
        </CardHeader>
        <CardContent>
          <Step n="1" title="Pick how to scan">
            At the top of the Scan card, Comic | Funko picks what you are scanning (Funko is covered below). For a comic, choose a tab: Barcode for comics with a barcode, Manual to type everything yourself. For a comic with no barcode, look it up (Google Lens works) and use Manual.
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
        <CardHeader>
          <CardTitle>Scanning a Funko Pop</CardTitle>
          <CardDescription>Switch the Scan card to Funko. Every Pop has a barcode on the box.</CardDescription>
        </CardHeader>
        <CardContent>
          <Step n="1" title="Enter the barcode">
            Use Start live camera scan (zoom, focus distance and a camera picker appear once it starts, and tapping the picture refocuses), Scan barcode (take photo), or type the digits and tap Use barcode.
            Enter by hand skips the barcode. The barcode is saved exactly as the box shows it.
          </Step>
          <Step n="2" title="Review">
            If you've saved that barcode before, the name, genre, paid for and price are filled in from the last one. Check them. Funko name is required. Type is Regular unless you change it (6&quot; Super Sized, 10&quot; Jumbo, 18&quot; Jumbo, Deluxe, 2-pack, 3-pack, 4-pack, Pop Rides, Pop Town, Pop Moment, Minis). Stock starts at 1. Take photo of the Pop is optional and keeps a picture of the whole figure.
          </Step>
          <Step n="3" title="Save">
            Each save is its own row, so scanning the same box twice makes two rows. Raise Stock instead if you have more than one.
          </Step>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Where things are</CardTitle></CardHeader>
        <CardContent>
          <Step n="·" title="History">Everything you've scanned, newest first, with All, Comics and Funko tabs. A red "not saved" tag means that scan failed to write.</Step>
          <Step n="·" title="Export">Download your list as .csv (comics, a blank row, then Funko) or .xlsx (a Comics sheet and a Funko sheet), then clear the history if you want. A backup copy is kept first. Photos are not in the files, but each row's last column, ID, matches its photo file names.</Step>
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
