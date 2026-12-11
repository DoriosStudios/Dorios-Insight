// Explicit vanilla rules: a state named "growth" does not imply the same crop lifecycle.
const CROPS = {
  wheat: ["growth", 7], carrots: ["growth", 7], potatoes: ["growth", 7],
  beetroot: ["growth", 7], nether_wart: ["age", 3], cocoa: ["age", 2],
  sweet_berry_bush: ["growth", 7],
  melon_stem: ["growth", 7, "stem"], pumpkin_stem: ["growth", 7, "stem"],
};

function line(key, args = [], color = "§f") {
  return [{ text: `\n${color}` }, { translate: `ui.dorios.insight.context.${key}`, with: args.some(value => typeof value === "object")
    ? { rawtext: args.map(value => typeof value === "object" ? value : { text: String(value) }) }
    : args.map(String) }, { text: "§r" }];
}

export function getBlockContextLines(block, settings) {
  if (!block?.typeId?.startsWith("minecraft:")) return [];
  const id = block.typeId.slice(10);
  const state = name => block.permutation.getState(name);
  const lines = [];
  try {
    const crop = CROPS[id];
    if (settings.cropGrowth !== false && crop) {
      const [key, max, kind] = crop;
      const value = state(key);
      if (Number.isInteger(value) && value >= 0 && value <= max) {
        if (value === max) lines.push(...line(kind === "stem" ? "stem_mature" : "crop_ready", [], "§a"));
        else {
          lines.push(...line("growth", [Math.floor(value * 100 / max)]));
          if (id === "sweet_berry_bush" && value >= 4) lines.push(...line("berries_available", [], "§e"));
        }
      }
    }
    if (settings.contextStates === false) return lines;
    const flag = (name, yes, no) => {
      const value = state(name);
      if (typeof value === "boolean") lines.push(...line(value ? yes : no, [], value ? "§a" : "§7"));
    };
    const amount = (name, key, min, max, transform = value => value) => {
      const value = state(name);
      if (Number.isInteger(value) && value >= min && value <= max) lines.push(...line(key, [transform(value)]));
    };
    if (id === "campfire" || id === "soul_campfire") {
      const extinguished = state("extinguished");
      if (typeof extinguished === "boolean") lines.push(...line(extinguished ? "extinguished" : "lit", [], extinguished ? "§7" : "§a"));
    } else if (/(^|_)candle(_cake)?$/.test(id) || /(^|_)copper_bulb$/.test(id)) {
      flag("lit", "lit", "unlit");
      if (id.endsWith("candle")) amount("candles", "candles", 0, 3, value => value + 1);
      if (id.endsWith("copper_bulb")) flag("powered_bit", "powered", "unpowered");
    } else if (["furnace", "blast_furnace", "smoker", "redstone_lamp", "lit_furnace", "lit_blast_furnace", "lit_smoker", "lit_redstone_lamp"].includes(id)) {
      lines.push(...line(id.startsWith("lit_") ? "lit" : "unlit"));
    } else if (id === "hopper") {
      const blocked = state("toggle_bit");
      if (typeof blocked === "boolean") lines.push(...line(blocked ? "blocked" : "enabled", [], blocked ? "§e" : "§a"));
    } else if (id === "lever") {
      flag("open_bit", "powered", "unpowered");
    } else if (id.endsWith("_button")) {
      flag("button_pressed_bit", "powered", "unpowered");
    } else if (id === "redstone_wire" || id.endsWith("pressure_plate")) {
      amount("redstone_signal", "signal", 0, 15);
    } else if (id === "chiseled_bookshelf") {
      amount("books_stored", "books", 0, 63, mask => {
        let count = 0;
        for (let bit = 0; bit < 6; bit++) count += (mask >> bit) & 1;
        return count;
      });
    } else if (id === "farmland") {
      amount("moisturized_amount", "moisture", 0, 7);
    } else if (id === "cake") {
      amount("bite_counter", "slices", 0, 6, value => 7 - value);
    } else if (id === "respawn_anchor") {
      amount("respawn_anchor_charge", "charges", 0, 4);
    } else if (id === "snow_layer") {
      amount("height", "layers", 0, 7, value => value + 1);
    } else if (id === "bee_nest" || id === "beehive") {
      const honey = state("honey_level");
      if (Number.isInteger(honey)) lines.push(...line(honey === 5 ? "honey_ready" : "honey", [honey], honey === 5 ? "§a" : "§f"));
    } else if (id === "composter") {
      const fill = state("composter_fill_level");
      if (Number.isInteger(fill)) lines.push(...line(fill === 8 ? "compost_ready" : fill === 7 ? "compost_processing" : "compost", [fill], fill === 8 ? "§a" : "§f"));
    } else if (id === "cauldron" || id === "lava_cauldron") {
      const fill = state("fill_level");
      // The water state also represents potions/dyed water; do not label it as pure water.
      if (Number.isInteger(fill)) lines.push(...line(fill === 0 ? "cauldron_empty" : "cauldron_fill", [fill]));
      if (fill > 0) {
        const liquid = id === "lava_cauldron" ? "lava" : state("cauldron_liquid");
        if (["water", "lava", "powder_snow"].includes(liquid)) {
          const content = liquid === "water"
            ? { rawtext: [{ translate: "tile.water.name" }, { text: " / " }, { translate: "entity.splash_potion.name" }] }
            : { translate: liquid === "lava" ? "tile.lava.name" : "tile.powder_snow.name" };
          lines.push(...line("contents", [content]));
        }
      }
    } else if (id === "powered_repeater" || id === "unpowered_repeater") {
      const delay = state("repeater_delay");
      if (Number.isInteger(delay)) lines.push(...line("repeater_delay", [delay + 1]));
    } else if (id === "powered_comparator" || id === "unpowered_comparator") {
      const subtract = state("output_subtract_bit");
      if (typeof subtract === "boolean") lines.push(...line(subtract ? "comparator_subtract" : "comparator_compare"));
    }
  } catch { /* A changing/unloaded block has no reliable context this frame. */ }
  return lines;
}
