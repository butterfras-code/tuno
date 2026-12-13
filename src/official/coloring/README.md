# Color with Uno

On the official home page, choose **Coloring pages** in the footer. Teachers can download [all four pages](pdf/packet.pdf) or choose [Uno on drums](pdf/uno.pdf), [Uno and Percy](pdf/percy.pdf), [Christmas Blanket](pdf/blanket.pdf) or [Classic Uno and the squirrel](pdf/squirrel.pdf). Print at actual size on US Letter in black and white. The last page has eight eighth notes. Look for four across the top, one to the left of Uno, one between the friends and two below.

![Digital print proof in packet order](contact-sheet.png)

## Edit and export

Edit the four SVGs here. Keep IDs unique across the set because [the exporter](export.mjs) lays them out in one document. Edit the prompts and common page furniture in the exporter. See the [asset inventory](../../../docs/licensing/asset-inventory.md#printable-coloring-pages).

From the repository root, use the pinned Node, `npm ci` and `npx playwright install chromium`. Export also needs Python 3 with FontTools. For the proof commands install Poppler and Pillow. These tools are only for editing the print resources. The official build copies the checked-in PDF directory to `/coloring/` and leaves it out of the offline cache.

```sh
cd src/official/coloring
node export.mjs
pdfinfo -url pdf/packet.pdf
proof=$(mktemp -d)
pdftoppm -scale-to 792 -png pdf/packet.pdf "$proof/page"
python3 - "$proof" <<'PY'
import sys
from PIL import Image
sheet = Image.new('RGB', (1226, 1586), '#aaa')
for i in range(4):
    sheet.paste(Image.open(f'{sys.argv[1]}/page-{i+1}.png'), (614*(i % 2), 794*(i // 2)))
sheet.save('contact-sheet.png')
PY
pdftoppm -mono -r 300 pdf/packet.pdf "$proof/packet"
i=1
for name in uno percy blanket squirrel; do
  pdfinfo -url "pdf/$name.pdf"
  pdftoppm -mono -r 300 "pdf/$name.pdf" "$proof/$name"
  cmp "$proof/$name-1.pbm" "$proof/packet-$i.pbm" || exit 1
  i=$((i+1))
done
```

Inspect each 612 × 792 pt page for a half-inch clear margin, unbroken outlines, legible name line and footer, and the link to https://tuno.cc/. Regenerate and commit the five PDFs and contact sheet together. Chromium adds timestamps, so compare rendered pages instead of PDF bytes.
