#!/usr/bin/env python3
"""Shape the name and a small Newsreader alphabet for harbour.mjs.

The scheduled job uses the committed glyphs without fonts, Python or a
website checkout. SVG images on GitHub cannot load the site's webfont.
"""
import json
import sys
from io import BytesIO
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

DESIGN = Path(sys.argv[1])
SERIF = "newsreader-latin-var.woff2"
CHARSET = list("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ,:.-%°")
LIGATURES = ["ff", "fi", "fl", "ffi", "ffl"]


def load(font_file, variations):
    """A HarfBuzz font at one point of the variable font's design space."""
    sfnt = TTFont(DESIGN / "fonts" / font_file)
    sfnt.flavor = None  # unwrap the woff2: HarfBuzz reads plain sfnt
    data = BytesIO()
    sfnt.save(data)

    font = hb.Font(hb.Face(data.getvalue()))
    font.set_variations(variations)
    return font, sfnt["head"].unitsPerEm


def number(value):
    return f"{value:.1f}".rstrip("0").rstrip(".")


def outline(text, font, px, letter_spacing, weight, opsz=None):
    """One line of type as SVG paths in font units, flipped and scaled to px,
    with the baseline at y=0 and the ink starting at x=0."""
    variations = {"wght": weight}
    if opsz is not None:
        variations["opsz"] = opsz
    hb_font, upem = load(font, variations)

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
        x += position.x_advance + (0.045 * upem if text[info.cluster] == " " else tracking)
    scale = px / upem
    return {"svg": f'<g transform="scale({scale:.5f},-{scale:.5f})">{"".join(paths)}</g>',
            "width": (x - tracking) * scale}


def atlas(font, opsz, weight):
    """Every glyph of one style, for a program that lays out its own lines."""
    variations = {"wght": weight, "opsz": opsz}
    hb_font, upem = load(font, variations)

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
        "upem": upem,
        "glyphs": glyphs,
        "kerning": kerning,
    }


if __name__ == "__main__":
    print(json.dumps({
        "name": outline("Mohanad Tarek", SERIF, 106, -0.05, 400, 28),
        "place": outline("Alexandria,", "newsreader-italic-latin-var.woff2", 51, -0.025, 400, 18),
        "links": {label: outline(label, SERIF, 33, -0.015, 450, 15)
                  for label in ["Website", "CV", "Email", "Almanac"]},
        "note": atlas(SERIF, float(sys.argv[2]), 400),
    }))
