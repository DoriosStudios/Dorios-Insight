import { readMaterials } from "./resourceTracker.js";
import { getItemDisplayName } from "../format.js";
import { sendLatchedPair, sendLatchedTitle } from "../titleBus.js";

export const PICKUP_LIMITS = [5, 5, 4, 3, 2];
const PICKUPS = "insight_pickups:";
const PICKUP_TIME = PICKUPS + "t";
const PICKUP_LIFETIME = 80;
const FOOD = "insight_food:";

// Keep a short-lived baseline for builds where the after-event has no readable
// stacks. Only count confirmed pickups and never credit more than was on the ground.
export function preparePickup(player, state, itemEntity, tick) {
  try {
    const item = itemEntity.getComponent("minecraft:item")?.itemStack;
    if (!item?.typeId) return;
    if (state.pendingPickup?.tick !== tick) {
      const slots = [];
      state.pendingPickup = { tick, slots, before: readMaterials(player, undefined, slots), candidates: new Map() };
    }
    const { candidates } = state.pendingPickup;
    const entry = candidates.get(item.typeId) ?? { name: getItemDisplayName(item), amount: 0 };
    entry.amount += item.amount;
    candidates.set(item.typeId, entry);
  } catch { /* The after-event normally supplies the stacks directly. */ }
}

function appendPickup(state, id, name, amount, tick, slot) {
  // Exclude later confirmed pickups from an earlier pending inventory delta.
  const retry = state.pickupRetry;
  if (retry?.candidates.has(id)) {
    retry.before.set(id, { count: (retry.before.get(id)?.count ?? 0) + amount });
  }
  const batches = state.pickups ??= [];
  const key = JSON.stringify([id, name]);
  const last = batches[batches.length - 1];
  if (last?.tick === tick && last.key === key) {
    last.count += amount;
    last.slot ??= slot;
  } else batches.push({ id, key, name, count: amount, tick, slot });
  if (slot == null) state.nextIconCheck ??= tick + 1;
  if (last && last.tick > tick) batches.sort((a, b) => a.tick - b.tick);
  if (batches.length > 256) batches.shift();
  state.pickupDirty = true;
}

export function recordPickup(state, items, tick, received) {
  // Read by index, without depending on the native object's iterator.
  const single = typeof items?.typeId === "string";
  const length = single ? 1 : Number.isSafeInteger(items?.length) ? items.length : 0;
  let recorded = false;
  for (let i = 0; i < length; i++) {
    try {
      const item = single ? items : items[i];
      if (!item?.typeId || !Number.isInteger(item.amount) || item.amount <= 0) continue;
      appendPickup(state, item.typeId, getItemDisplayName(item), item.amount, tick, received?.get(item.typeId));
      recorded = true;
    } catch { /* A removed stack must not discard other items in this batch. */ }
  }
  return recorded;
}

export function finishPickup(player, state, event, tick) {
  const pending = state.pendingPickup;
  state.pendingPickup = undefined;
  const { received, after } = pickupSnapshot(player, pending);
  try {
    if (recordPickup(state, event.items ?? event.itemStack, tick, received)) return;
  } catch { /* Fall back to the verified inventory gain below. */ }
  if (!pending || tick - pending.tick > 1) return;
  // Some builds emit the after-event before the stack is visible in
  // the inventory. Retry only unresolved types, once, on the next tick.
  const unresolved = collectGains(state, pending, after, received, tick);
  if (!unresolved.size) return;
  const first = !state.pickupRetry;
  const retry = state.pickupRetry ??= { tick, candidates: new Map(), before: new Map(), slots: pending.slots };
  for (const [id, entry] of unresolved) {
    const previous = retry.candidates.get(id);
    if (!previous) retry.before.set(id, pending.before.get(id));
    retry.candidates.set(id, { ...entry, amount: entry.amount + (previous?.amount ?? 0) });
  }
  return first;
}

function pickupSnapshot(player, pending) {
  // Reuse the inventory pass needed for partial pickups. Prefer a slot
  // that gained items and never borrow a slot from the block renderer.
  const slots = [];
  const received = new Map();
  let after;
  try {
    after = readMaterials(player, undefined, slots);
    for (let index = 0; index < slots.length; index++) {
      const stack = slots[index];
      if (!stack) continue;
      const old = pending?.slots[index];
      if (!received.has(stack.id) || old?.id !== stack.id || old.amount < stack.amount)
        received.set(stack.id, index);
    }
  } catch { /* A direct event still has a name and quantity. */ }
  return { received, after };
}

