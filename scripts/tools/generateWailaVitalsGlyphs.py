"""Compose the WAILA resource glyphs from the Insight HUD art."""

from pathlib import Path

from PIL import Image


RP = Path(__file__).resolve().parents[2] / "RP"
VITALS = RP / "textures/insight/vitals"
GUI = RP / "textures/gui"
PAGE = Image.new("RGBA", (256, 256))


def read(path, bounds=None):
    image = Image.open(path).convert("RGBA")
    return image.crop(bounds) if bounds else image


def write_glyph(index, glyph, offset=(0, 0)):
    x, y = (index % 16) * 16, (index // 16) * 16
    PAGE.alpha_composite(glyph, (x + offset[0], y + offset[1]))


def stack_glyph(index, sprites, depth, points):
    glyph = Image.new("RGBA", (16, 16))
    for layer in reversed(range(depth)):
        fill = min(2, max(0, points - layer * 2))
        glyph.alpha_composite(sprites[fill], (0, 6 - 2 * layer))
    write_glyph(index, glyph)


def build_hearts():
    bounds = (0, 0, 9, 9)
    empty = read(VITALS / "heart_e02.png", bounds)
    for code, prefix in ((0x00, "r"), (0x20, "g")):
        sprites = [empty]
        for level in (1, 2):
            heart = empty.copy()
            heart.alpha_composite(read(VITALS / f"heart_{prefix}{level:02}.png", bounds))
            sprites.append(heart)
        for depth in range(1, 5):
            for points in range(2 * depth + 1):
                stack_glyph(code + depth * depth - 1 + points, sprites, depth, points)


def build_armor():
    bounds = (0, 0, 9, 9)
    white = read(RP / "textures/insight/armor/row_c20.png", bounds)
    half = read(RP / "textures/insight/armor/row_c01.png", bounds)
    for points in range(2, 9):
        stack_glyph(0x40 + points, (None, half, white), (points + 1) // 2, points)

    for index, tier in enumerate(("diamond", "netherite", "aetherium")):
        full = read(GUI / f"armor_full_{tier}.png", (4, 4, 13, 13))
        half = read(GUI / f"armor_half_{tier}.png", (4, 4, 13, 13))
        overlay = white.copy()
        overlay.alpha_composite(half)
        write_glyph(0x50 + index * 2, overlay, (0, 5))
        write_glyph(0x51 + index * 2, full, (0, 5))
        white = full


def build_souls():
    track = read(VITALS / "soul_track.png", (12, 0, 19, 5))
    fill = read(VITALS / "soul_fill.png", (12, 0, 19, 5))
    write_glyph(0x63, read(VITALS / "soul_bar_icon.png"), (0, 5))
    for level, width in enumerate((0, 4, 7)):
        part = track.copy()
        if width:
            part.alpha_composite(fill.crop((0, 0, width, 5)))
        write_glyph(0x60 + level, part, (0, 7))


if __name__ == "__main__":
    build_hearts()
    build_armor()
    build_souls()
    PAGE.save(RP / "font/glyph_F6.png", optimize=True)
