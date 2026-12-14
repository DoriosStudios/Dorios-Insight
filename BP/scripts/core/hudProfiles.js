import { DETAIL_GROUPS } from "./detailVisibility.js";
import { getCoreSettings, getDefaultCoreSettings, setCoreSettings, normalizeSettings } from "./globalPlayerInterval.js";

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
  const previous = data?.previous?.settings && typeof data.previous.settings === "object" &&
    !Array.isArray(data.previous.settings) ? data.previous : undefined;
  return { version: 1, slots, activeSlot: saved.length ? data.activeSlot : undefined, previous };
}

function writeProfiles(player, data) {
  try {
    player.setDynamicProperty(PROFILE_PROPERTY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function resolvedSettings(player, current, snapshot) {
  // Apply the same migration/clamping as the live settings. Retired fields must
  // not make an applied older profile appear different forever.
  return normalizeSettings({
    main: { ...current.main, ...snapshot.main },
    block: { ...current.block, ...snapshot.block },
    entity: { ...current.entity, ...snapshot.entity },
  }, player);
}

function matchesProfile(player, current, snapshot) {
  const expected = displaySettings(resolvedSettings(player, current, snapshot));
  return Object.entries(expected).every(([section, values]) =>
    Object.entries(values).every(([key, value]) => current[section][key] === value));
}

export function getHudProfileState(player) {
  const { slots, activeSlot, previous } = readProfiles(player);
  const current = getCoreSettings(player);
  // Keep the selected profile's identity when the user changes an option.
  let active = Number.isInteger(activeSlot) && slots[activeSlot] ? activeSlot : DEFAULT_HUD_PROFILE;
  if (activeSlot === undefined) {
    const matching = slots.findIndex(slot => slot && matchesProfile(player, current, slot.settings));
    if (matching >= 0) active = matching;
  }
  const baseline = active === DEFAULT_HUD_PROFILE ? getDefaultCoreSettings(player) : slots[active].settings;
  return { slots, active, modified: !matchesProfile(player, current, baseline), canRestore: Boolean(previous) };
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
  let next;
  if (index === DEFAULT_HUD_PROFILE) {
    next = displaySettings(getDefaultCoreSettings(player));
  } else {
    const slot = Number.isInteger(index) ? data.slots[index] : undefined;
    if (!slot) return false;
    next = displaySettings(slot.settings);
  }
  const current = getCoreSettings(player);
  // Applying an already active layout must not discard a useful undo snapshot.
  if (!matchesProfile(player, current, next)) {
    data.previous = { settings: displaySettings(current), activeSlot: data.activeSlot };
  }
  data.activeSlot = index;
  if (!writeProfiles(player, data)) return false;
  setCoreSettings(player, displaySettings(resolvedSettings(player, current, next)));
  return true;
}

export function restorePreviousHudProfile(player) {
  const data = readProfiles(player);
  if (!data.previous) return false;
  const previous = data.previous;
  data.previous = undefined;
  data.activeSlot = previous.activeSlot;
  if (!writeProfiles(player, data)) return false;
  setCoreSettings(player, displaySettings(previous.settings));
  return true;
}

// Explicit groups keep a section reset from changing unrelated HUD preferences.
const RESET_MAIN_FIELDS = {
  waila: ["panelStyleId", "fontScale", "wailaMobileLayout", "wailaPosition", "includeLiquidBlocks", ...DETAIL_GROUPS.map(group => group.key)],
  bars: ["progressBarContent", "progressBarStyle", "xpLocatorLayout", "soulGauge"],
  durability: ["mainhandStyle", "offhandStyle", "handColors", "mainhandDurability", "offhandDurability", "armorDurability", "durabilityMobileLayout", "durabilityWarning", "durabilityWarningThreshold", "durabilityWarningStyle"],
};

export function resetHudSection(player, section) {
  const fields = RESET_MAIN_FIELDS[section];
  if (!fields) return false;
  const current = getCoreSettings(player);
  const defaults = getDefaultCoreSettings(player);
  const main = { ...current.main };
  for (const key of fields) main[key] = defaults.main[key];
  const next = {
    main,
    block: section === "waila" ? defaults.block : current.block,
    entity: section === "waila" ? defaults.entity : current.entity,
  };
  if (matchesProfile(player, current, next)) return true;
  const data = readProfiles(player);
  data.previous = { settings: displaySettings(current), activeSlot: data.activeSlot };
  if (!writeProfiles(player, data)) return false;
  setCoreSettings(player, displaySettings(next));
  return true;
}
