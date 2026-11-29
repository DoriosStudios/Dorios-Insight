import { world } from "@minecraft/server";
import { getItemDisplayName } from "../format.js";
import { readEntityComponent, readField } from "./components.js";

const OWNER_NAME_CACHE_LIMIT = 512;
const TAME_ITEMS_PER_LINE = 2;
const EXPANDED_TAME_ITEM_LIMIT = 6;
const ownerNames = new Map();

/** Records player names for owners who disconnect while the world is running. */
export function rememberTamedOwnerName(player) {
  if (!player || readField(player, "isValid") === false) return undefined;
  const id = readField(player, "id");
  const rawName = readField(player, "name");
  if (!id || typeof rawName !== "string") return undefined;
  const name = rawName.replace(/[\r\n§]/g, "").trim();
  if (!name) return undefined;

  if (ownerNames.get(id) === name) return name;
  ownerNames.delete(id);
  ownerNames.set(id, name);
  if (ownerNames.size > OWNER_NAME_CACHE_LIMIT) {
    ownerNames.delete(ownerNames.keys().next().value);
  }
  return name;
}

function resolveOwnerName(owner, ownerId) {
  const name = rememberTamedOwnerName(owner);
  if (name) return name;
  if (!ownerId) return undefined;
  try {
    const owner = world.getEntity(ownerId);
    if (owner?.typeId === "minecraft:player") return rememberTamedOwnerName(owner);
  } catch {
    // The owner may be offline.
  }
  return ownerNames.get(ownerId);
}

export function collectEntityTaming(entity, includeDetails = true, viewerId) {
  if (!entity || entity.isValid === false || entity.typeId === "minecraft:player") return undefined;

  // Domesticating an entity can remove its tameable component. The marker
  // carries the current state and may also carry the owner in newer runtimes.
  const marker = readEntityComponent(entity, "minecraft:is_tamed");
  const tameable = readEntityComponent(entity, "minecraft:tameable");
  const mount = readEntityComponent(entity, "minecraft:tamemount");
  if (!marker && !tameable && !mount) return undefined;

  const components = [marker, tameable, mount];
  const owner = includeDetails
    ? components.map((component) => readField(component, "tamedToPlayer")).find(Boolean)
    : undefined;
  const ownerId = readField(owner, "id") ??
    components.map((component) => readField(component, "tamedToPlayerId")).find(Boolean);
  const tamed = Boolean(marker || ownerId) ||
    readField(tameable, "isTamed") === true ||
    readField(mount, "isTamed") === true ||
    readField(mount, "isTamedToPlayer") === true;
  const ownedByViewer = Boolean(viewerId && ownerId === viewerId);
  const ownerName = tamed && includeDetails && !ownedByViewer
    ? resolveOwnerName(owner, ownerId)
    : undefined;
  const items = !tamed && includeDetails ? readField(tameable, "getTameItems") : undefined;
  const tameItems = Array.isArray(items) ? items : [];
  return { tamed, ownedByViewer, ownerName, tameItems, tameByRiding: !tamed && Boolean(mount) };
}

export function renderEntityTaming(data, expanded) {
  const state = data.ownedByViewer ? "your_pet" : data.tamed ? "tamed" : "untamed";
  const lines = [{ text: "\n§f" }, { translate: `ui.dorios.insight.taming.${state}` }];

  if (data.tamed && !data.ownedByViewer) {
    lines.push(
      { text: "\n§f" },
      { translate: "ui.dorios.insight.taming.owner" },
      { text: " §e" },
      data.ownerName ? { text: data.ownerName } : { translate: "ui.dorios.insight.taming.owner_unavailable" },
      { text: "§r" },
    );
  }

  if (data.tameItems.length) {
    lines.push({ text: "\n§f" }, { translate: "ui.dorios.insight.taming.items" }, { text: " §e" });
    const limit = expanded ? EXPANDED_TAME_ITEM_LIMIT : TAME_ITEMS_PER_LINE;
    data.tameItems.slice(0, limit).forEach((item, index) => {
      if (index > 0) lines.push({ text: index % TAME_ITEMS_PER_LINE === 0 ? "\n§e" : ", " });
      lines.push(getItemDisplayName(item));
    });
    const extra = data.tameItems.length - limit;
    if (extra > 0) lines.push({ text: ` §7+${extra}` });
    lines.push({ text: "§r" });
  } else if (data.tameByRiding) {
    lines.push({ text: "\n§f" }, { translate: "ui.dorios.insight.taming.ride" });
  }

  return lines;
}
