#!/usr/bin/env python3
"""Traces the README's display type out of the site's own fonts.

GitHub renders a README in its own fonts and colours, and nothing in Markdown
can change that. So the few pieces of display type, the name over the land and
the chapter titles, are traced here into SVG outlines from the same font files
mohanadtarek.com serves, at the size, weight, tracking and optical size the
site gives them. Everything that is read rather than looked at stays real text.

Nothing about the design is written down in this file. Sizes and colours are
read out of the site's src/design/tokens.ts, so the README follows the site
when a token changes: run this again, then scripts/land.mts, and commit what
they draw.

Run by hand, not on a schedule:

    python scripts/type.py [path to a mohanadtarek.com checkout]

It writes type/outlines.json for scripts/land.mts (the outlines and the
palette), and type/atlas.json for scripts/window.mjs, which redraws a picture
every hour and has to set type that changes: the glyph outlines, advances and
kerning of the styles it uses, with the palette and the widths of the page.

The path defaults to a checkout sitting beside this one. Needs fontTools,
brotli (the fonts are woff2) and uharfbuzz (kerning, and the variable axes).
"""

import json
import re
import sys
from io import BytesIO
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SITE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "mohanadtarek.com"
DESIGN = SITE / "src" / "design"
OUT = ROOT / "type"

# What gets set, and as what, for scripts/land.ts, which draws the pictures the
# README is made of. `step` is a step of the site's type scale. The name is
# the home page's: set as .poster-name in globals.css sets it, in two lines,
# at the size the home scene gives it (`at.name.size` in scenes.ts). A
# chapter title is the home page's <h2> (components/chapter.tsx: text-h1,
# font-normal). Outlines only: land.ts places them and gives them colour.
SERIF = "newsreader-latin-var.woff2"
MONO = "jetbrains-mono-latin-var.woff2"
POSTER = dict(lines=["Mohanad", "Tarek"], size=128, lineHeight=0.98, letterSpacing=-0.02, weight=400, opsz=18)
CHAPTER = dict(step="h1", weight=400)
CHAPTERS = ["Projects", "Awards", "Now", "Elsewhere"]

# The styles the window sets its changing text in: a note as the site sets a
# sidenote, and its figures and labels as the site sets metadata and section
# labels. window.mjs has no dependencies and cannot shape text, so it
# is handed every glyph it could need, already drawn.
ATLAS = {
    "note": dict(font=SERIF, step="small", weight=400),
    "meta": dict(font=MONO, step="meta", weight=400),
    "label": dict(font=MONO, step="label", weight=600),
}
CHARSET = [chr(code) for code in range(32, 127)] + list("°·’−")
LIGATURES = ["ff", "fi", "fl", "ffi", "ffl"]

ROOT_FONT_SIZE = 16  # px in a rem, at the browser's default text size


def read_tokens():
    """The two palettes and the type scale, out of tokens.ts."""
    source = (DESIGN / "tokens.ts").read_text(encoding="utf-8")

    palette_block = source[source.index("export const palette") : source.index("export type ColorName")]
    light, dark = palette_block.split("dark: {")
    hexes = lambda block: dict(re.findall(r"^\s+(\w+): '(#[0-9a-fA-F]{6})'", block, re.M))
    palette = {"light": hexes(light), "dark": hexes(dark)}

    steps = {}
    scale_block = source[source.index("export const text") : source.index("export const font")]
    for name, body in re.findall(r"^\s+(\w+): \{ (size: .+?) \}", scale_block, re.M):
        fields = dict(re.findall(r"(\w+): '?(-?[\d.]+)(?:r?em)?'?", body))
        steps[name] = {key: float(value) for key, value in fields.items()}
        # Only the fixed steps are in rem; `code` is in em and is not used here.
        steps[name]["px"] = steps[name]["size"] * ROOT_FONT_SIZE

    # The widths a page with sidenotes is built from: the text column, the
    # gutter beside it (the `md` space) and the note column.
    rem = lambda name: float(re.search(rf"^\s+{name}: '([\d.]+)rem'", source, re.M)[1]) * ROOT_FONT_SIZE
    measure = {"copy": rem("copy"), "gutter": rem("md"), "note": rem("note")}

    return palette, steps, measure


def load(font_file, variations):
    """A HarfBuzz font at one point of the variable font's design space."""
    sfnt = TTFont(DESIGN / "fonts" / font_file)
    sfnt.flavor = None  # unwrap the woff2: HarfBuzz reads plain sfnt
    data = BytesIO()
    sfnt.save(data)

    font = hb.Font(hb.Face(data.getvalue()))
    font.set_variations(variations)
    os2 = sfnt["OS/2"]
    return font, sfnt["head"].unitsPerEm, os2.sTypoAscender, os2.sTypoDescender


