"""Compose the WAILA resource glyphs from the Insight HUD art."""

from pathlib import Path

from PIL import Image, ImageDraw


RP = Path(__file__).resolve().parents[2] / "RP"
GUI = RP / "textures/gui"
ATLAS = RP / "font/glyph_F5.png"
PAGE = Image.open(ATLAS).convert("RGBA")


def read(path, bounds=None):
    image = Image.open(path).convert("RGBA")
    return image.crop(bounds) if bounds else image


def write_glyph(index, glyph, offset=(0, 0)):
    x, y = (index % 16) * 16, (index // 16) * 16
    PAGE.paste((0, 0, 0, 0), (x, y, x + 16, y + 16))
    PAGE.alpha_composite(glyph, (x + offset[0], y + offset[1]))


def build_armor():
    bounds = (0, 0, 9, 9)
    white = read(RP / "textures/insight/armor/row_c20.png", bounds)
    for index, tier in enumerate(("diamond", "netherite", "aetherium")):
        full = read(GUI / f"armor_full_{tier}.png", (4, 4, 13, 13))
        half = read(GUI / f"armor_half_{tier}.png", (4, 4, 13, 13))
        overlay = white.copy()
        overlay.alpha_composite(half)
        write_glyph(0xB0 + index * 2, overlay, (0, 5))
        write_glyph(0xB1 + index * 2, full, (0, 5))
        white = full


def build_resistances():
    # Match the small, shaded protection badges already used by StatsCore.
    shield = PAGE.crop((180, 20, 188, 27))  # F51B
    badges = [
        # Projectile: silver arrow with cyan fletching.
        (0x9B, ("#f3fdff", "#8edaf3", "#3695c7"), [
            "....ba",
            "....bb",
            "...b..",
            "aaa...",
            "aa....",
            "a.....",
        ]),
        # Potion: a glass flask filled with green liquid.
        (0x9C, ("#e4edff", "#b8fa49", "#55ac31"), [
            "..aa..",
            "..ca..",
            ".a.a..",
            "abbbba",
            "abbcca",
            ".acca.",
        ]),
        # Knockback: two outward chevrons.
        (0x9D, ("#fff2c5", "#ffc35b", "#ed772b"), [
            "b..b..",
            ".b..b.",
            "..a..a",
            ".b..b.",
            "c..c..",
        ]),
    ]
    for index, colors, rows in badges:
        glyph = Image.new("RGBA", (16, 16))
        glyph.alpha_composite(shield, (4, 6))
        glyph.alpha_composite(shield, (4, 5))
        draw = ImageDraw.Draw(glyph)
        for y, row in enumerate(rows):
            for x, key in enumerate(row):
                if key != ".":
                    draw.point((x + 5, y + 6), colors[ord(key) - ord("a")])
        write_glyph(index, glyph)


if __name__ == "__main__":
    build_armor()
    build_resistances()
    PAGE.save(ATLAS, optimize=True)
