import { getPreviewReplacement } from "../render/blockRender.js";

// Match material IDs across stacks, ignoring custom names and enchantments.
export function readMaterials(player, tracked, slots) {
  const bag = player.getComponent("minecraft:inventory")?.container;
  if (!bag) throw Error("Inventory unavailable");
  const replacement = getPreviewReplacement(player, bag);
  const materials = new Map();
  for (let slot = 0; slot < bag.size; slot++) {
    const item = slot === replacement?.slot ? replacement.item : bag.getItem(slot);
    if (!item || (tracked && !tracked.has(item.typeId))) continue;
    if (slots && slot !== replacement?.slot) slots[slot] = { id: item.typeId, amount: item.amount };
    const id = item.typeId;
    if (!materials.has(id)) materials.set(id, { count: 0 });
    materials.get(id).count += item.amount;
  }
  return materials;
}
