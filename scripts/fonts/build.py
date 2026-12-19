"""Build the two Purrgress web cuts using a single OFL input and original pen paths.

Run with Python 3.11+ and fonttools[woff]. Only the explicit input file is read.
"""
import argparse
from hashlib import sha256
from pathlib import Path
from unicodedata import normalize

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SOURCE = "c700224149f9248587ccb1e1482bb01c1c779076c8c593720838877ad9643347"
TARGET = Path(__file__).resolve().parents[2] / "public" / "fonts"
MARKS = "\u0300\u0301\u0303\u0309\u0323"
BASES = "AaĂăÂâEeÊêIiOoÔôƠơUuƯưYy"


def draw_hook(pen, bold):
    # A short folded tone mark. Keep the terminal separate from the hat underneath.
    pen.moveTo((-82, 131))
    pen.qCurveTo((-76, 204), (6, 204))
    pen.qCurveTo((86, 204), (86, 143))
    pen.qCurveTo((86, 105), (44, 80))
    pen.qCurveTo((17, 65), (17, 45))
    pen.lineTo((-48 if bold else -35, 45))
    pen.qCurveTo((-35, 91), (-4, 108))
    pen.qCurveTo((22 if bold else 30, 127), (22 if bold else 30, 140))
    pen.qCurveTo((22 if bold else 30, 157), (3, 157))
    pen.qCurveTo((-20, 157), (-21 if bold else -27, 131))
    pen.closePath()


def draw_horn(pen, bold):
    # Overlap the upper right stroke with the foot of an open, rising curve.
    pen.moveTo((0, 0))
    pen.qCurveTo((112, 5), (83, 117))
    pen.lineTo((158 if bold else 147, 139))
    pen.qCurveTo((206 if bold else 186, -53), (0, -76 if bold else -60))
    pen.closePath()


def build(path, weight, style, target):
    font = instantiateVariableFont(TTFont(path, recalcTimestamp=False), {"wght": weight})
    font.recalcTimestamp = False
    glyphs, metrics, mapping = font["glyf"], font["hmtx"], font.getBestCmap().copy()
    bold = weight == 600
    names = font["name"]
    family = "Rethink Sans VN Purrgress"
    post = "RethinkSansVNPurrgress-" + style
    for name_id, label in {
        1: family + (" SemiBold" if bold else ""), 2: "Regular",
        3: "1.010;" + post, 4: family + " " + style, 5: "Version 1.010",
        6: post, 16: family, 17: style,
    }.items():
        names.removeNames(nameID=name_id)
        names.setName(label, name_id, 3, 1, 0x409)
    font["head"].fontRevision = 1.010
    font["OS/2"].usWeightClass = weight
    font["OS/2"].usWinAscent = max(1100, font["OS/2"].usWinAscent)

    def name(ch):
        return mapping[ord(ch)]

    def save(ch, pen, width):
        key = "uni%04X" % ord(ch)
        assert ord(ch) not in mapping
        glyph = pen.glyph()
        glyph.recalcBounds(glyphs)
        glyphs[key] = glyph
        metrics[key] = (int(width), glyph.xMin)
        mapping[ord(ch)] = key
        for table in font["cmap"].tables:
            if table.isUnicode() and table.format in (4, 12):
                table.cmap[ord(ch)] = key

    def add(pen, key, x=0, y=0, sx=1, sy=1):
        pen.addComponent(key, (sx, 0, 0, sy, round(x), round(y)))

    def place(pen, key, cx, bottom, sx=1, sy=1):
        mark = glyphs[key]
        add(pen, key, cx - (mark.xMin + mark.xMax) * sx / 2, bottom - mark.yMin * sy, sx, sy)

    for ch, draw in [("\u0309", draw_hook), ("\u031b", draw_horn)]:
        pen = TTGlyphPen(None)
        draw(pen, bold)
        save(ch, pen, 0)
    dot = TTGlyphPen(glyphs)
    place(dot, "period", 0, -170 if bold else -154, 0.87, 0.87)
    save("\u0323", dot, 0)

    for base, letter in zip("OoUu", "ƠơƯư"):
        key = name(base)
        g = glyphs[key]
        pen = TTGlyphPen(glyphs)
        add(pen, key)
        x = g.xMax - {"O": 117, "o": 79, "U": 40, "u": 39}[base] - (11 if bold else 0)
        y = g.yMax - (65 if base in "Oo" else 19)
        add(pen, name("\u031b"), x, y)
        width = max(metrics[key][0], x + glyphs[name("\u031b")].xMax + 24)
        save(letter, pen, width)

    for base in BASES:
        for tone in MARKS:
            letter = normalize("NFC", base + tone)
            if ord(letter) in mapping:
                continue
            key = name(base)
            width = metrics[key][0]
            pen = TTGlyphPen(glyphs)
            add(pen, "dotlessi" if base == "i" and tone != "\u0323" else key)
            stem = normalize("NFD", base)[0]
            center = metrics[name(stem)][0] / 2
            if stem == "a":
                center -= 16
            if tone == "\u0323":
                if stem == "y":
                    center += 138
                bottom = -163 if bold else -151
                place(pen, name(tone), center, bottom)
            else:
                cap = base.isupper()
                high = base in "ÂâÊêÔôĂă"
                accent = name(tone)
                if cap and accent + ".case" in glyphs:
                    accent += ".case"
                if high:
                    # Let the slanted marks sit beside a circumflex. A breve
                    # leaves room for a smaller tone centered over the bowl.
                    beside = base not in "Ăă" and tone in "\u0300\u0301"
                    if beside:
                        center += 147 if tone == "\u0301" else -147
                    bottom = glyphs[key].yMax + (-65 if beside else 27)
                    place(pen, accent, center, bottom, 0.80, 0.70 if tone != "\u0303" else 0.81)
                else:
                    bottom = (760 if cap else 563) if tone == "\u0309" else glyphs[accent].yMin
                    place(pen, accent, center, bottom)
            save(letter, pen, width)

    assert set(range(0x1EA0, 0x1EFA)) <= set(mapping)
    assert max(glyphs[name(chr(i))].yMax for i in range(0x1EA0, 0x1EFA)) <= 1100
    target.mkdir(parents=True, exist_ok=True)
    filename = target / ("rethink-sans-vn-" + style.lower() + ".woff2")
    font.flavor = "woff2"
    font.save(filename)
    print(filename.name, sha256(filename.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", type=Path, default=TARGET)
    args = parser.parse_args()
    if sha256(args.source.read_bytes()).hexdigest() != SOURCE:
        parser.error("Expected the upstream Rethink Sans variable TTF documented in README.md")
    for number, label in ((400, "Regular"), (600, "SemiBold")):
        build(args.source, number, label, args.out)
