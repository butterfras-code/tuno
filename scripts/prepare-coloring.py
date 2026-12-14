"""Prepare official print assets locally with Poppler and Pillow before committing."""
from io import BytesIO
from pathlib import Path
from subprocess import check_output
import json
from PIL import Image, ImageChops, ImageStat

root = Path(__file__).resolve().parents[1] / 'src/official/resources/coloring'
catalog = json.loads((root.parent / 'inventory.json').read_text())
pages = [root / item['pdf'] for item in catalog['items']]
packet = root / catalog['packet']
(root / 'previews').mkdir(exist_ok=True)


def render(pdf, page):
    data = check_output(['pdftoppm', '-f', str(page), '-l', str(page), '-singlefile',
                         '-r', '200', '-gray', pdf])
    return Image.open(BytesIO(data))


for number, pdf in enumerate(pages, 1):
    info = check_output(['pdfinfo', pdf], text=True)
    fields = dict(line.split(':', 1) for line in info.splitlines() if ':' in line)
    assert fields['Pages'].strip() == '1' and fields['Page rot'].strip() == '0'
    assert fields['Page size'].strip().startswith('612 x 792 pts')
    image = render(pdf, 1)
    assert image.size == (1700, 2200)
    assert not ImageChops.difference(image, render(packet, number)).getbbox()
    left, top, right, bottom = image.point(lambda x: 255 if x < 230 else 0).getbbox()
    margin = min(left, top, 1700 - right, 2200 - bottom) / 200
    print(pdf.name, 'minimum margin (inches)', margin, flush=True)
    assert margin >= .25
    item = catalog['items'][number - 1]
    preview = root / item['preview']
    image.save(preview, lossless=True)
    if (root.parent / 'classic' / (item['id'] + '.svg')).exists():
        image.resize((408, 528), Image.Resampling.LANCZOS).save(
            root / item['thumbnail'], quality=90)
    thumbnail = Image.open(root / item['thumbnail']).convert('L')
    diff = ImageChops.difference(image.resize(thumbnail.size), thumbnail)
    error = ImageStat.Stat(diff).mean[0]
    print('thumbnail mean absolute error', round(error, 2))
    assert error < 15
