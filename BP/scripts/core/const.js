import { normalizeDetailModes } from "./detailVisibility.js";
export const HAND_STYLES = ["inline", "split", "current", "both", "percent", "side"];
export const INVENTORY_CORNERS = ["bottom_right", "bottom_left", "top_right", "top_left"];
export const INVENTORY_MODES = ["off", "always", "sneak"];
export const CHANNEL_INVENTORY = "insight_bag:";

export function inventoryLayout(main) {
  return (main.inventoryOrientation === "vertical" ? "v_" : "") + main.inventoryCorner;
}

export const EFFECT_STYLES = ["compact", "full", "minimal"];
export const HELD_STYLES = ["both", "ratio", "total", "stack", "reserve"];
export const CHANNEL_WAILA = "insight_waila:";
export const CHANNEL_ENTITY_WAILA = CHANNEL_WAILA;
export const CHANNEL_BLOCK_WAILA = CHANNEL_WAILA;
export const CHANNEL_DEFAULT_WAILA = CHANNEL_WAILA;
export const CHANNEL_HUD = "insight_hud:";
export const CHANNEL_STATSCORE_ACTIVITY = "ds:insight:statscore:";
export const CHANNEL_EFFECTS = "ds:insight:effects:v1:";
export const CHANNEL_DEPOSIT = "ds:insight:deposit:v1:";
export const CHANNEL_ACTIONBAR_SECONDARY = "ds:insight:actionbar_secondary:";

export const CORE_SETTINGS_DYNAMIC_PROPERTY = "insight:core_settings";

// The index is the one-digit position code in the WAILA title header.
export const WAILA_POSITIONS = [
  { id: "top_middle", label: "Top Center" },
  { id: "top_left", label: "Top Left" },
  { id: "top_right", label: "Top Right" },
  { id: "left_middle", label: "Middle Left" },
  { id: "right_middle", label: "Middle Right" },
  { id: "bottom_left", label: "Bottom Left" },
  { id: "bottom_middle", label: "Bottom Center" },
  { id: "bottom_right", label: "Bottom Right" },
];

export function getWailaPositionIndex(id) {
  return Math.max(0, WAILA_POSITIONS.findIndex((position) => position.id === id));
}

export const ARMOR_OVERFLOW_STYLES = [
  { id: "rows", label: "Extra Rows" },
  { id: "cards", label: "Card Stack" },
  { id: "tiers", label: "Tier Icons" },
];

export const PROGRESS_BARS = ["xp", "mana", "souls", "insanity"];
export const MAX_PROGRESS_BARS = 3;

// Canonical IDs keep existing settings, profiles and integration defaults readable.
export function isProgressBarContent(value) {
  if (value === "vanilla") return true;
  if (typeof value !== "string") return false;
  const bars = value.split("_");
  return bars.length <= MAX_PROGRESS_BARS && PROGRESS_BARS.filter(bar => bars.includes(bar)).join("_") === value && value !== "";
}

export const STAT_DISPLAY_STYLES = [
  { id: "glyphs", label: "Only Icons" },
  { id: "text", label: "Only Text" },
  { id: "both", label: "Both" },
];

export const WAILA_HEALTH_BAR_STYLES = [
  { id: "compact", label: "Compact" },
  { id: "rows", label: "Extra Rows" },
];

export const WAILA_ARMOR_BAR_STYLES = [
  { id: "compact", label: "Compact" },
  ...ARMOR_OVERFLOW_STYLES.filter(({ id }) => id !== "cards"),
];

/**
 * @typedef {object} MainSettings
 * @property {boolean} enabled
 * @property {number} updateIntervalTicks
 * @property {"always"|"sneaking"|"hidden"} detailBlockContext
 * @property {"always"|"sneaking"|"hidden"} detailBlockTechnical
 * @property {"always"|"sneaking"|"hidden"} detailMachines
 * @property {"always"|"sneaking"|"hidden"} detailEntityStats
 * @property {"always"|"sneaking"|"hidden"} detailEntityTechnical
 * @property {boolean} includeLiquidBlocks
 * @property {number} maxDistance
 * @property {number} panelStyleId
 * @property {number} fontScale
 * @property {boolean} mainhandDurability
 * @property {boolean} offhandDurability
 * @property {"vanilla"|"cards"} heartHudStyle
 * @property {boolean} armorOverflow
 * @property {"rows"|"cards"|"tiers"} armorOverflowStyle
 * @property {boolean} soulGauge
 * @property {boolean} saturationHud
 * @property {"overlay"|"value"} saturationDisplayStyle
 * @property {"vanilla"|"left"|"right"|"stacked"} xpLocatorLayout
 * @property {string} progressBarContent
 * @property {"icons"|"plain"} progressBarStyle
 * @property {boolean} armorDurability
 * @property {string} mainhandStyle
 * @property {string} offhandStyle
 * @property {boolean} handColors
 * @property {"compact"|"full"|"minimal"} effectStyle
 * @property {boolean} pickupHud
 * @property {boolean} foodPreview
 * @property {boolean} heldCount
 * @property {string} heldCountStyle
 * @property {boolean} durabilityWarning
 * @property {"horizontal"|"vertical"} inventoryOrientation
 * @property {"off"|"always"|"sneak"} inventoryGrid
 * @property {"bottom_right"|"bottom_left"|"top_right"|"top_left"} inventoryCorner
 * @property {"off"|"always"|"low"} inventoryCapacity
 * @property {number} durabilityWarningThreshold
 * @property {boolean} wailaMobileLayout
 * @property {string} wailaPosition
 * @property {boolean} biomeNotice
 * @property {boolean} secondaryActionbar
 * @property {"bottom"|"waila"} secondaryActionbarAnchor
 * @property {boolean} durabilityMobileLayout
 */

