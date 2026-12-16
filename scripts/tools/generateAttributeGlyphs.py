"""Draw the shared F5 attribute icons at their native resolution."""
from pathlib import Path
from PIL import Image, ImageDraw

atlas = Path(__file__).resolve().parents[2] / "RP/font/glyph_F5.png"
page = Image.open(atlas).convert("RGBA")
palette = dict(zip("WslkryogGcbBpv", (
    "#ffffff", "#adb9cd", "#67718b", "#33344d", "#ff3838", "#ffdf53",
    "#dc8121", "#98ff69", "#24b856", "#abfaff", "#30baff", "#3058d4",
    "#db92ff", "#8745d2")))


def cell(i):
    x, y = i % 16 * 16, i // 16 * 16
    return page.crop((x, y, x + 16, y + 16))


def paint(index, *layers):
    glyph = Image.new("RGBA", (16, 16))
    draw = ImageDraw.Draw(glyph)
    for x, y, art in layers:
        if isinstance(art, int):
            glyph.alpha_composite(cell(art), (x, y))
            continue
        for dy, row in enumerate(art.split()):
            for dx, key in enumerate(row):
                if key != ".":
                    draw.point((x + dx, y + dy), palette[key])
    page.paste(glyph, (index % 16 * 16, index // 16 * 16))


up = "..W.. .ggg. ggggg ..g.. ..G.."
plus = ".g. gWg .G."
arrow = "......WWW ......sWW .....lsWs ....ls... ...ls.... ..ls..... .ls...... ss......."
crystal = """
...cc...
..cWWb..
.cWcbbb.
cWcbbBbB
cbbBbBBB
.bcbbBB.
.bcbBBB.
..bbBB..
...BB...
"""
# Attack multiplier, armor penetration, knockback.
paint(0x72, (-1, 0, 0x17), (9, 8, "y...y .y.y. ..W.. .o.y. o...o"))
paint(0xA0, (0, 0, 0x01), (3, 3, ".......Wc ......Wcb .....Wcb. ....Wcb.. ...Wcb... l.Wcb.... .lcb..... .ol...... o..l....."))
paint(0xA1, (2, 5, ".sssl.. WsWsWl. sssssl. lllssl. .ssslk. .lllk.."), (8, 5, "y..o.. .y..o. ..W..y .y..o. y..o.."))
# Projectile damage and ranged critical chance.
paint(0xA2, (7, 2, "...o... r..y..r .oyWyo. .yWWWy. .oyWyo. r..y..r ...o..."), (2, 5, arrow))
paint(0xA3, (6, 2, "...y... .oyyyo. .y...y. yy.W.yy .y...y. .oyyyo. ...y..."), (2, 7, "....WWW ....sWW ...lsWs ..ls... .ls.... ss....."))
# Thorns, healing efficiency and regeneration.
paint(0xA7, (0, 0, 0x1B), (2, 2, "..W......W.. ..s......s.. ..l......l.. W..........W .sl......ls. ....s..s.... .....ll..... .sl......ls. W....ll....W .....ss..... .....WW....."))
paint(0xA8, (-1, 0, 0x0D), (9, 3, up))
paint(0xB6, (-1, 1, 0x0D), (10, 3, plus), (3, 2, ".g. gGg .G."), (12, 8, "g"))
# Cooldown reduction and extra jumps.
paint(0xD8, (-1, 0, 0x66), (9, 7, "..g.. ..g.. ggggg .gGg. ..G.."))
paint(0xE8, (3, 5, ".sssl .sllk .sllk .sllk .ssssl.. .sWssssl .llllllk .kkkkkkk"), (8, 2, "..c.. .cbc. cb.bc ..b.. .bbb. bB.Bb"))
# Mana capacity, regeneration and steal.
paint(0x8F, (4, 4, crystal))
paint(0x9E, (3, 4, crystal), (10, 3, plus), (3, 2, "g"))
paint(0x9F, (4, 3, "...p.... ...pb... ..pcb... ..ccbb.. .cWcbbb. pWcbbbBv pccbbBBv pbbbBBBv .pBBBBv. ..vvvv.."))
page.save(atlas, optimize=True)

