"""Render the Insight progress HUD from the current pack textures and offsets."""

import argparse
import json
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


PROJECT = Path(__file__).resolve().parents[2]
PACK = PROJECT / "RP"
NEAREST = Image.Resampling.NEAREST
SLOT_WIDTH = 180
RESOURCES = ("xp", "mana", "soul")
EXAMPLE_FILL = {"xp": 0.61, "mana": 0.43, "soul": 0.75}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def size_in_pixels(size, parent):
    if isinstance(size, int):
        return size
    percent, _, adjustment = size.partition("%")
    pixels = int(adjustment.replace(" ", "").removesuffix("px") or 0)
    return round(parent * float(percent) / 100) + pixels


def stretch_sprite(path, size):
    sprite = Image.open(path).convert("RGBA")
    metadata = read_json(path.with_suffix(".json"))
    if tuple(metadata["base_size"]) != sprite.size:
        raise ValueError(f"{path.name} dimensions differ from its base_size")
    left, top, right, bottom = metadata["nineslice_size"]
    target = Image.new("RGBA", size)
    source_x = (0, left, sprite.width - right, sprite.width)
    source_y = (0, top, sprite.height - bottom, sprite.height)
    target_x = (0, left, target.width - right, target.width)
    target_y = (0, top, target.height - bottom, target.height)
    for col in range(3):
        for row in range(3):
            width = target_x[col + 1] - target_x[col]
            height = target_y[row + 1] - target_y[row]
            if width <= 0 or height <= 0:
                continue
            region = sprite.crop((source_x[col], source_y[row], source_x[col + 1], source_y[row + 1]))
            target.alpha_composite(region.resize((width, height), NEAREST), (target_x[col], target_y[row]))
    return target


def build_resource_fill_frames():
    assets = PACK / "textures/insight/vitals"
    for resource in ("mana", "soul", "insanity"):
        source = assets / f"{resource}_fill.png"
        height = read_json(source.with_suffix(".json"))["base_size"][1]
        fill = stretch_sprite(source, (SLOT_WIDTH, height))
        destination = assets / "frames" / resource
        destination.mkdir(parents=True, exist_ok=True)
        for percent in range(101):
            frame = Image.new("RGBA", fill.size)
            width = round(fill.width * percent / 100)
            if width:
                frame.alpha_composite(fill.crop((0, 0, width, height)))
            frame.save(destination / f"c{200 - percent}.png", optimize=True)


def resource_layout(ui, resource):
    lane = ui["lane"]
    variant = ui[f"{resource}_lane@insight_progress_bars.lane"]
    # A resource can override the common variant variables.
    layout = {name.removesuffix("|default"): value for name, value in lane.items() if name.startswith("$")}
    layout.update(variant)
    return layout


def render_lanes(ui, resources, width=SLOT_WIDTH):
    layout = [resource_layout(ui, resource) for resource in resources]
    top = min(0, *(entry["$icon_offset"][1] for entry in layout))
    lane_set = next(iter(ui["progress_group"]["controls"][len(resources) - 1].values()))
    lane_width = size_in_pixels(lane_set["$progress_lane_size"][0], width)
    height = lane_set["$progress_lane_size"][1]
    icon_size = next(control["icon"]["size"] for control in ui["lane"]["controls"] if "icon" in control)
    bottom = max(height, *(entry["$icon_offset"][1] + icon_size[1] for entry in layout))
    canvas = Image.new("RGBA", (width, bottom - top))

    for index, (resource, entry) in enumerate(zip(resources, layout)):
        start = index * lane_width
        track_width = size_in_pixels(entry["$track_size"][0], lane_width)
        track_size = (track_width, entry["$track_size"][1])
        x, y = entry["$track_offset"]
        position = (start + lane_width - track_width + x, y - top)
        track = stretch_sprite(PACK / (entry["$track_texture"] + ".png"), track_size)
        canvas.alpha_composite(track, position)
        progress = EXAMPLE_FILL[resource]
        if resource == "xp":
            fill = stretch_sprite(PACK / "textures/insight/vitals/xp_fill.png", track_size)
            filled = round(progress * track_width)
            canvas.alpha_composite(fill.crop((0, 0, filled, fill.height)), position)
        else:
            key = 200 - round(progress * 100)
            path = PACK / f"textures/insight/vitals/frames/{resource}/c{key}.png"
            frame = Image.open(path).convert("RGBA")
            canvas.alpha_composite(frame.resize(track_size, NEAREST), position)

        x, y = entry["$icon_offset"]
        icon = Image.open(PACK / (entry["$icon_texture"] + ".png")).convert("RGBA").resize(tuple(icon_size), NEAREST)
        canvas.alpha_composite(icon, (start + x, y - top))
    return canvas, top


