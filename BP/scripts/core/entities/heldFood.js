import { getItemDisplayName } from "../format.js";

// Verified against the vanilla BP's breedable/ageable components. These animals
// share their breeding and growth foods and do not require taming first.
const FOODS = {
  "minecraft:cow": ["wheat"],
  "minecraft:mooshroom": ["wheat"],
  "minecraft:sheep": ["wheat"],
  "minecraft:goat": ["wheat"],
  "minecraft:pig": ["carrot", "beetroot", "potato"],
  "minecraft:chicken": ["wheat_seeds", "beetroot_seeds", "melon_seeds", "pumpkin_seeds", "pitcher_pod", "torchflower_seeds"],
  "minecraft:rabbit": ["golden_carrot", "carrot", "dandelion"],
  "minecraft:strider": ["warped_fungus"],
};

export function getHeldFoodLines(entity, viewer, settings = {}) {
  if (settings.foodCompatibility === false) return [];
  try {
    const foods = FOODS[entity?.typeId];
    if (!foods) return [];
    const item = viewer?.getComponent("minecraft:equippable")?.getEquipment("Mainhand");
    if (!item || !foods.some(food => item.typeId === "minecraft:" + food)) return [];
    const baby = entity.hasComponent("minecraft:is_baby");
    // Compatibility only: cooldown and readiness are not exposed by this check.
    return [
      { text: "\n§a" },
      { translate: "ui.dorios.insight.core.food." + (baby ? "growth" : "breeding"), with: { rawtext: [getItemDisplayName(item)] } },
      { text: "§r" },
    ];
  } catch {
    return [];
  }
}
