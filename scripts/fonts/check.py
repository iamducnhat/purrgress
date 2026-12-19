"""Check the distributed web fonts including decomposed Vietnamese in HarfBuzz."""
from pathlib import Path
import subprocess
import tempfile
from unicodedata import normalize
from fontTools.ttLib import TTFont
from build import TARGET, BASES, MARKS

test_letters = ["đ", "Đ"] + [normalize("NFC", b + m) for b in BASES for m in ("", *MARKS)]
sample = " ".join(test_letters) + " Nguyễn Đức Nhật · Thử nghiệm tiến độ ở phường Bưởi"


def shape(path, form):
    return subprocess.check_output(
        ["hb-shape", str(path), normalize(form, sample), "--no-clusters", "--language=vi"],
        text=True,
    )


with tempfile.TemporaryDirectory() as scratch:
    for style in ("regular", "semibold"):
        font = TTFont(TARGET / ("rethink-sans-vn-" + style + ".woff2"))
        assert font["name"].getDebugName(16) == "Rethink Sans VN Purrgress"
        cmap = font.getBestCmap()
        assert all(len(ch) == 1 and ord(ch) in cmap for ch in test_letters)
        for letter in test_letters:
            glyph = font["glyf"][cmap[ord(letter)]]
            assert glyph.numberOfContours and -310 <= glyph.yMin < glyph.yMax <= 1100, letter
        # HarfBuzz CLI builds without WOFF2 support can shape a decoded TrueType file.
        ttf = Path(scratch) / (style + ".ttf")
        font.flavor = None
        font.save(ttf)
        shaped = shape(ttf, "NFC")
        assert ".notdef" not in shaped and "gid0+" not in shaped
        assert shape(ttf, "NFD") == shaped
        print(style, len(test_letters), "Vietnamese forms, NFC and NFD match")