def render_hud(ui, vanilla):
    hud = Image.new("RGBA", (240, 70), "#384049")
    textures = vanilla / "resource_pack/textures"
    stone = Image.open(textures / "blocks/stone.png").convert("RGBA")
    for y in range(0, hud.height, stone.height):
        for x in range(0, hud.width, stone.width):
            hud.alpha_composite(stone, (x, y))
    hud.alpha_composite(Image.new("RGBA", hud.size, (8, 12, 21, 133)))

    def sprite(name):
        return Image.open(textures / f"ui/{name}.png").convert("RGBA")

    bar_y = 35
    clearance = ui["clearance"]["controls"][1]["icon_space"]["size"][1]
    vitals_y = bar_y - 12 - clearance
    armor = sprite("armor_full"), sprite("armor_empty")
    heart, heart_background = sprite("heart"), sprite("heart_background")
    hunger, hunger_background = sprite("hunger_full"), sprite("hunger_background")
    for index in range(10):
        left, right = 30 + index * 8, 201 - index * 8
        hud.alpha_composite(armor[int(index >= 8)], (left, vitals_y - 10))
        hud.alpha_composite(heart_background, (left, vitals_y))
        hud.alpha_composite(hunger_background, (right, vitals_y))
        if index < 8:
            hud.alpha_composite(heart, (left, vitals_y))
        if index < 9:
            hud.alpha_composite(hunger, (right, vitals_y))

    draw = ImageDraw.Draw(hud)
    level_y = bar_y + ui["progress_group"]["controls"][-1]["level@hud.progress_text_label"]["offset"][1] - 8
    for index, glyph in enumerate((("111", "100", "110", "001", "110"), ("111", "101", "111", "101", "111"))):
        for y, row in enumerate(glyph):
            for x, bit in enumerate(row):
                if bit == "1":
                    draw.point((117 + index * 4 + x, level_y + y + 1), fill="#1c4216")
                    draw.point((116 + index * 4 + x, level_y + y), fill="#b7ec66")

    lanes, top = render_lanes(ui, RESOURCES)
    hud.alpha_composite(lanes, (30, bar_y + top))
    hotbar_y = bar_y + 8
    for index in range(9):
        hud.alpha_composite(sprite(f"hotbar_{index}"), (30 + index * 20, hotbar_y))
    hud.alpha_composite(sprite("hotbar_start_cap"), (29, hotbar_y))
    hud.alpha_composite(sprite("hotbar_end_cap"), (210, hotbar_y))
    hud.alpha_composite(sprite("selected_hotbar_slot"), (68, hotbar_y - 1))
    return hud


def render_preview(ui, hud):
    fonts = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
    title = ImageFont.truetype(str(fonts / "segoeuib.ttf"), 28)
    label = ImageFont.truetype(str(fonts / "segoeuib.ttf"), 17)
    subtitle = ImageFont.truetype(str(fonts / "segoeui.ttf"), 18)
    sheet = Image.new("RGB", (1040, 645), "#151b23")
    draw = ImageDraw.Draw(sheet)
    draw.text((40, 25), "Insight · Barras lado a lado", font=title, fill="#f1f4f8")
    draw.text((40, 66), "Ícones sobrepostos ao início de cada faixa", font=subtitle, fill="#aebdd0")
    sheet.paste(hud.resize((960, 280), NEAREST).convert("RGB"), (40, 103))
    draw.line((40, 404, 999, 404), fill="#334150")

    examples = (("Três recursos", RESOURCES), ("Dois recursos", ("xp", "soul")), ("Um recurso", ("mana",)))
    for index, (text, resources) in enumerate(examples):
        y = 420 + index * 71
        draw.text((43, y + 16), text, font=label, fill="#dbe4f0")
        draw.rectangle((234, y, 963, y + 56), fill="#202b37")
        lane, _ = render_lanes(ui, resources)
        enlarged = lane.resize((lane.width * 4, lane.height * 4), NEAREST)
        sheet.paste(enlarged, (239, y + 4), enlarged)
    return sheet


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, nargs="?", help="Directory for preview.png and hud-native.png")
    parser.add_argument("--build-fill-frames", action="store_true", help="Rebuild the mana and soul fill textures")
    parser.add_argument("--vanilla", type=Path, default=PROJECT.parent / "Vanilla")
    args = parser.parse_args()
    if args.build_fill_frames:
        build_resource_fill_frames()
    if args.output is None:
        if not args.build_fill_frames:
            parser.error("Provide a preview output directory or --build-fill-frames")
        return
    args.output.mkdir(parents=True, exist_ok=True)
    ui = read_json(PACK / "ui/insight_progress_bars.json")
    hud = render_hud(ui, args.vanilla)
    hud.save(args.output / "hud-native.png")
    render_preview(ui, hud).save(args.output / "preview.png")


if __name__ == "__main__":
    main()
