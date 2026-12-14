import { getItemDisplayName } from "../format.js";

function category(id) {
  if (!id?.startsWith("minecraft:")) return;
  const name = id.slice(10);
  if (name === "elytra" || name.endsWith("_chestplate")) return "Chest";
  if (name.endsWith("_helmet")) return "Head";
  if (name.endsWith("_leggings")) return "Legs";
  if (name.endsWith("_boots")) return "Feet";
  if (name === "shield") return "Offhand";
  return name.match(/_(pickaxe|axe|hoe|shovel|sword)$/)?.[1];
}

function durability(item) {
  const data = item?.getComponent("minecraft:durability");
  if (!data || data.unbreakable || !Number.isFinite(data.damage) || !(data.maxDurability > 0)) return;
  return Math.max(0, data.maxDurability - data.damage);
}

export function compareEquipment(item, viewer) {
  try {
    const group = category(item.typeId);
    const gear = viewer.getComponent("minecraft:equippable");
    const held = gear?.getEquipment("Mainhand");
    const equipped = group && /^[A-Z]/.test(group) ? gear?.getEquipment(group) : held;
    if (!equipped || (group ? category(equipped.typeId) !== group : item.typeId !== equipped.typeId)) return [];
    const found = durability(item), worn = durability(equipped);
    if (found === undefined || worn === undefined) return [];
    const delta = found - worn;
    const color = delta > 0 ? "§a+" : delta < 0 ? "§c" : "§f";
    return [{ text: "\n§f" }, { translate: "ui.dorios.insight.core.compare.delta",
      with: { rawtext: [getItemDisplayName(equipped), { text: color + delta + "§r" }] } }];
  } catch { return []; }
}