/**
 * @typedef {object} BlockSettings
 * @property {boolean} energyContainers
 * @property {boolean} fluidContainers
 * @property {boolean} gasContainers
 * @property {boolean} overclockLevel
 * @property {boolean} machineStatus
 * @property {boolean} containerPreview
 * @property {boolean} heldTool
 * @property {boolean} cropGrowth
 * @property {boolean} contextStates
 * @property {boolean} blockRender
 * @property {boolean} lockBlockRenderSlot
 * @property {boolean} preferredTool
 * @property {"text"|"icon"} preferredToolDisplayStyle
 * @property {boolean} toolTier
 * @property {boolean} location
 * @property {boolean} identifier
 * @property {boolean} blockTags
 * @property {boolean} states
 * @property {boolean} separators
 */

/**
 * @typedef {object} EntitySettings
 * @property {boolean} entityRender
 * @property {boolean} health
 * @property {number} maxHeartDisplayHealth
 * @property {boolean} effectHearts
 * @property {boolean} tamingInfo
 * @property {boolean} compareEquipment
 * @property {boolean} foodCompatibility
 * @property {boolean} mountDetails
 * @property {boolean} tamedHearts
 * @property {boolean} absorption
 * @property {boolean} hunger
 * @property {boolean} saturation
 * @property {boolean} armor
 * @property {boolean} soulGauge
 * @property {string} healthBarStyle
 * @property {string} armorBarStyle
 * @property {"glyphs"|"text"|"both"} soulDisplayStyle
 * @property {boolean} air
 * @property {boolean} attackDamage
 * @property {boolean} movementSpeed
 * @property {boolean} effects
 * @property {number} maxVisibleEffects
 * @property {boolean} hostile
 * @property {boolean} specialInfo
 * @property {boolean} identifier
 * @property {boolean} typeFamilies
 * @property {boolean} tags
 * @property {boolean} properties
 * @property {boolean} separators
 * @property {"glyphs"|"text"|"both"} healthDisplayStyle
 * @property {"glyphs"|"text"|"both"} hungerDisplayStyle
 * @property {"glyphs"|"text"|"both"} armorAirDisplayStyle
 * @property {"glyphs"|"text"|"both"|"duration"} effectsDisplayStyle
 * @property {"glyphs"|"text"|"both"} attributesDisplayStyle
 */

/**
 * @typedef {object} CoreSettings
 * @property {MainSettings} main
 * @property {BlockSettings} block
 * @property {EntitySettings} entity
 */

/** @type {CoreSettings} */
export const DEFAULT_CORE_SETTINGS = {
  main: {
    ...normalizeDetailModes(),
    enabled: true,
    updateIntervalTicks: 6,
    maxDistance: 8,
    includeLiquidBlocks: true,
    panelStyleId: 0,
    fontScale: 1,
    mainhandDurability: true,
    offhandDurability: true,
    armorDurability: true,
    mainhandStyle: "inline",
    offhandStyle: "inline",
    handColors: false,
    effectStyle: EFFECT_STYLES[0],
    pickupHud: false,
    foodPreview: false,
    heldCount: false,
    heldCountStyle: HELD_STYLES[0],
    durabilityWarning: false,
    inventoryGrid: "off",
    inventoryOrientation: "horizontal",
    inventoryCorner: "bottom_right",
    inventoryCapacity: "off",
    inventoryCapacityStyle: "used_max",
    durabilityWarningStyle: "percent",
    durabilityWarningThreshold: 10,
    armorOverflow: false,
    heartHudStyle: "vanilla",
    armorOverflowStyle: "rows",
    soulGauge: true,
    saturationHud: true,
    saturationDisplayStyle: "overlay",
    xpLocatorLayout: "stacked",
    progressBarContent: "vanilla",
    progressBarStyle: "icons",
    wailaMobileLayout: false,
    wailaPosition: WAILA_POSITIONS[0].id,
    durabilityMobileLayout: false,
    biomeNotice: false,
    secondaryActionbar: true,
    secondaryActionbarAnchor: "waila",
  },
  block: {
    energyContainers: true,
    fluidContainers: false,
    gasContainers: false,
    overclockLevel: false,
    machineStatus: true,
    containerPreview: false,
    heldTool: true,
    cropGrowth: true,
    contextStates: true,
    blockRender: true,
    lockBlockRenderSlot: false,
    preferredTool: true,
    preferredToolDisplayStyle: "icon",
    toolTier: false,
    location: false,
    identifier: false,
    blockTags: false,
    states: false,
    separators: false,
  },
  entity: {
    entityRender: true,
    health: true,
    maxHeartDisplayHealth: 40,
    effectHearts: true,
    tamingInfo: true,
    compareEquipment: false,
    foodCompatibility: true,
    mountDetails: true,
    tamedHearts: true,
    absorption: true,
    hunger: true,
    saturation: true,
    armor: true,
    soulGauge: true,
    healthBarStyle: "compact",
    armorBarStyle: "compact",
    soulDisplayStyle: "glyphs",
    air: true,
    attackDamage: false,
    movementSpeed: false,
    effects: true,
    maxVisibleEffects: 8,
    hostile: false,
    specialInfo: false,
    identifier: false,
    typeFamilies: false,
    tags: false,
    properties: false,
    separators: false,
    healthDisplayStyle: "glyphs",
    hungerDisplayStyle: "glyphs",
    armorAirDisplayStyle: "glyphs",
    effectsDisplayStyle: "duration",
    attributesDisplayStyle: "both",
  },
};

