"""Builds digits-only fonts with lining figures: Canvas has no font-variant-numeric.

python scripts/lining-digits.py  (needs fonttools and brotli)
"""

from fontTools import subset
from fontTools.ttLib import TTFont

FONTS = {
    "raleway": ("digits-sans", "PCS Digits Sans"),
    "playfair-display": ("digits-display", "PCS Digits Display"),
    "lora": ("digits-serif", "PCS Digits Serif"),
}
DIGITS = range(0x30, 0x3A)


def lining_map(font):
    gsub = font["GSUB"].table
    pairs = {}
    for record in gsub.FeatureList.FeatureRecord:
        if record.FeatureTag != "lnum":
            continue
        for index in record.Feature.LookupListIndex:
            for table in gsub.LookupList.Lookup[index].SubTable:
                pairs.update(getattr(getattr(table, "ExtSubTable", table), "mapping", {}))
    return pairs


for source, (target, family) in FONTS.items():
    font = TTFont(f"app/fonts/{source}.woff2")
    pairs = lining_map(font)
    for table in font["cmap"].tables:
        for code in DIGITS:
            if code in table.cmap:
                table.cmap[code] = pairs.get(table.cmap[code], table.cmap[code])
    options = subset.Options(layout_features=["kern"], name_IDs=[0, 1, 2, 4, 6, 13, 14])
    cut = subset.Subsetter(options)
    cut.populate(unicodes=DIGITS)
    cut.subset(font)
    names = {1: family, 2: "Regular", 4: family, 6: family.replace(" ", "")}
    for record in font["name"].names:
        if record.nameID in names:
            record.string = names[record.nameID]
    font.flavor = "woff2"
    font.save(f"app/fonts/{target}.woff2")
    print(target, [font.getBestCmap()[code] for code in DIGITS])
