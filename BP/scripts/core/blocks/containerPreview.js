import { getItemDisplayName } from "../format.js";

const PREVIEW_DELAY_TICKS = 12;
const PREVIEW_REFRESH_TICKS = 30;
const PREVIEW_STACK_LIMIT = 3;

function getInventory(block, getContainerEntity) {
  try {
    const container = block.getComponent("minecraft:inventory")?.container;
    if (container) return container;
  } catch {
    // Custom blocks can keep their items in a paired entity instead.
  }
  const inventory = getContainerEntity()?.getComponent("minecraft:inventory");
  return inventory?.restrictToOwner ? undefined : inventory?.container;
}

function inspectContainer(block, getContainerEntity) {
  try {
    const container = getInventory(block, getContainerEntity);
    if (!container) return [];

    const items = [];
    const size = container.size;
    let occupiedSlots = 0;
    if (container.emptySlotsCount !== size) {
      for (let index = 0; index < size; index++) {
        const item = container.getItem(index);
        if (!item || item.hasTag("utilitycraft:ui_element")) continue;
        if (items.length < PREVIEW_STACK_LIMIT) items.push(item);
        occupiedSlots++;
      }
    }

    const lines = [{ text: "\n§f" }, { translate: "ui.dorios.insight.container.contents" }];
    const extra = occupiedSlots - items.length;
    if (extra > 0) {
      lines.push({ text: " §7" }, {
        translate: "ui.dorios.insight.container.more",
        with: [String(extra)],
      });
    }
    if (items.length === 0) {
      lines.push({ text: " §7" }, { translate: "ui.dorios.insight.container.empty" });
    }
    for (const item of items) {
      lines.push({ text: `\n§e${item.amount}× §f` }, getItemDisplayName(item));
    }
    lines.push({ text: "§r" });
    return lines;
  } catch {
    return [];
  }
}

export function getContainerPreviewLines(block, getContainerEntity, { cache, tick }) {
  // Ender chests use the viewer's private inventory.
  if (!block || block.typeId === "minecraft:ender_chest") {
    cache.key = undefined;
    return [];
  }

  const { x, y, z } = block.location;
  const key = `${block.dimension.id}/${block.typeId}/${x},${y},${z}`;
  if (cache.key !== key) {
    cache.key = key;
    cache.nextRefresh = tick + PREVIEW_DELAY_TICKS;
    cache.lines = [];
  }
  if (tick >= cache.nextRefresh) {
    cache.nextRefresh = tick + PREVIEW_REFRESH_TICKS;
    cache.lines = inspectContainer(block, getContainerEntity);
  }
  return cache.lines;
}
