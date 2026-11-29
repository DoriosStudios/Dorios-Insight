import { getItemDisplayName } from "../format.js";
import { readEntityComponent } from "./components.js";

function getMountEquipment(entity) {
  const inventory = readEntityComponent(entity, "minecraft:inventory");
  const equipment = [];

  try {
    // Equine inventories reserve the first two slots for equipment and
    // store any cargo after them.
    if (inventory?.containerType.toLowerCase() === "horse") {
      const container = inventory.container;
      for (let slot = 0; slot < Math.min(2, container.size); slot++) {
        const item = container.getItem(slot);
        if (item) equipment.push(item);
      }
    }
  } catch {
    // Some mounts only expose the saddle marker.
  }

  const saddled = Boolean(readEntityComponent(entity, "minecraft:is_saddled"));
  const names = equipment.map(getItemDisplayName);
  if (saddled && !equipment.some((item) => item.typeId === "minecraft:saddle")) {
    names.unshift({ translate: "item.saddle.name" });
  }
  return names;
}

export function renderMountDetails(entity, movement) {
  try {
    if (!readEntityComponent(entity, "minecraft:rideable")?.getFamilyTypes().includes("player")) return [];
  } catch {
    return [];
  }

  const lines = [];
  if (Number.isFinite(movement)) {
    lines.push(
      { text: "\n§f" },
      { translate: "ui.dorios.insight.mount.speed" },
      { text: ` §e${movement.toFixed(3)}§r` },
    );
  }

  if (readEntityComponent(entity, "minecraft:can_power_jump")) {
    lines.push({ text: "\n§f" }, { translate: "ui.dorios.insight.mount.power_jump" });
  }

  const equipment = getMountEquipment(entity);
  if (equipment.length) {
    lines.push({ text: "\n§f" }, { translate: "ui.dorios.insight.mount.equipment" }, { text: " §e" });
    equipment.forEach((name, index) => {
      if (index > 0) lines.push({ text: ", " });
      lines.push(name);
    });
    lines.push({ text: "§r" });
  }
  return lines;
}
