"""Creates the static font files in assets/fonts and the table in src/ui/glyphWidths.ts.

Aileron has no wide or narrow versions. The script calculates them from two weights of the
font. It scales the letters but sets the thickness of the strokes separately, because scaling
alone makes the vertical strokes too thick or too thin.

Usage: python build_fonts.py <directory of @fontsource/aileron/files>

The script requires the Python packages fonttools and brotli.
"""

import json
import math
import sys
from copy import deepcopy
from functools import cache
from pathlib import Path
from typing import NamedTuple

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

SOURCE = Path(sys.argv[1])
MOBILE = Path(__file__).resolve().parent.parent
FONTS = MOBILE / "assets" / "fonts"

NUMBER_GLYPHS = "0123456789,.−E%()’\u00a0"
NO_BREAK_SPACE = 0xA0
# Width of the space. The one in the heavy italic is too narrow.
SPACE = 210
# Aileron draws these signs much thinner than its digits. Their strokes are made thicker.
SIGNS = "+−×÷=±"
SIGN_STROKE = 40
SLANT = math.tan(math.radians(10))

# Thickness of the vertical strokes of "I" and the horizontal strokes of "L" in each weight.
# The unit is 1/1000 em.
STROKES = {400: (86, 70), 600: (110, 91), 700: (138, 115), 800: (157, 132), 900: (180, 152)}

# The points of a few letters differ between weights. The first pair with equal points is used.
PAIRS = [(600, 900), (700, 900), (400, 900), (700, 800), (600, 700), (400, 700), (400, 600)]

# The cedilla of these italic letters is in the wrong place. The upright letters are slanted
# around half the height of a small letter instead.
WRONG_ITALICS = "Ç"
SLANTED = (1, 0, SLANT, 1, -SLANT * 290, 0)


class Style(NamedTuple):
    name: str
    italic: bool
    vertical: int  # Thickness of the vertical strokes
    horizontal: int  # Thickness of the horizontal strokes
    width: float  # 1 is the width of Aileron


TEXT_STYLES = [
    Style("Aileron-Medium", False, 110, 91, 1),
    Style("Aileron-ExtraBold", False, 180, 152, 1),
    Style("Aileron-BlackItalic", True, 203, 172, 1),
    Style("AileronWide-ExtraBold", False, 195, 152, 1.12),
    Style("AileronWide-BlackItalic", True, 247, 176, 1.22),
]

NUMBER_STYLES = {
    62: Style("AileronNumber-62", True, 162, 160, 0.59),
    75: Style("AileronNumber-75", True, 176, 164, 0.72),
    87: Style("AileronNumber-87", True, 186, 168, 0.845),
    100: Style("AileronNumber-100", True, 199, 172, 0.98),
    112: Style("AileronNumber-112", True, 212, 174, 1.1),
    125: Style("AileronNumber-125", True, 224, 176, 1.23),
}


@cache
def sources(weight, italic):
    """Each weight consists of two files."""
    style = "italic" if italic else "normal"
    return [
        TTFont(SOURCE / f"aileron-{part}-{weight}-{style}.woff2") for part in ("latin", "extra")
    ]


def outline(weight, italic, code):
    """Returns the glyph name, the advance width and the contours of a character.

    Each contour is a list of curves. A line is a curve with one point.
    """
    is_wrong = italic and chr(code) in WRONG_ITALICS
    font = next(
        font for font in sources(weight, italic and not is_wrong) if code in font.getBestCmap()
    )
    name = font.getBestCmap()[code]
    glyphs = font.getGlyphSet()
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(TransformPen(pen, SLANTED) if is_wrong else pen)
    contours = []
    for operator, points in pen.value:
        if operator == "moveTo":
            start, curves = points[0], []
        elif operator == "closePath":
            contours.append(curves if curves[-1][-1] == start else [*curves, (start,)])
        else:
            curves.append(points)
    return name, font["hmtx"][name][0], contours


def align(contour, reference):
    """Rotates a contour to the start point of the reference. Returns None if the points differ."""
    rotations = [contour[index:] + contour[:index] for index in range(len(contour))]
    shape = [len(curve) for curve in reference]
    matches = [curves for curves in rotations if [len(curve) for curve in curves] == shape]
    points = sum(reference, ())
    return min(
        matches,
        key=lambda curves: sum(math.dist(a, b) for a, b in zip(sum(curves, ()), points)),
        default=None,
    )


def pair(italic, code):
    """Returns two weights of a character with matching points."""
    for light, heavy in PAIRS:
        name, light_advance, light_contours = outline(light, italic, code)
        _, heavy_advance, heavy_contours = outline(heavy, italic, code)
        if len(light_contours) != len(heavy_contours):
            continue
        aligned = [align(a, b) for a, b in zip(light_contours, heavy_contours)]
        if None not in aligned:
            advances = (light_advance, heavy_advance)
            return name, STROKES[light], STROKES[heavy], advances, aligned, heavy_contours
    raise ValueError(f"No weights with equal points for {chr(code)}")


