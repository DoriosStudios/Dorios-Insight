import { sendLatchedTitle } from "../titleBus.js";
import { formatDurabilityWarning } from "./compactFormats.js";
import { readMaterials } from "./resourceTracker.js";

// Both crosshair channels keep their first routing byte (p/n or a/b).
// The second byte selects the size even when the player has no WAILA target.
export function crosshairText(text, scale = 1) {
  if (!text) return "";
  const index = Number.isFinite(scale) ? Math.max(0, Math.min(4, Math.round(scale * 4) - 2)) : 2;
  return text[0] + "ABCDE"[index] + text.slice(1);
}

// a = first line, b = below durability.
const HELD_CHANNEL = "insight_held:";
const heldVisible = new Set();

function updateHeldCount(player, settings, item, below) {
  let text = "";
  if (settings.enabled !== false && settings.heldCount && item) {
    try {
      const stack = item.amount;
      const style = settings.heldCountStyle;
      const total = style === "stack" ? stack :
        readMaterials(player, new Set([item.typeId])).get(item.typeId)?.count;
      if (total >= stack) {
        const value = style === "stack" ? stack : style === "total" ? total :
          style === "ratio" ? stack + " / " + total :
          style === "reserve" ? stack + " (+" + (total - stack) + ")" : stack + " (" + total + ")";
        text = (below ? "b" : "a") + "§7" + value;
      }
    } catch { /* Inventory unavailable during transitions. */ }
  }
  if (text) {
    heldVisible.add(player.id);
    sendLatchedTitle(player, HELD_CHANNEL, crosshairText(text, settings.fontScale));
  } else if (heldVisible.delete(player.id)) sendLatchedTitle(player, HELD_CHANNEL, "");
}

const CHANNEL = "insight_warning:";
const visiblePlayers = new Set();
export function clearDurabilityWarnings(playerId) { visiblePlayers.delete(playerId); heldVisible.delete(playerId); }
export function updateDurabilityWarnings(player, settings, equippable) {
  let payload = "";
  let item;
  if (settings.enabled !== false && (settings.durabilityWarning || settings.heldCount)) {
    try {
      item = equippable?.getEquipment("Mainhand");
      const durability = settings.durabilityWarning ? item?.getComponent("minecraft:durability") : undefined;
      const max = durability?.maxDurability;
      const damage = durability?.damage;
      if (!durability?.unbreakable && Number.isFinite(max) && max > 0 && Number.isFinite(damage)) {
        const remaining = Math.max(0, max - damage);
        const percent = remaining * 100 / max;
        const threshold = Math.min(50, Math.max(1, Number(settings.durabilityWarningThreshold) || 10));
        payload = formatDurabilityWarning({ percent, remaining, max }, settings.durabilityWarningStyle);
        if (percent > threshold) payload = payload.replace("§e", "§f");
      }
    } catch { /* Clear stale values when the equipment is unavailable. */ }
  }
  updateHeldCount(player, settings, item, Boolean(payload));
  if (payload) {
    visiblePlayers.add(player.id);
    sendLatchedTitle(player, CHANNEL, crosshairText(payload, settings.fontScale));
  } else if (visiblePlayers.delete(player.id)) sendLatchedTitle(player, CHANNEL, "");
}
