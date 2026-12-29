"""Check the shipped WOFF2 files, variation data and Vietnamese shaping."""

from hashlib import sha256
from io import BytesIO
from unicodedata import normalize

import uharfbuzz as hb
from fontTools.ttLib import TTFont

from build import FILES, TARGET

forms = [
    normalize("NFC", base + tone)
    for base in "aăâeêioôơuưyAĂÂEÊIOÔƠUƯY"
    for tone in ("", "\u0300", "\u0301", "\u0309", "\u0303", "\u0323")
] + ["đ", "Đ"]
sample = " ".join(forms) + " · Dự án · Hôm nay · những chuyến tàu · 40.000 ₫ · π"


def shape(font, text):
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    buf.language = "vi"
    hb.shape(font, buf)
    return [
        (info.codepoint, pos.x_advance, pos.x_offset, pos.y_offset)
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions, strict=True)
    ]


for name, digest in FILES.values():
    path = TARGET / name
    assert sha256(path.read_bytes()).hexdigest() == digest, name
    if path.suffix != ".woff2":
        continue
    with TTFont(path) as font:
        assert font["name"].getDebugName(16) == "Rethink Sans VN 2 VF"
        assert font["name"].getDebugName(5) == "Version 2.000"
        assert bool(font["head"].macStyle & 2) == ("italic" in name)
        axis = font["fvar"].axes[0]
        assert (axis.axisTag, axis.minValue, axis.maxValue) == ("wght", 400, 800)
        assert len(font.getBestCmap()) == 540
        assert all(ord(letter) in font.getBestCmap() for letter in forms)
        ttf = BytesIO()
        font.flavor = None
        font.save(ttf)
    face = hb.Font(hb.Face(ttf.getvalue()))
    for weight in (400, 500, 535, 600, 650, 700, 735, 800):
        face.set_variations({"wght": weight})
        shaped = shape(face, normalize("NFC", sample))
        assert shaped and all(item[0] for item in shaped), (name, weight)
        assert shape(face, normalize("NFD", sample)) == shaped, (name, weight)
    print(name, len(forms), "Vietnamese forms, NFC and NFD match at eight weights")