export const CORE_LIMITS = {
  minUpdateIntervalTicks: 1,
  maxUpdateIntervalTicks: 40,
  minMaxDistance: 1,
  maxMaxDistance: 32,
  minPanelStyleId: 0,
  maxPanelStyleId: 21,
  minFontScale: 0.5,
  maxFontScale: 1.5,
  minHeartDisplayHealth: 20,
  maxHeartDisplayHealth: 200,
  minVisibleEffects: 1,
  maxVisibleEffects: 10,
};

export const WAILA_STYLE_TEXTURE_FIELD_LENGTH = 40;
export const WAILA_FONT_SCALE_FIELD_LENGTH = 12;
export const WAILA_META_FIELD_LENGTH = 64;
export const WAILA_SOURCE_FIELD_LENGTH = 64;
export const WAILA_TOOL_TEXTURE_FIELD_LENGTH = 40;

export const WAILA_FONT_SCALE_OPTIONS = [
  {
    label: "Extra Small",
    scale: 0.5,
  },
  {
    label: "Small",
    scale: 0.75,
  },
  {
    label: "Normal",
    scale: 1,
  },
  {
    label: "Large",
    scale: 1.25,
  },
  {
    label: "Extra Large",
    scale: 1.5,
  },
];

export const PANEL_STYLES = [
  { id: 0, label: "Default", accent: "§9", texture: "textures/insight/style_default" },
  { id: 1, label: "Dark", accent: "§0", texture: "textures/insight/style_dark" },
  { id: 2, label: "Copper", accent: "§n", texture: "textures/insight/style_copper" },
  { id: 3, label: "Magenta", accent: "§d", texture: "textures/insight/style_magenta" },
  { id: 4, label: "Cyan", accent: "§3", texture: "textures/insight/style_cyan" },
  { id: 5, label: "Blood", accent: "§4", texture: "textures/insight/style_blood" },
  { id: 6, label: "Ascane", accent: "§u", texture: "textures/insight/style_ascane" },
  { id: 7, label: "Amethyst", accent: "§5", texture: "textures/insight/style_amethyst" },
  { id: 8, label: "Jade", accent: "§q", texture: "textures/insight/style_jade" },
  { id: 9, label: "Gilded", accent: "§6", texture: "textures/insight/style_gilded" },
  { id: 10, label: "Sapphire", accent: "§1", texture: "textures/insight/style_sapphire" },
  { id: 11, label: "Moss", accent: "§2", texture: "textures/insight/style_moss" },
  { id: 12, label: "Cherry Blossom", accent: "§c", texture: "textures/insight/style_cherry_blossom" },
  { id: 13, label: "Frost", accent: "§b", texture: "textures/insight/style_frost" },
  { id: 14, label: "Pale Garden", accent: "§v", texture: "textures/insight/style_pale_garden" },
  { id: 15, label: "Sculk", accent: "§s", menuAccent: "", texture: "textures/insight/style_sculk" },
  { id: 16, label: "Industrial", accent: "§i", menuAccent: "", texture: "textures/insight/style_industrial" },
  { id: 17, label: "Honeycomb", accent: "§g", menuAccent: "", texture: "textures/insight/style_honeycomb" },
  { id: 18, label: "Celestial", accent: "§f", menuAccent: "", texture: "textures/insight/style_celestial" },
  { id: 19, label: "Enchantment", accent: "§t", texture: "textures/insight/style_enchantment" },
  { id: 20, label: "Parchment", accent: "§h", menuAccent: "", texture: "textures/insight/style_parchment" },
  { id: 21, label: "Sunflower", accent: "§e", menuAccent: "", texture: "textures/insight/style_sunflower" },
];

export const NAMESPACE_LABELS = {
  minecraft: "Minecraft",
  utilitycraft: "UtilityCraft",
  ascendant: "UC: Ascendant Technology",
  at: "UC: Ascendant Technology",
  dorios_atelier: "Dorios' Atelier",
  dorios_insight: "Dorios' Insight",
};

export const EMPTY_WAILA_TEXT = CHANNEL_WAILA;
