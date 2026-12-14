import { sendLatchedTitle } from "../titleBus.js";
import { getBlockPreviewExtraSlots } from "../render/blockRender.js";

import { formatInventoryCapacity } from "./compactFormats.js";

const CHANNEL = "insight_capacity:";
const SAMPLE_TICKS = 20;
const LOW_SPACE_SLOTS = 4;

export function clearInventoryCapacity(player) {
  sendLatchedTitle(player, CHANNEL, "");
}

export function readInventoryCapacity(player) {
  try {
    const container = player.getComponent("minecraft:inventory")?.container;
    const size = container?.size;
    const empty = container?.emptySlotsCount;
    if (!Number.isInteger(size) || size <= 0 || !Number.isInteger(empty) || empty < 0 || empty > size) return;
    const free = Math.min(size, empty + getBlockPreviewExtraSlots(player, container));
    return { size, free, used: size - free };
  } catch {
    return undefined;
  }
}

export function updateInventoryCapacity(player, state, mode, now, style = "used_max") {
  if (now < state.nextSample) return state.nextSample;
  state.nextSample = now + SAMPLE_TICKS;
  const capacity = readInventoryCapacity(player);
  const visible = capacity && (mode === "always" || (mode === "low" && capacity.free <= LOW_SPACE_SLOTS));
  if (!visible) {
    if (state.visible) clearInventoryCapacity(player);
    state.visible = false;
    return state.nextSample;
  }
  const { used, size, free } = capacity;
  sendLatchedTitle(player, CHANNEL, `${free === 0 ? "§c" : free <= LOW_SPACE_SLOTS ? "§e" : "§f"}${formatInventoryCapacity(capacity, style)}`);
  state.visible = true;
  return state.nextSample;
}