def draw(code, style):
    """Returns the name, the glyph and the advance width of a character in a style."""
    name, light, heavy, advances, light_contours, heavy_contours = pair(style.italic, code)
    extra = SIGN_STROKE if chr(code) in SIGNS else 0
    horizontal_share = (style.vertical / style.width + extra - light[0]) / (heavy[0] - light[0])
    vertical_share = (style.horizontal + extra - light[1]) / (heavy[1] - light[1])

    def mix(a, b):
        x = a[0] + (b[0] - a[0]) * horizontal_share
        y = a[1] + (b[1] - a[1]) * vertical_share
        # The slant stays the same in every width.
        slant = SLANT * y if style.italic else 0
        return (x - slant) * style.width + slant, y

    glyph = TTGlyphPen(None)
    pen = Cu2QuPen(glyph, max_err=1, reverse_direction=True)
    for light_contour, heavy_contour in zip(light_contours, heavy_contours):
        curves = [
            [mix(a, b) for a, b in zip(*curves)] for curves in zip(light_contour, heavy_contour)
        ]
        pen.moveTo(curves[-1][-1])
        for curve in curves:
            (pen.lineTo if len(curve) == 1 else pen.curveTo)(*curve)
        pen.closePath()
    is_space = code == ord(" ")
    advance = SPACE if is_space else advances[0] + (advances[1] - advances[0]) * horizontal_share
    return name, glyph.glyph(), round(advance * style.width)


def kerning(style):
    """Returns the kerning table of the heaviest weight, scaled to the width."""
    table = deepcopy(sources(900, style.italic)[0]["GPOS"])
    for lookup in table.table.LookupList.Lookup:
        for pairs in lookup.SubTable:
            records = (
                [record for group in pairs.PairSet for record in group.PairValueRecord]
                if pairs.Format == 1
                else [record for group in pairs.Class1Record for record in group.Class2Record]
            )
            for record in records:
                if record.Value1:
                    record.Value1.XAdvance = round(record.Value1.XAdvance * style.width)
    return table


def build(style, characters=None):
    """Saves a font and returns the advance widths of its characters in em."""
    heavy = sources(900, style.italic)
    available = {code for font in heavy for code in font.getBestCmap()}
    codes = sorted(available & {ord(character) for character in characters or map(chr, available)})
    drawn = {code: draw(code, style) for code in {ord(" "), *codes}}
    cmap = {code: name for code, (name, _, _) in drawn.items()}
    cmap[NO_BREAK_SPACE] = cmap[ord(" ")]
    glyphs = {".notdef": TTGlyphPen(None).glyph()}
    glyphs.update({name: glyph for name, glyph, _ in drawn.values()})
    advances = {".notdef": 500, **{name: advance for name, _, advance in drawn.values()}}

    font = FontBuilder(1000, isTTF=True)
    # The kerning table requires the glyph order of the source.
    order = [name for source in heavy for name in source.getGlyphOrder()]
    font.setupGlyphOrder(sorted(glyphs, key=order.index))
    font.setupCharacterMap(cmap)
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics(
        {name: (advance, getattr(glyphs[name], "xMin", 0)) for name, advance in advances.items()}
    )
    font.setupHorizontalHeader(ascent=878, descent=-210)
    font.setupOS2(
        sTypoAscender=878, sTypoDescender=-210, sTypoLineGap=0, usWinAscent=1100, usWinDescent=410
    )
    font.setupPost(italicAngle=-10 if style.italic else 0)
    # iOS does not load two fonts with the same PostScript name.
    names = ("familyName", "uniqueFontIdentifier", "fullName", "psName")
    font.setupNameTable({**dict.fromkeys(names, style.name), "styleName": "Regular"})
    if characters is None:
        font.font["GPOS"] = kerning(style)
    font.save(FONTS / f"{style.name}.ttf")
    return {chr(code): advances[name] / 1000 for code, name in cmap.items()}


def main():
    FONTS.mkdir(parents=True, exist_ok=True)
    for style in TEXT_STYLES:
        build(style)
    widths = {}
    for stretch, style in NUMBER_STYLES.items():
        advances = build(style, NUMBER_GLYPHS)
        widths[stretch] = {character: advances[character] for character in NUMBER_GLYPHS}
    lines = [
        "/** Advance widths in em, generated by scripts/build_fonts.py. */",
        "",
        "export const GLYPH_WIDTHS: Readonly<Record<string, Readonly<Record<string, number>>>> = "
        + json.dumps(widths, ensure_ascii=False, indent=2),
        "",
    ]
    (MOBILE / "src" / "ui" / "glyphWidths.ts").write_text("\n".join(lines), encoding="utf-8")


main()
