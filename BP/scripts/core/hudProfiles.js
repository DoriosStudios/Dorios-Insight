import { getCoreSettings, getDefaultCoreSettings, setCoreSettings } from "./globalPlayerInterval.js";

const PROFILE_PROPERTY = "insight:hud_profiles";
const HUD_PROFILE_SLOTS = 3;
export const DEFAULT_HUD_PROFILE = "default";

function displaySettings(settings) {
  const { enabled, updateIntervalTicks, maxDistance, ...main } = settings.main ?? {};
  return { main, block: settings.block, entity: settings.entity };
}

function readProfiles(player) {
  let data;
  try {
    data = JSON.parse(player.getDynamicProperty(PROFILE_PROPERTY) ?? "null");
  } catch {
    // Invalid data is treated as an empty profile list.
  }
  const saved = data?.version === 1 && Array.isArray(data.slots) ? data.slots : [];
  const slots = Array.from({ length: HUD_PROFILE_SLOTS }, (_, index) => {
    const slot = saved[index];
    return typeof slot?.name === "string" && slot.settings &&
      typeof slot.settings === "object" && !Array.isArray(slot.settings) ? slot : null;
  });
  return { version: 1, slots, activeSlot: saved.length ? data.activeSlot : undefined };
}

function writeProfiles(player, data) {
  try {
    player.setDynamicProperty(PROFILE_PROPERTY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function matchesProfile(current, snapshot) {
  // Compare fields that were actually saved, including profiles made before new HUD options existed.
  const sections = Object.entries(displaySettings(snapshot))
    .flatMap(([section, values]) => Object.entries(values ?? {}).map(([key, value]) => [section, key, value]));
  return sections.length > 0 && sections.every(([section, key, value]) => current[section][key] === value);
}

export function getHudProfileState(player) {
  const { slots, activeSlot } = readProfiles(player);
  const current = getCoreSettings(player);
  let active;
  if (Number.isInteger(activeSlot) && slots[activeSlot] && matchesProfile(current, slots[activeSlot].settings)) {
    active = activeSlot;
  } else if (matchesProfile(current, getDefaultCoreSettings(player))) {
    active = DEFAULT_HUD_PROFILE;
  } else {
    const matching = slots.findIndex(slot => slot && matchesProfile(current, slot.settings));
    if (matching >= 0) active = matching;
  }
  return { slots, active };
}

export function saveHudProfile(player, index, name, rename = false) {
  const cleanName = String(name ?? "").replace(/[§\u0000-\u001F\u007F]/g, "").trim();
  const label = Array.from(cleanName).slice(0, 32).join("");
  if (!Number.isInteger(index) || index < 0 || index >= HUD_PROFILE_SLOTS || !label) return false;

  const data = readProfiles(player);
  const stored = data.slots[index];
  if (rename && !stored) return false;
  data.slots[index] = { name: label, settings: rename ? stored.settings : displaySettings(getCoreSettings(player)) };
  if (!rename) data.activeSlot = index;
  return writeProfiles(player, data);
}

export function applyHudProfile(player, index) {
  const data = readProfiles(player);
  if (index === DEFAULT_HUD_PROFILE) {
    setCoreSettings(player, displaySettings(getDefaultCoreSettings(player)));
    data.activeSlot = undefined;
  } else {
    const slot = Number.isInteger(index) ? data.slots[index] : undefined;
    if (!slot) return false;
    setCoreSettings(player, displaySettings(slot.settings));
    data.activeSlot = index;
  }
  writeProfiles(player, data);
  return true;
}