function collectGains(state, pending, after, received, tick) {
  const unresolved = new Map();
  for (const [id, entry] of pending.candidates) {
    const gain = (after?.get(id)?.count ?? 0) - (pending.before.get(id)?.count ?? 0);
    if (gain > 0) appendPickup(state, id, entry.name, Math.min(entry.amount, gain), tick, received.get(id));
    else unresolved.set(id, entry);
  }
  return unresolved;
}

export function retryPickup(player, state) {
  const pending = state.pickupRetry;
  state.pickupRetry = undefined;
  if (!pending) return;
  const { after, received } = pickupSnapshot(player, pending);
  collectGains(state, pending, after, received, pending.tick);
}

export function updatePickups(player, state, now, scale = 1) {
  const batches = state.pickups;
  if (!batches?.length) return;
  // The event can supply a complete stack before a slot exists. Resolve
  // only its icon on the following tick, without replaying the pickup.
  if (state.nextIconCheck !== undefined && now >= state.nextIconCheck) {
    state.nextIconCheck = undefined;
    const { received } = pickupSnapshot(player);
    // Match equipment by type only when the inventory still lacks that item.
    try {
      const selected = player.selectedSlotIndex;
      const held = player.getComponent("minecraft:equippable")?.getEquipment("Mainhand");
      if (held?.typeId && !received.has(held.typeId) &&
          Number.isInteger(selected) && selected >= 0 && selected < 9) {
        received.set(held.typeId, selected);
      }
    } catch { /* Keep the inventory result if equipment is unavailable. */ }
    for (const batch of batches) {
      if (batch.slot != null) continue;
      if (batch.tick === now) state.nextIconCheck = now + 1;
      else if (received.has(batch.id)) {
        batch.slot = received.get(batch.id);
        state.pickupDirty = true;
      }
    }
  }
  if (state.pickupDirty || state.pickupScale !== scale || batches[0].tick + PICKUP_LIFETIME <= now) {
    state.pickupScale = scale;
    state.pickupDirty = false;
    while (batches.length && batches[0].tick + PICKUP_LIFETIME <= now) batches.shift();
    refreshPickupRows(player, state, batches, scale);
  }
  if (!batches.length) {
    sendLatchedTitle(player, PICKUP_TIME, "");
    return;
  }

  // Send one clock for all visible rows. Each age follows the latest pickup
  // of that item, even when grouping changes the count or moves the row.
  const ages = state.pickupTicks.map((tick, i) =>
    "ABCDE"[i] + String(now - tick).padStart(2, "0")).join("");
  sendLatchedTitle(player, PICKUP_TIME, ages);
  return Math.min(state.nextIconCheck === undefined ? 2 : 1, batches[0].tick + PICKUP_LIFETIME - now);
}

function refreshPickupRows(player, state, batches, scale) {
  const totals = new Map();
  for (const { key, name, count, slot, tick } of batches) {
    const amount = (totals.get(key)?.amount ?? 0) + count;
    totals.delete(key);
    totals.set(key, { name, amount, slot, tick });
  }
  // The title is ready to display, even if the client misses the subtitle.
  // The optional subtitle carries only the font letter and inventory slot.
  const size = Number.isFinite(scale) ? Math.max(0, Math.min(4, Math.round(scale * 4) - 2)) : 2;
  const rows = [...totals.values()].reverse().slice(0, PICKUP_LIMITS[size]);
  const font = "ABCDE"[size];
  for (let i = 0; i < Math.max(rows.length, state.pickupRows ?? 0); i++) {
    const row = rows[i];
    const channel = PICKUPS + i;
    const text = row ? { rawtext: [row.name, { text: "\n§7x" + row.amount + "§r" }] } : "";
    const meta = row ? font + String(row.slot ?? 99).padStart(2, "0") : "";
    sendLatchedPair(player, channel, text, channel + meta);
  }
  state.pickupTicks = rows.map(row => row.tick);
  state.pickupRows = rows.length;
}

