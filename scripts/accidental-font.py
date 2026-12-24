"""Builds src/assets/fonts/accidentals.ttf: 𝄪 and 𝄫 for text, drawn for tUno.

Nunito has neither sign, and many devices have no font that does. The shapes are the
project's own: a cross with square tips, and two of the flats in ui/staff.ts.
Run: python3 scripts/accidental-font.py   (needs fontTools)
"""
from math import hypot
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

def polygon(pen, points):
    # Clockwise outlines, so overlapping parts stay filled.
    if sum((b[0] - a[0]) * (b[1] + a[1]) for a, b in zip(points, points[1:] + points[:1])) < 0:
        points = points[::-1]
    pen.moveTo(points[0])
    for point in points[1:]: pen.lineTo(point)
    pen.closePath()

def stroke(pen, a, b, width):
    dx, dy = b[0] - a[0], b[1] - a[1]
    nx, ny = -dy / hypot(dx, dy) * width / 2, dx / hypot(dx, dy) * width / 2
    polygon(pen, [tuple(map(round, p)) for p in
                  [(a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny), (b[0] - nx, b[1] - ny), (a[0] - nx, a[1] - ny)]])

def curve(p0, p1, p2, p3, steps=16):
    return [tuple(sum(w * p[i] for w, p in zip(
        ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3), (p0, p1, p2, p3))) for i in (0, 1))
        for t in (n / steps for n in range(steps + 1))]

def double_sharp():
    pen, middle, reach = TTGlyphPen(None), (290, 330), 170
    for dx, dy in ((1, 1), (1, -1)):
        stroke(pen, (middle[0] - reach * dx, middle[1] - reach * dy), (middle[0] + reach * dx, middle[1] + reach * dy), 84)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = middle[0] + sx * reach, middle[1] + sy * reach
            polygon(pen, [(x - 62, y - 62), (x - 62, y + 62), (x + 62, y + 62), (x + 62, y - 62)])
    return pen.glyph()

def double_flat():
    pen = TTGlyphPen(None)
    # The flat path in ui/staff.ts, 21 units to one of its own.
    for left in (100, 385):
        at = lambda x, y: (left + (x + 5) * 21, 250 - y * 21)
        stroke(pen, at(-5, -22), at(-5, 13), 70)
        bowl = curve(at(-5, 12), at(15, 3), at(9, -11), at(-5, -2))
        for a, b in zip(bowl, bowl[1:]): stroke(pen, a, b, 78)
    return pen.glyph()

names = ['.notdef', 'uni1D12A', 'uni1D12B']
empty = TTGlyphPen(None).glyph()
font = FontBuilder(1000, isTTF=True)
font.setupGlyphOrder(names)
font.setupCharacterMap({0x1D12A: names[1], 0x1D12B: names[2]})
font.setupGlyf({names[0]: empty, names[1]: double_sharp(), names[2]: double_flat()})
font.setupHorizontalMetrics({names[0]: (500, 0), names[1]: (580, 58), names[2]: (740, 65)})
font.setupHorizontalHeader(ascent=1011, descent=-353)
font.setupOS2(sTypoAscender=1011, sTypoDescender=-353, usWinAscent=1011, usWinDescent=353)
font.setupNameTable({'familyName': 'tUno Accidentals', 'styleName': 'Regular'})
font.setupPost(keepGlyphNames=False)
font.font['head'].created = font.font['head'].modified = 0
font.font.recalcTimestamp = False
font.save(Path(__file__).parent.parent / 'src/assets/fonts/accidentals.ttf')