def number(value):
    return f"{value:.1f}".rstrip("0").rstrip(".")


def outline(text, font, px, letter_spacing, weight, opsz=None):
    """One line of type as SVG paths in font units, flipped and scaled to px,
    with the baseline at y=0 and the ink starting at x=0."""
    variations = {"wght": weight}
    if opsz is not None:
        variations["opsz"] = opsz
    hb_font, upem, ascender, descender = load(font, variations)

    buffer = hb.Buffer()
    buffer.add_str(text)
    buffer.guess_segment_properties()
    hb.shape(hb_font, buffer)

    tracking = letter_spacing * upem
    paths, x = [], 0.0
    for info, position in zip(buffer.glyph_infos, buffer.glyph_positions):
        pen = SVGPathPen(None, ntos=number)
        hb_font.draw_glyph_with_pen(info.codepoint, pen)
        if d := pen.getCommands():
            paths.append(f'<path transform="translate({number(x + position.x_offset)},0)" d="{d}"/>')
        x += position.x_advance + tracking
    scale = px / upem
    return {
        "g": f'<g transform="scale({scale:.5f},-{scale:.5f})">{"".join(paths)}</g>',
        "width": round((x - tracking) * scale, 2),
        "ascender": round(ascender * scale, 2),
        "descender": round(descender * scale, 2),
    }


def atlas(font, step, weight):
    """Every glyph of one style, for a program that lays out its own lines."""
    variations = {"wght": weight}
    if "opsz" in step:
        variations["opsz"] = step["opsz"]
    hb_font, upem, ascender, descender = load(font, variations)

    def shape(text):
        buffer = hb.Buffer()
        buffer.add_str(text)
        buffer.guess_segment_properties()
        hb.shape(hb_font, buffer)
        return buffer.glyph_infos, buffer.glyph_positions

    # A ligature is kept only if the font has it: the text then asks for "fi"
    # by name and gets one glyph, as a browser would give it.
    glyphs = {}
    for text in CHARSET + LIGATURES:
        infos, positions = shape(text)
        if len(infos) != 1 or infos[0].codepoint == 0:
            continue
        pen = SVGPathPen(None, ntos=lambda value: str(round(value)))
        hb_font.draw_glyph_with_pen(infos[0].codepoint, pen)
        glyphs[text] = [positions[0].x_advance, pen.getCommands()]

    # Kerning, read back off the shaper: how far a pair moves the first
    # glyph's advance from what it is alone.
    kerning = {}
    for a in CHARSET:
        for b in CHARSET:
            if a not in glyphs or b not in glyphs:
                continue
            infos, positions = shape(a + b)
            if len(infos) == 2 and (shift := positions[0].x_advance - glyphs[a][0]):
                kerning[a + b] = shift

    return {
        "px": step["px"],
        "lineHeight": step["lineHeight"],
        "letterSpacing": step["letterSpacing"],
        "upem": upem,
        "ascender": ascender,
        "descender": descender,
        "glyphs": glyphs,
        "kerning": kerning,
    }


def main():
    palette, steps, measure = read_tokens()
    OUT.mkdir(exist_ok=True)

    styles = {name: atlas(s["font"], steps[s["step"]], s["weight"]) for name, s in ATLAS.items()}
    (OUT / "atlas.json").write_text(
        json.dumps({"palette": palette, "measure": measure, "styles": styles}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
        newline="\n",
    )

    # The name, a line at a time. A browser puts each line's baseline where
    # the font's ascent and descent, centred in the line-height, leave it.
    px = POSTER["size"]
    line = px * POSTER["lineHeight"]
    name = []
    for i, text in enumerate(POSTER["lines"]):
        o = outline(text, SERIF, px, POSTER["letterSpacing"], POSTER["weight"], POSTER["opsz"])
        o["baseline"] = round(i * line + (line - (o["ascender"] - o["descender"])) / 2 + o["ascender"], 2)
        name.append(o)

    step = steps[CHAPTER["step"]]
    chapters = {}
    for text in CHAPTERS:
        o = outline(text, SERIF, step["px"], step["letterSpacing"], CHAPTER["weight"], step.get("opsz"))
        height = step["px"] * step["lineHeight"]
        o["height"] = round(height, 2)
        o["baseline"] = round((height - (o["ascender"] - o["descender"])) / 2 + o["ascender"], 2)
        chapters[text] = o

    (OUT / "outlines.json").write_text(
        json.dumps({"palette": palette, "name": name, "chapters": chapters}, separators=(",", ":")),
        encoding="utf-8",
        newline="\n",
    )


if __name__ == "__main__":
    main()
