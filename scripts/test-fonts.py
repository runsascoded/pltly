#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["click", "fonttools"]
# ///
"""Build the fonts `src/svg/fontMeasure.test.ts` measures with.

- `Inter-{400,600}.ttf`: Latin subsets of Inter's static TTFs, with their kerning.
- `Tiny-kern.ttf`: a `kern` table, a `cmap` past U+FFFF, and `USE_TYPO_METRICS` (which Chrome ignores).
- `Tiny-gpos.ttf`: GPOS pairs by glyph and by class, in an extension lookup.
"""
from functools import partial
from pathlib import Path
import sys

from click import argument, command, option, Path as ClickPath
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables._g_l_y_f import Glyph
from fontTools.ttLib.tables._k_e_r_n import KernTable_format_0

err = partial(print, file=sys.stderr)

FIXTURES = Path(__file__).resolve().parent.parent / 'src/svg/fixtures'
LATIN = [*range(0x20, 0x7F), *map(ord, '°é–—‘’“”…−×')]
GLYPHS = {'A': 600, 'V': 620, 'T': 580, 'o': 500, 'e': 510}
USE_TYPO_METRICS = 1 << 7


def subset(src: Path, dst: Path):
    font = TTFont(src, recalcTimestamp=False)
    options = Options(layout_features=['kern'], hinting=False, notdef_outline=True)
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=LATIN)
    subsetter.subset(font)
    font.save(dst)


def tiny(name: str, extra: dict[int, str], fs_selection: int) -> FontBuilder:
    """Blank glyphs of `GLYPHS`' widths, 1000 units to the em; `hhea` 800 / -200, typo 900 / -300."""
    widths = {'.notdef': 450, **GLYPHS, **{g: 1000 for g in extra.values()}}
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder([*widths])
    fb.setupCharacterMap({**{ord(g): g for g in GLYPHS}, **extra})
    fb.setupGlyf({g: Glyph() for g in widths})
    fb.setupHorizontalMetrics({g: (w, 0) for g, w in widths.items()})
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({'familyName': name, 'styleName': 'Regular'})
    fb.setupOS2(version=4, sTypoAscender=900, sTypoDescender=-300, usWinAscent=1000, usWinDescent=400, fsSelection=fs_selection)
    fb.setupPost()
    fb.updateHead(created=0, modified=0)
    fb.font.recalcTimestamp = False
    return fb


def tiny_kern(dst: Path):
    fb = tiny('Tiny Kern', {0x1F600: 'grin'}, 0x40 | USE_TYPO_METRICS)
    table = KernTable_format_0()
    table.coverage = 1
    table.kernTable = {('A', 'V'): -70, ('T', 'o'): -110, ('V', 'A'): -65}
    fb.font['kern'] = newTable('kern')
    fb.font['kern'].version = 0
    fb.font['kern'].kernTables = [table]
    fb.save(dst)


def tiny_gpos(dst: Path):
    fb = tiny('Tiny Gpos', {}, 0x40)
    addOpenTypeFeaturesFromString(fb.font, """
        languagesystem DFLT dflt;
        languagesystem latn dflt;
        lookup pairs useExtension {
            pos A V -70;
            pos T o -110;
            @round = [o e];
            pos T @round -90;
            pos V @round -40;
        } pairs;
        feature kern { lookup pairs; } kern;
    """)
    fb.save(dst)


@command()
@option('-o', '--out', type=ClickPath(path_type=Path), default=FIXTURES, help="Write here (default: src/svg/fixtures)")
@argument('inter_dir', type=ClickPath(exists=True, file_okay=False, path_type=Path))
def main(out: Path, inter_dir: Path):
    """Build the fixtures, from the `Inter-400.ttf` and `Inter-600.ttf` in INTER_DIR."""
    out.mkdir(parents=True, exist_ok=True)
    for weight in (400, 600):
        subset(inter_dir / f'Inter-{weight}.ttf', out / f'Inter-{weight}.ttf')
    tiny_kern(out / 'Tiny-kern.ttf')
    tiny_gpos(out / 'Tiny-gpos.ttf')
    for path in sorted(out.glob('*.ttf')):
        err(f'{path.name}: {path.stat().st_size:,} bytes')


if __name__ == '__main__':
    main()
