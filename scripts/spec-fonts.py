"""Builds the two fonts of the print shop sheet from Rubik: static, Latin and Cyrillic.

python scripts/spec-fonts.py  (needs fonttools and brotli)
"""

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

UNICODES = [
    *range(0x20, 0x7F),
    *range(0xA0, 0x180),
    *range(0x400, 0x460),
    *(0x490, 0x491, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x201E, 0x2026, 0x2116),
]

for name, weight in {"regular": 400, "bold": 600}.items():
    font = instantiateVariableFont(TTFont("app/fonts/rubik.woff2"), {"wght": weight})
    cut = subset.Subsetter(subset.Options(layout_features=[], hinting=False))
    cut.populate(unicodes=UNICODES)
    cut.subset(font)
    font.flavor = None
    target = f"core/export/spec/fonts/spec-{name}.ttf"
    font.save(target)
    print(target, len(font.getBestCmap()), [t.format for t in font["cmap"].tables])