// Local vanilla behavior_pack/items data, keyed by current item identifiers.
// Only fill fields that the live food component cannot provide.
const FOOD_MODIFIERS = { poor: 0.1, low: 0.3, normal: 0.6, good: 0.8, supernatural: 1.2 };
const VANILLA_FOODS = new Map();
for (const [tier, nutrition, ids] of [
  ["poor", 1, "dried_kelp pufferfish tropical_fish"],
  ["poor", 2, "cod cookie salmon"],
  ["poor", 4, "rotten_flesh"],
  ["poor", 6, "honey_bottle"],
  ["low", 1, "potato"],
  ["low", 2, "chicken glow_berries melon_slice mutton poisonous_potato sweet_berries"],
  ["low", 3, "beef porkchop rabbit"],
  ["low", 4, "apple chorus_fruit"],
  ["low", 8, "pumpkin_pie"],
  ["normal", 1, "beetroot"],
  ["normal", 3, "carrot"],
  ["normal", 5, "baked_potato bread cooked_cod cooked_rabbit"],
  ["normal", 6, "beetroot_soup cooked_chicken mushroom_stew suspicious_stew"],
  ["normal", 10, "rabbit_stew"],
  ["good", 2, "spider_eye"],
  ["good", 6, "cooked_mutton cooked_salmon"],
  ["good", 8, "cooked_beef cooked_porkchop"],
  ["supernatural", 4, "golden_apple enchanted_golden_apple"],
  ["supernatural", 6, "golden_carrot"],
]) {
  const data = { nutrition, saturationModifier: FOOD_MODIFIERS[tier] };
  for (const id of ids.split(" ")) VANILLA_FOODS.set("minecraft:" + id, data);
}

function readFood(item) {
  if (!item) return;
  const vanilla = VANILLA_FOODS.get(item.typeId);
  let component;
  try { component = item.getComponent("minecraft:food"); } catch { return vanilla; }
  if (!component) return vanilla;
  let nutrition, modifier;
  try { nutrition = component.nutrition; } catch { /* Try vanilla below. */ }
  try { modifier = component.saturationModifier; } catch { /* Nutrition remains usable. */ }
  if (typeof modifier === "string") modifier = FOOD_MODIFIERS[modifier];
  return {
    nutrition: Number.isFinite(nutrition) ? nutrition : vanilla?.nutrition,
    saturationModifier: Number.isFinite(modifier) ? modifier : vanilla?.saturationModifier,
  };
}

export function foodValues(food, hunger, saturation) {
  const nutrition = food?.nutrition;
  const modifier = food?.saturationModifier;
  if (!Number.isFinite(nutrition) || nutrition < 0 ||
      !Number.isFinite(hunger) || hunger < 0 || hunger > 20) return;
  const gain = Math.min(nutrition, 20 - hunger);
  if (!Number.isFinite(modifier) || modifier < 0 ||
      !Number.isFinite(saturation) || saturation < 0 || saturation > 20) return [gain, 0];
  const available = nutrition * modifier * 2;
  return [gain, Math.min(available, Math.max(0, hunger + gain - saturation))];
}

// One marker per newly filled half-icon. Round each endpoint independently,
// as in playerVitals, so we never flash the half that is already filled.
function previewPoints(prefix, current, gain) {
  let points = "";
  for (let i = Math.ceil(current); i < Math.ceil(current + gain); i++) {
    points += prefix + String(i).padStart(2, "0");
  }
  return points;
}

export function updateFood(player, state, enabled) {
  let preview = "";
  if (enabled) {
    try {
      const item = player.getComponent("minecraft:equippable")?.getEquipment("Mainhand");
      const food = readFood(item);
      if (food) {
        const hunger = player.getComponent("minecraft:player.hunger")?.currentValue;
        let saturation;
        try { saturation = player.getComponent("minecraft:player.saturation")?.currentValue; }
        catch { /* Missing saturation should never suppress hunger. */ }
        const gains = foodValues(food, hunger, saturation);
        if (gains) {
          let hungry;
          try { hungry = player.getEffect?.("minecraft:hunger"); }
          catch { /* Use the ordinary food sprite if effects are unavailable. */ }
          preview = previewPoints(hungry ? "p" : "h", hunger, gains[0]);
          if (gains[1] > 0) preview += previewPoints("s", saturation, gains[1]);
        }
      }
    } catch { /* A removed item must also clear the previous preview. */ }
  }
  if (preview || state.foodVisible) sendLatchedTitle(player, FOOD, preview);
  state.foodVisible = Boolean(preview);
}

export function clearSurvival(player, state) {
  for (let i = 0; i < (state?.pickupRows ?? 0); i++) sendLatchedPair(player, PICKUPS + i, "", PICKUPS + i);
  if (state?.pickupRows) sendLatchedTitle(player, PICKUP_TIME, "");
  if (state?.foodVisible) sendLatchedTitle(player, FOOD, "");
}
