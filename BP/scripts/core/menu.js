import { DETAIL_GROUPS, DETAIL_MODES } from "./detailVisibility.js";
import { recipeTarget, requestRecipes } from "./recipeViewer.js";
import { showSettingsSearch } from "./settingsSearchForm.js";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { getNamespaceNames, isMarketplace, worldAliases } from "./namespaceRegistry.js";
import { saveWorldAlias } from "./namespaceCommands.js";
import { ItemStack, PlayerPermissionLevel, system, world } from "@minecraft/server";
import { INVENTORY_MODES, INVENTORY_CORNERS, HAND_STYLES, HELD_STYLES, EFFECT_STYLES, ARMOR_OVERFLOW_STYLES, getWailaPositionIndex, MAX_PROGRESS_BARS, PANEL_STYLES, PROGRESS_BARS, STAT_DISPLAY_STYLES, WAILA_ARMOR_BAR_STYLES, WAILA_FONT_SCALE_OPTIONS, WAILA_HEALTH_BAR_STYLES, WAILA_POSITIONS } from "./const.js";
import { isProgressBarAvailable } from "./hud/progressBars.js";
import { getStatsCoreInsightBridgeEnabled, setStatsCoreInsightBridgeEnabled } from "./hud/statsCoreActivity.js";
import { getCoreSettings, setCoreSettings } from "./globalPlayerInterval.js";
import { applyHudProfile, DEFAULT_HUD_PROFILE, getHudProfileState, saveHudProfile, restorePreviousHudProfile, resetHudSection } from "./hudProfiles.js";

let initialized = false;
const INSIGHT_SETTINGS_ITEM = "dorios:insight_settings";
const INSIGHT_SETTINGS_GRANTED_TAG = "dorios:insight_settings_granted";

const UI = {
  info: "",
  muted: "",
  addon: "§g",
  success: "§a",
  error: "§c",
  reset: "§r",
};

function tr(key, args) {
  return args ? { translate: `ui.dorios.insight.core.${key}`, with: args }
    : { translate: `ui.dorios.insight.core.${key}` };
}

function colored(color, message) {
  if (!color) return message;
  return { rawtext: [{ text: color }, message, { text: UI.reset }] };
}

function infoLabel(key) {
  return colored(UI.info, tr(key));
}

function mutedText(key) {
  return colored(UI.muted, tr(key));
}

function addonLabel(key) {
  return colored(UI.addon, tr(key));
}

function menuButton(label, detail) {
  return { rawtext: [tr(label), { text: "\n" }, infoLabel(detail)] };
}

function optionLabel({ label }) {
  const key = label.toLowerCase().replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, "_");
  return tr(key);
}

function sendMessage(player, message) {
  try {
    player.sendMessage(message);
  } catch {
    // Ignore.
  }
}

function getPlayerFromOrigin(origin) {
  const player = origin?.sourceEntity;
  return player?.typeId === "minecraft:player" ? player : undefined;
}

function getPanelStyleIndex(styleId) {
  const index = PANEL_STYLES.findIndex((style) => style.id === Number(styleId));
  return index >= 0 ? index : 0;
}

function getFontScaleIndex(fontScale) {
  const scale = Number(fontScale);
  if (!Number.isFinite(scale)) {
    return WAILA_FONT_SCALE_OPTIONS.findIndex((option) => option.scale === 1);
  }

  let nearestIndex = 0;
  let nearestDistance = Infinity;
  for (let i = 0; i < WAILA_FONT_SCALE_OPTIONS.length; i += 1) {
    const distance = Math.abs(WAILA_FONT_SCALE_OPTIONS[i].scale - scale);
    if (distance < nearestDistance) {
      nearestIndex = i;
      nearestDistance = distance;
    }
  }

  return nearestIndex;
}

function getDisplayStyleIndex(styleId) {
  const index = STAT_DISPLAY_STYLES.findIndex((style) => style.id === styleId);
  return Math.max(0, index);
}

async function openMainSettingsMenu(player) {
  const settings = getCoreSettings(player);
  const mainSettings = settings.main;
  const form = new ModalFormData()
    .title(infoLabel("main_settings"))
    .toggle(mutedText("enabled"), {
      defaultValue: mainSettings.enabled,
      tooltip: tr("tip.enabled"),
    })
    .slider(mutedText("update_interval"), 1, 40, {
      defaultValue: mainSettings.updateIntervalTicks,
      tooltip: tr("tip.update_interval"),
    })
    .slider(mutedText("max_distance"), 1, 32, {
      defaultValue: mainSettings.maxDistance,
      tooltip: tr("tip.max_distance"),
    })
    .dropdown(tr("liquids.title"), [tr("liquids.surface"), tr("liquids.behind")], {
      defaultValueIndex: mainSettings.includeLiquidBlocks ? 0 : 1,
      tooltip: tr("liquids.tip"),
    })
    .toggle(mutedText("lock_block_render_slot"), {
      defaultValue: settings.block.lockBlockRenderSlot,
      tooltip: tr("tip.lock_block_render_slot"),
    });

  const result = await form.show(player);
  if (result.canceled) {
    return;
  }

  const [
    enabled,
    updateIntervalTicks,
    maxDistance,
    liquidMode,
    lockBlockRenderSlot,
  ] = result.formValues;
  const next = setCoreSettings(player, {
    main: {
      enabled: Boolean(enabled),
      updateIntervalTicks: Number(updateIntervalTicks),
      maxDistance: Number(maxDistance),
      includeLiquidBlocks: liquidMode === 0,
    },
    block: { lockBlockRenderSlot: Boolean(lockBlockRenderSlot) },
  });

  sendMessage(player, colored(UI.success, tr("main_settings_updated", { rawtext: [
    tr(next.main.enabled ? "enabled" : "disabled"),
    { text: String(next.main.updateIntervalTicks) },
    { text: String(next.main.maxDistance) },
  ] })));
}

async function openHudElementsMenu(player) {
  const mainSettings = getCoreSettings(player).main;
  const form = new ModalFormData()
    .title(infoLabel("hud_elements"))
    .toggle(mutedText("mainhand_durability"), {
      defaultValue: mainSettings.mainhandDurability,
      tooltip: tr("tip.mainhand_durability"),
    })
    .toggle(mutedText("offhand_durability"), {
      defaultValue: mainSettings.offhandDurability,
      tooltip: tr("tip.offhand_durability"),
    })
    .toggle(mutedText("armor_durability"), {
      defaultValue: mainSettings.armorDurability,
      tooltip: tr("tip.armor_durability"),
    })
    .toggle(tr("pickup.title"), { defaultValue: mainSettings.pickupHud })
    .toggle(tr("food_preview.title"), { defaultValue: mainSettings.foodPreview })
    .toggle(tr("held_count.title"), { defaultValue: mainSettings.heldCount })
    .toggle(tr("durability_warning.title"), {
      defaultValue: mainSettings.durabilityWarning,
      tooltip: tr("durability_warning.tip"),
    })
    .slider(tr("durability_warning.threshold"), 1, 50, {
      defaultValue: mainSettings.durabilityWarningThreshold,
    })
    .toggle(mutedText("armor_overflow"), {
      defaultValue: mainSettings.armorOverflow,
      tooltip: tr("tip.armor_overflow_toggle"),
    })
    .toggle(mutedText("saturation"), {
      defaultValue: mainSettings.saturationHud,
      tooltip: tr("tip.saturation_toggle"),
    })
    .toggle(mutedText("waila_mobile_layout"), {
      defaultValue: mainSettings.wailaMobileLayout,
      tooltip: tr("tip.waila_mobile_layout"),
    })
    .toggle(mutedText("durability_mobile_layout"), {
      defaultValue: mainSettings.durabilityMobileLayout,
      tooltip: tr("tip.durability_mobile_layout"),
    })
    .toggle(mutedText("biome_notice"), {
      defaultValue: mainSettings.biomeNotice,
      tooltip: tr("tip.biome_notice"),
    })
    .toggle(addonLabel("secondary_actionbar"), {
      defaultValue: mainSettings.secondaryActionbar,
      tooltip: tr("tip.secondary_actionbar"),
    })
    .dropdown(tr("inventory_capacity.title"), [tr("inventory_capacity.off"), tr("inventory_capacity.always"), tr("inventory_capacity.low")], {
      defaultValueIndex: Math.max(0, ["off", "always", "low"].indexOf(mainSettings.inventoryCapacity)),
      tooltip: tr("inventory_capacity.tip"),
    })
    .dropdown(tr("inventory_grid.title"), [tr("inventory_capacity.off"), tr("inventory_capacity.always"), tr("details.sneaking")], {
      defaultValueIndex: Math.max(0, INVENTORY_MODES.indexOf(mainSettings.inventoryGrid)),
      tooltip: tr("inventory_grid.tip"),
    });

  const result = await form.show(player);
  if (result.canceled) return;

  const [
    mainhandDurability,
    offhandDurability,
    armorDurability,
    pickupHud,
    foodPreview,
    heldCount,
    durabilityWarning,
    durabilityWarningThreshold,
    armorOverflow,
    saturationHud,
    wailaMobileLayout,
    durabilityMobileLayout,
    biomeNotice,
    secondaryActionbar,
    inventoryCapacity,
    inventoryGrid,
  ] = result.formValues;
  setCoreSettings(player, {
    main: {
      mainhandDurability: Boolean(mainhandDurability),
      offhandDurability: Boolean(offhandDurability),
      armorDurability: Boolean(armorDurability),
      pickupHud: Boolean(pickupHud),
      foodPreview: Boolean(foodPreview),
      heldCount: Boolean(heldCount),
      durabilityWarning: Boolean(durabilityWarning),
      durabilityWarningThreshold: Number(durabilityWarningThreshold),
      armorOverflow: Boolean(armorOverflow),
      saturationHud: Boolean(saturationHud),
      wailaMobileLayout: Boolean(wailaMobileLayout),
      durabilityMobileLayout: Boolean(durabilityMobileLayout),
      biomeNotice: Boolean(biomeNotice),
      secondaryActionbar: Boolean(secondaryActionbar),
      inventoryGrid: INVENTORY_MODES[inventoryGrid] ?? "off",
      inventoryCapacity: ["off", "always", "low"][inventoryCapacity] ?? "off",
    },
  });

  sendMessage(player, colored(UI.success, tr("hud_element_settings_updated")));
}

async function openStyleSettingsMenu(player) {
  const form = new ActionFormData()
    .title(infoLabel("style_settings"))
    .button(menuButton("waila_layout", "panel_text_position_and_tool_icons"), "textures/ui/color_picker")
    .button(menuButton("player_hud", "hearts_armor_saturation_and_the_secondary_bar"), "textures/ui/icon_recipe_item")
    .button(menuButton("entity_details", "icons_and_text_in_the_target_panel"), "textures/ui/icon_staffpicks")
    .button(menuButton("bars.title", "bars.detail"), "textures/insight/menu/bars")
    .button(tr("back"));
  const result = await form.show(player);
  if (result.canceled) return;

  const pages = [openWailaStyleMenu, openPlayerHudStyleMenu, openEntityStyleMenu, openBarsMenu, openCoreMenu];
  await pages[result.selection]?.(player);
}

async function openWailaStyleMenu(player) {
  const { main, block } = getCoreSettings(player);
  const form = new ModalFormData()
    .title(infoLabel("waila_layout"))
    .dropdown(mutedText("panel_style"), PANEL_STYLES.map(style => colored(style.menuAccent ?? style.accent, optionLabel(style))), {
      defaultValueIndex: getPanelStyleIndex(main.panelStyleId),
      tooltip: tr("tip.panel_style"),
    })
    .dropdown(mutedText("font_size"), WAILA_FONT_SCALE_OPTIONS.map(optionLabel), {
      defaultValueIndex: getFontScaleIndex(main.fontScale),
      tooltip: tr("tip.font_size"),
    })
    .dropdown(mutedText("waila_position"), WAILA_POSITIONS.map(optionLabel), {
      defaultValueIndex: getWailaPositionIndex(main.wailaPosition),
      tooltip: tr("tip.waila_position"),
    })
    .dropdown(mutedText("preferred_tool"), [tr("text"), tr("item_icon")], {
      defaultValueIndex: block.preferredToolDisplayStyle === "icon" ? 1 : 0,
      tooltip: tr("tip.preferred_tool_style"),
    });
  const result = await form.show(player);
  if (result.canceled) return;

  const [panel, font, position, tool] = result.formValues;
  setCoreSettings(player, {
    main: {
      panelStyleId: PANEL_STYLES[panel]?.id ?? main.panelStyleId,
      fontScale: WAILA_FONT_SCALE_OPTIONS[font]?.scale ?? main.fontScale,
      wailaPosition: WAILA_POSITIONS[position]?.id ?? main.wailaPosition,
    },
    block: { preferredToolDisplayStyle: tool === 1 ? "icon" : "text" },
  });
  sendMessage(player, colored(UI.success, tr("waila_layout_updated")));
}

async function openPlayerHudStyleMenu(player) {
  const { main } = getCoreSettings(player);
  const form = new ModalFormData()
    .title(infoLabel("player_hud_style"))
    .dropdown(mutedText("health_and_absorption"), [tr("vanilla"), tr("card_stack")], {
      defaultValueIndex: main.heartHudStyle === "cards" ? 1 : 0,
      tooltip: tr("tip.health_and_absorption"),
    })
    .dropdown(mutedText("armor_overflow"), ARMOR_OVERFLOW_STYLES.map(optionLabel), {
      defaultValueIndex: Math.max(0, ARMOR_OVERFLOW_STYLES.findIndex(style => style.id === main.armorOverflowStyle)),
      tooltip: tr("tip.armor_overflow_style"),
    })
    .dropdown(mutedText("saturation"), [tr("hunger_plus_saturation"), tr("number")], {
      defaultValueIndex: main.saturationDisplayStyle === "value" ? 1 : 0,
      tooltip: tr("tip.saturation_style"),
    })
    .dropdown(tr("hand.main"), HAND_STYLES.map(id => tr("hand." + id)), {
      defaultValueIndex: Math.max(0, HAND_STYLES.indexOf(main.mainhandStyle)),
    })
    .dropdown(tr("hand.off"), HAND_STYLES.map(id => tr("hand." + id)), {
      defaultValueIndex: Math.max(0, HAND_STYLES.indexOf(main.offhandStyle)),
    })
    .toggle(tr("hand.colors"), { defaultValue: main.handColors })
    .dropdown(tr("durability_warning.style"), [tr("compact.percent"), tr("compact.remaining"), tr("compact.remaining_max")], {
      defaultValueIndex: Math.max(0, ["percent", "remaining", "remaining_max"].indexOf(main.durabilityWarningStyle)),
    })
    .dropdown(tr("held_count.style"), ["16 (80)", "16 / 80", "80", "16", "16 (+64)"], {
      defaultValueIndex: Math.max(0, HELD_STYLES.indexOf(main.heldCountStyle)),
    })
    .dropdown(tr("inventory_capacity.style"), [tr("compact.used_max"), tr("compact.free"), tr("compact.free_max"), tr("compact.used")], {
      defaultValueIndex: Math.max(0, ["used_max", "free", "free_max", "used"].indexOf(main.inventoryCapacityStyle)),
    })
    .dropdown(tr("effects.style"), EFFECT_STYLES.map(id => tr("effects." + id)), {
      defaultValueIndex: Math.max(0, EFFECT_STYLES.indexOf(main.effectStyle)),
    })
    .dropdown(tr("inventory_grid.orientation"), [tr("inventory_grid.horizontal"), tr("inventory_grid.vertical")], {
      defaultValueIndex: main.inventoryOrientation === "vertical" ? 1 : 0,
    })
    .dropdown(tr("inventory_grid.corner"), INVENTORY_CORNERS.map(corner => tr(corner)), {
      defaultValueIndex: Math.max(0, INVENTORY_CORNERS.indexOf(main.inventoryCorner)),
    })
    .dropdown(addonLabel("secondary_bar_position"), [tr("above_hotbar"), tr("below_waila")], {
      defaultValueIndex: main.secondaryActionbarAnchor === "waila" ? 1 : 0,
      tooltip: tr("tip.secondary_bar_position"),
    });
  const result = await form.show(player);
  if (result.canceled) return;

  const [hearts, armor, saturation, primaryStyle, secondaryStyle, handColors, durabilityWarningStyle, heldCountStyle, inventoryCapacityStyle, effects, inventoryOrientation, inventoryCorner, secondary] = result.formValues;
  setCoreSettings(player, {
    main: {
      mainhandStyle: HAND_STYLES[primaryStyle] ?? HAND_STYLES[0],
      offhandStyle: HAND_STYLES[secondaryStyle] ?? HAND_STYLES[0],
      handColors: Boolean(handColors),
      durabilityWarningStyle: ["percent", "remaining", "remaining_max"][durabilityWarningStyle] ?? "percent",
      heldCountStyle: HELD_STYLES[heldCountStyle] ?? HELD_STYLES[0],
      inventoryOrientation: inventoryOrientation === 1 ? "vertical" : "horizontal",
      inventoryCorner: INVENTORY_CORNERS[inventoryCorner] ?? "bottom_right",
      inventoryCapacityStyle: ["used_max", "free", "free_max", "used"][inventoryCapacityStyle] ?? "used_max",
      heartHudStyle: hearts === 1 ? "cards" : "vanilla",
      armorOverflowStyle: ARMOR_OVERFLOW_STYLES[armor]?.id ?? main.armorOverflowStyle,
      saturationDisplayStyle: saturation === 1 ? "value" : "overlay",
      effectStyle: EFFECT_STYLES[effects] ?? main.effectStyle,
      secondaryActionbarAnchor: secondary === 1 ? "waila" : "bottom",
    },
  });
  sendMessage(player, colored(UI.success, tr("player_hud_style_updated")));
}

async function openBarsMenu(player) {
  const { main } = getCoreSettings(player);
  const layouts = ["vanilla", "left", "right", "stacked"];
  const addonBars = PROGRESS_BARS.filter(bar => bar !== "xp" && isProgressBarAvailable(bar));
  const hasSouls = addonBars.includes("souls");
  let selection = main.progressBarContent.split("_");
  let plain = main.progressBarStyle === "plain";
  let layout = layouts.indexOf(main.xpLocatorLayout);
  let standalone = main.soulGauge;
  let exceedsLimit = false;

  while (player.isValid) {
    const form = new ModalFormData()
      .title(infoLabel("bars.title"))
      .toggle(mutedText("bars.xp"), { defaultValue: selection.includes("xp") })
      .dropdown(mutedText("bars.style"), [tr("bars.icons"), tr("bars.plain")], { defaultValueIndex: Number(plain) })
      .dropdown(mutedText("xp_and_locator_bar"), [tr("automatic"), tr("progress_on_left"), tr("progress_on_right"), tr("progress_above_locator")], {
        defaultValueIndex: layout, tooltip: tr("tip.xp_and_locator_bar"),
      });
    for (const bar of addonBars) {
      form.toggle(addonLabel("bars." + bar), { defaultValue: selection.includes(bar) });
    }
    if (hasSouls) form.toggle(addonLabel("bars.standalone"), { defaultValue: standalone, tooltip: tr("tip.soul_gauge") });
    form.label(exceedsLimit ? colored(UI.error, tr("bars.limit_error")) : mutedText("bars.limit"));

    const result = await form.show(player);
    if (result.canceled) return;
    const [xp, style, selectedLayout, ...addonValues] = result.formValues;
    selection = addonBars.filter((bar, index) => addonValues[index] === true && isProgressBarAvailable(bar));
    if (xp === true) selection.unshift("xp");
    plain = style === 1;
    layout = selectedLayout;
    if (hasSouls) standalone = addonValues[addonBars.length] === true;
    exceedsLimit = selection.length > MAX_PROGRESS_BARS;
    if (!exceedsLimit) {
      setCoreSettings(player, { main: {
        progressBarContent: selection.join("_") || "vanilla",
        progressBarStyle: plain ? "plain" : "icons",
        xpLocatorLayout: layouts[layout],
        soulGauge: standalone,
      } });
      sendMessage(player, colored(UI.success, tr("bars.saved")));
      return;
    }
    await system.waitTicks(1);
  }
}

async function openEntityStyleMenu(player) {
  const { entity } = getCoreSettings(player);
  const fields = [
    ["healthDisplayStyle", "health_and_absorption", "tip.entity_health_and_absorption"],
    ["hungerDisplayStyle", "hunger_and_saturation", "tip.entity_hunger_and_saturation"],
    ["armorAirDisplayStyle", "armor_and_air", "tip.entity_armor_and_air"],
    ["effectsDisplayStyle", "effects", "tip.entity_effects"],
    ["attributesDisplayStyle", "attributes_and_speed", "tip.entity_attributes_and_speed"],
  ];
  const options = STAT_DISPLAY_STYLES.map(optionLabel);
  const form = new ModalFormData().title(infoLabel("entity_details_style"));
  for (const [key, label, tooltip] of fields) {
    const effectField = key === "effectsDisplayStyle";
    const choices = effectField ? [...options, tr("effect_icons_and_duration")]
      : key === "attributesDisplayStyle" ? [...options.slice(0, 2), tr("attribute_icons_and_value")] : options;
    const defaultValueIndex = effectField && entity[key] === "duration" ? options.length : getDisplayStyleIndex(entity[key]);
    form.dropdown(mutedText(label), choices, { defaultValueIndex, tooltip: tr(tooltip) });
  }
  form
    .dropdown(mutedText("target_health_bars"), WAILA_HEALTH_BAR_STYLES.map(optionLabel), {
      defaultValueIndex: Math.max(0, WAILA_HEALTH_BAR_STYLES.findIndex(({ id }) => id === entity.healthBarStyle)),
      tooltip: tr("tip.target_health_bars"),
    })
    .dropdown(mutedText("target_armor_bars"), WAILA_ARMOR_BAR_STYLES.map(optionLabel), {
      defaultValueIndex: Math.max(0, WAILA_ARMOR_BAR_STYLES.findIndex(({ id }) => id === entity.armorBarStyle)),
      tooltip: tr("tip.target_armor_bars"),
    })
    .dropdown(addonLabel("target_souls"), options, {
      defaultValueIndex: getDisplayStyleIndex(entity.soulDisplayStyle),
      tooltip: tr("tip.target_souls"),
    });
  const result = await form.show(player);
  if (result.canceled) return;

  const styles = Object.fromEntries(fields.map(([key], index) => [
    key, key === "effectsDisplayStyle" && result.formValues[index] === options.length
      ? "duration" : STAT_DISPLAY_STYLES[result.formValues[index]]?.id ?? entity[key],
  ]));
  setCoreSettings(player, { entity: {
    ...styles,
    healthBarStyle: WAILA_HEALTH_BAR_STYLES[result.formValues[fields.length]]?.id ?? entity.healthBarStyle,
    armorBarStyle: WAILA_ARMOR_BAR_STYLES[result.formValues[fields.length + 1]]?.id ?? entity.armorBarStyle,
    soulDisplayStyle: STAT_DISPLAY_STYLES[result.formValues[fields.length + 2]]?.id ?? entity.soulDisplayStyle,
  } });
  sendMessage(player, colored(UI.success, tr("entity_details_style_updated")));
}

async function openBlockSettingsMenu(player) {
  const settings = getCoreSettings(player);
  const form = new ModalFormData()
    .title(infoLabel("block_settings"))
    .toggle(mutedText("container_preview"), {
      defaultValue: settings.block.containerPreview,
      tooltip: tr("tip.container_preview")
    })
    .toggle(mutedText("block_render"), {
      defaultValue: settings.block.blockRender,
      tooltip: tr("tip.block_render")
    })
    .toggle(mutedText("preferred_tool"), {
      defaultValue: settings.block.preferredTool,
      tooltip: tr("tip.preferred_tool_toggle")
    })
    .toggle(mutedText("tool_tier"), {
      defaultValue: settings.block.toolTier,
      tooltip: tr("tip.tool_tier")
    })
    .toggle(mutedText("held_tool"), { defaultValue: settings.block.heldTool, tooltip: tr("tip.held_tool") })
    .toggle(mutedText("crop_growth"), { defaultValue: settings.block.cropGrowth, tooltip: tr("tip.crop_growth") })
    .toggle(mutedText("context_states"), { defaultValue: settings.block.contextStates, tooltip: tr("tip.context_states") })
    .toggle(mutedText("location"), {
      defaultValue: settings.block.location,
      tooltip: tr("tip.location")
    })
    .toggle(mutedText("identifier"), {
      defaultValue: settings.block.identifier,
      tooltip: tr("tip.identifier_block")
    })
    .toggle(mutedText("block_tags"), {
      defaultValue: settings.block.blockTags,
      tooltip: tr("tip.block_tags")
    })
    .toggle(mutedText("states"), {
      defaultValue: settings.block.states,
      tooltip: tr("tip.states")
    })
    .toggle(mutedText("separators"), {
      defaultValue: settings.block.separators,
      tooltip: tr("tip.separators")
    })
    .toggle(addonLabel("energy_containers"), {
      defaultValue: settings.block.energyContainers,
      tooltip: tr("tip.energy_containers")
    })
    .toggle(addonLabel("fluid_containers"), {
      defaultValue: settings.block.fluidContainers,
      tooltip: tr("tip.fluid_containers")
    })
    .toggle(addonLabel("gas_containers"), {
      defaultValue: settings.block.gasContainers,
      tooltip: tr("tip.gas_containers")
    })
    .toggle(addonLabel("overclock_level"), {
      defaultValue: settings.block.overclockLevel,
      tooltip: tr("tip.overclock_level")
    })
    .toggle(addonLabel("machine_status"), {
      defaultValue: settings.block.machineStatus,
      tooltip: tr("tip.machine_status")
    });

  const result = await form.show(player);
  if (result.canceled) {
    return;
  }

  const [
    containerPreview, blockRender, preferredTool, toolTier,
    heldTool, cropGrowth, contextStates,
    location, identifier, blockTags, states, separators,
    energyContainers, fluidContainers, gasContainers, overclockLevel, machineStatus,
  ] = result.formValues;
  setCoreSettings(player, {
    block: {
      energyContainers: Boolean(energyContainers),
      fluidContainers: Boolean(fluidContainers),
      gasContainers: Boolean(gasContainers),
      overclockLevel: Boolean(overclockLevel),
      machineStatus: Boolean(machineStatus),
      containerPreview: Boolean(containerPreview),
      heldTool: Boolean(heldTool),
      cropGrowth: Boolean(cropGrowth),
      contextStates: Boolean(contextStates),
      blockRender: Boolean(blockRender),
      preferredTool: Boolean(preferredTool),
      toolTier: Boolean(toolTier),
      location: Boolean(location),
      identifier: Boolean(identifier),
      blockTags: Boolean(blockTags),
      states: Boolean(states),
      separators: Boolean(separators)
    }
  });

  sendMessage(player, colored(UI.success, tr("block_settings_updated")));
}

async function openEntitySettingsMenu(player) {
  const settings = getCoreSettings(player);
  const form = new ModalFormData()
    .title(infoLabel("entity_settings"))
    .toggle(infoLabel("entity_render"), {
      defaultValue: settings.entity.entityRender,
      tooltip: tr("tip.entity_render"),
    })
    .toggle(mutedText("health"), {
      defaultValue: settings.entity.health,
      tooltip: tr("tip.health"),
    })
    .slider(mutedText("heart_bar_limit"), 20, 200, {
      defaultValue: settings.entity.maxHeartDisplayHealth,
      valueStep: 2,
      tooltip: tr("tip.heart_bar_limit"),
    })
    .toggle(mutedText("effect_hearts"), {
      defaultValue: settings.entity.effectHearts,
      tooltip: tr("tip.effect_hearts"),
    })
    .toggle(mutedText("taming_and_owner"), {
      defaultValue: settings.entity.tamingInfo,
      tooltip: tr("tip.taming_and_owner"),
    })
    .toggle(tr("compare.title"), { defaultValue: settings.entity.compareEquipment })
    .toggle(tr("food.title"), {
      defaultValue: settings.entity.foodCompatibility,
      tooltip: tr("food.tip"),
    })
    .toggle(mutedText("mount_details"), {
      defaultValue: settings.entity.mountDetails,
      tooltip: tr("tip.mount_details"),
    })
    .toggle(mutedText("tamed_hearts"), {
      defaultValue: settings.entity.tamedHearts,
      tooltip: tr("tip.tamed_hearts"),
    })
    .toggle(mutedText("absorption"), {
      defaultValue: settings.entity.absorption,
      tooltip: tr("tip.absorption"),
    })
    .toggle(mutedText("hunger"), {
      defaultValue: settings.entity.hunger,
      tooltip: tr("tip.hunger"),
    })
    .toggle(mutedText("saturation_overlay"), {
      defaultValue: settings.entity.saturation,
      tooltip: tr("tip.saturation_overlay"),
    })
    .toggle(mutedText("armor"), {
      defaultValue: settings.entity.armor,
      tooltip: tr("tip.armor"),
    })
    .toggle(mutedText("air_supply"), {
      defaultValue: settings.entity.air,
      tooltip: tr("tip.air_supply"),
    })
    .toggle(mutedText("attack_damage"), {
      defaultValue: settings.entity.attackDamage,
      tooltip: tr("tip.attack_damage"),
    })
    .toggle(mutedText("movement_speed"), {
      defaultValue: settings.entity.movementSpeed,
      tooltip: tr("tip.movement_speed"),
    })
    .toggle(mutedText("glyph_effects"), {
      defaultValue: settings.entity.effects,
      tooltip: tr("tip.glyph_effects"),
    })
    .slider(mutedText("visible_effects"), 1, 10, {
      defaultValue: settings.entity.maxVisibleEffects,
      valueStep: 1,
      tooltip: tr("tip.visible_effects"),
    })
    .toggle(mutedText("hostile"), {
      defaultValue: settings.entity.hostile,
      tooltip: tr("tip.hostile"),
    })
    .toggle(mutedText("special_info"), {
      defaultValue: settings.entity.specialInfo,
      tooltip: tr("tip.special_info"),
    })
    .toggle(mutedText("identifier"), {
      defaultValue: settings.entity.identifier,
      tooltip: tr("tip.identifier_entity"),
    })
    .toggle(mutedText("type_families"), {
      defaultValue: settings.entity.typeFamilies,
      tooltip: tr("tip.type_families"),
    })
    .toggle(mutedText("tags"), {
      defaultValue: settings.entity.tags,
      tooltip: tr("tip.tags"),
    })
    .toggle(mutedText("properties"), {
      defaultValue: settings.entity.properties,
      tooltip: tr("tip.properties"),
    })
    .toggle(mutedText("separators"), {
      defaultValue: settings.entity.separators,
      tooltip: tr("tip.separators"),
    })
    .toggle(addonLabel("target_soul_gauge"), {
      defaultValue: settings.entity.soulGauge,
      tooltip: tr("tip.target_soul_gauge"),
    });

  const result = await form.show(player);
  if (result.canceled) {
    return;
  }

  const [
    entityRender,
    health,
    maxHeartDisplayHealth,
    effectHearts,
    tamingInfo,
    compareEquipment,
    foodCompatibility,
    mountDetails,
    tamedHearts,
    absorption,
    hunger,
    saturation,
    armor,
    air,
    attackDamage,
    movementSpeed,
    effects,
    maxVisibleEffects,
    hostile,
    specialInfo,
    identifier,
    typeFamilies,
    tags,
    properties,
    separators,
    soulGauge,
  ] = result.formValues;
  setCoreSettings(player, {
    entity: {
      entityRender: Boolean(entityRender),
      health: Boolean(health),
      maxHeartDisplayHealth: Number(maxHeartDisplayHealth),
      effectHearts: Boolean(effectHearts),
      tamingInfo: Boolean(tamingInfo),
      compareEquipment: Boolean(compareEquipment),
      foodCompatibility: Boolean(foodCompatibility),
      mountDetails: Boolean(mountDetails),
      tamedHearts: Boolean(tamedHearts),
      absorption: Boolean(absorption),
      hunger: Boolean(hunger),
      saturation: Boolean(saturation),
      armor: Boolean(armor),
      soulGauge: Boolean(soulGauge),
      air: Boolean(air),
      attackDamage: Boolean(attackDamage),
      movementSpeed: Boolean(movementSpeed),
      effects: Boolean(effects),
      maxVisibleEffects: Number(maxVisibleEffects),
      hostile: Boolean(hostile),
      specialInfo: Boolean(specialInfo),
      identifier: Boolean(identifier),
      typeFamilies: Boolean(typeFamilies),
      tags: Boolean(tags),
      properties: Boolean(properties),
      separators: Boolean(separators),
    },
  });

  sendMessage(player, colored(UI.success, tr("entity_settings_updated")));
}

function profileStatus(label, status, color = UI.muted) {
  return { rawtext: [label, { text: "\n" }, colored(color, status)] };
}

function profileName(slots, index) {
  if (index === DEFAULT_HUD_PROFILE) return tr("profiles.default");
  return slots[index] ? { text: slots[index].name } : tr("profiles.custom");
}

function showAppliedProfile(player, index) {
  const { slots } = getHudProfileState(player);
  const applied = applyHudProfile(player, index);
  sendMessage(player, applied
    ? colored(UI.success, tr("profiles.applied", { rawtext: [profileName(slots, index)] }))
    : colored(UI.error, tr("profiles.apply_failed")));
}

async function openHudProfilesMenu(player) {
  const { slots, active, modified, canRestore } = getHudProfileState(player);
  const markActive = (label, index) => active === index
    ? profileStatus(colored("§2", label), tr(modified ? "profiles.modified" : "profiles.in_use"), "§2") : label;
  const form = new ActionFormData().title(tr("profiles.title")).body(tr("profiles.body"));
  // Put recovery first so it does not disappear below the scroll viewport.
  const actions = [{ kind: "restore" }];
  form.button(profileStatus(tr("profiles.restore"),
    tr(canRestore ? "profiles.restore_available" : "profiles.restore_empty")), "textures/ui/undoArrow");
  if (modified) {
    form.button(tr("profiles.revert"), "textures/ui/refresh_light");
    actions.push({ kind: "revert" });
  }
  form.button(markActive(tr("profiles.default"), DEFAULT_HUD_PROFILE));
  actions.push({ kind: "default" });
  for (const [index, slot] of slots.entries()) {
    const args = slot ? [String(index + 1), slot.name] : [String(index + 1)];
    const label = tr(slot ? "profiles.named_slot" : "profiles.empty_slot", args);
    form.button(markActive(slot ? label : colored(UI.muted, label), index));
    actions.push({ kind: "slot", index });
  }
  form.button(tr("back"));
  actions.push({ kind: "back" });
  const { canceled, selection } = await form.show(player);
  if (canceled) return;
  const action = actions[selection];
  if (action?.kind === "restore") {
    const restored = restorePreviousHudProfile(player);
    sendMessage(player, colored(restored ? UI.success : UI.error, tr(restored ? "profiles.restored" : "profiles.restore_failed")));
  } else if (action?.kind === "revert") {
    showAppliedProfile(player, active);
  } else if (action?.kind === "default") {
    const result = await new ActionFormData()
      .title(tr("profiles.default"))
      .body(tr("profiles.default_info"))
      .button(tr("profiles.apply"))
      .button(tr("back"))
      .show(player);
    if (!result.canceled && result.selection === 0) showAppliedProfile(player, DEFAULT_HUD_PROFILE);
    if (!result.canceled && result.selection === 1) await openHudProfilesMenu(player);
  } else if (action?.kind === "back") {
    await openCoreMenu(player);
  } else if (action?.kind === "slot") {
    await openHudProfileSlot(player, action.index, slots[action.index]);
  }
}

async function openHudProfileSlot(player, index, slot) {
  const args = slot ? [String(index + 1), slot.name] : [String(index + 1)];
  const form = new ActionFormData()
    .title(tr(slot ? "profiles.named_slot" : "profiles.empty_slot", args));
  const actions = slot ? ["apply", "replace", "rename"] : ["save"];
  for (const action of actions) form.button(tr("profiles." + action));
  form.button(tr("back"));

  const { canceled, selection } = await form.show(player);
  if (canceled) return;
  const action = actions[selection];
  if (!action) {
    await openHudProfilesMenu(player);
    return;
  }
  if (action === "apply") {
    showAppliedProfile(player, index);
    return;
  }

  if (action === "replace") {
    const confirmation = await new ActionFormData()
      .title(tr("profiles.replace"))
      .body(tr("profiles.replace_confirm", [slot.name]))
      .button(tr("back"))
      .button(tr("profiles.replace"))
      .show(player);
    if (confirmation.canceled || confirmation.selection !== 1) return;
  }
  let name = slot?.name;
  if (action !== "replace") {
    const result = await new ModalFormData()
      .title(tr("profiles." + action))
      .textField(tr("profiles.name"), tr("profiles.name_hint"), { defaultValue: name ?? "" })
      .show(player);
    if (result.canceled) return;
    name = result.formValues?.[0];
  }
  const saved = saveHudProfile(player, index, name, action === "rename");
  const message = saved ? action === "rename" ? "profiles.renamed" : "profiles.saved" : "profiles.failed";
  sendMessage(player, colored(saved ? UI.success : UI.error, tr(message)));
}

async function openResetSectionMenu(player) {
  const sections = ["waila", "bars", "durability"];
  const form = new ActionFormData().title(tr("reset.title")).body(tr("reset.body"));
  for (const section of sections) form.button(tr("reset." + section));
  form.button(tr("back"));
  const result = await form.show(player);
  if (result.canceled) return;
  const section = sections[result.selection];
  if (!section) return openCoreMenu(player);
  const confirmation = await new ActionFormData()
    .title(tr("reset." + section))
    .body(tr("reset.confirm_" + section))
    .button(tr("back"))
    .button(tr("reset.apply"))
    .show(player);
  if (confirmation.canceled || confirmation.selection !== 1) return;
  const restored = resetHudSection(player, section);
  sendMessage(player, colored(restored ? UI.success : UI.error, tr(restored ? "reset.done" : "profiles.apply_failed")));
}

async function openDetailVisibilityMenu(player) {
  const { main } = getCoreSettings(player);
  const form = new ModalFormData().title(tr("details.title"));
  for (const group of DETAIL_GROUPS) form.dropdown(tr(group.label), DETAIL_MODES.map(mode => tr("details." + mode)), {
    defaultValueIndex: Math.max(0, DETAIL_MODES.indexOf(main[group.key])),
    tooltip: tr("details.help"),
  });
  const result = await form.show(player);
  if (result.canceled) return;
  setCoreSettings(player, { main: Object.fromEntries(DETAIL_GROUPS.map((group, index) =>
    [group.key, DETAIL_MODES[result.formValues[index]] ?? "always"])) });
  sendMessage(player, tr("details.saved"));
}

async function openSettingsSearchMenu(player) {
  const routes = {
    main: openMainSettingsMenu, hud: openHudElementsMenu, block: openBlockSettingsMenu,
    entity: openEntitySettingsMenu, waila: openWailaStyleMenu, playerHud: openPlayerHudStyleMenu,
    bars: openBarsMenu, entityStyle: openEntityStyleMenu, profiles: openHudProfilesMenu,
    reset: openResetSectionMenu, details: openDetailVisibilityMenu,
  };
  let query = "";
  while (player.isValid) {
    let choice;
    try { choice = await showSettingsSearch(player, query); }
    catch (error) {
      console.warn(`[Insight search] ${error}`);
      sendMessage(player, tr("search.failed"));
      return;
    }
    if (!choice) return;
    if (choice.route === "back") return openCoreMenu(player);
    query = choice.query;
    await routes[choice.route](player);
  }
}

function canEditAliases(player) {
  return player.playerPermissionLevel === PlayerPermissionLevel.Operator;
}

async function editNamespace(player, key, currentName) {
  const saved = worldAliases.get(key);
  const form = new ModalFormData().title(key || tr("aliases.add"));
  if (!key) form.textField(tr("aliases.namespace"), "example");
  form.textField(tr("aliases.name"), "My Add-On", { defaultValue: currentName ?? "" })
    .dropdown(tr("aliases.color"), [tr("default"), colored("§9", tr("aliases.blue")), "§gMarketplace"], {
      defaultValueIndex: key ? (isMarketplace(key) ? 2 : 1) : 0,
    });
  if (saved) form.toggle(tr("aliases.remove"));
  const result = await form.submitButton(tr("profiles.save")).show(player);
  if (result.canceled || !canEditAliases(player)) return;
  const values = [...result.formValues];
  const namespace = key || values.shift().trim().toLowerCase().split(":")[0];
  const [name, color, remove] = values;
  const kind = [undefined, "standard", "marketplace"][color];
  if (worldAliases.get(namespace) !== saved ||
      !saveWorldAlias(namespace, remove ? undefined : name.trim(), kind)) {
    sendMessage(player, colored(UI.error, tr("aliases.failed")));
  }
}

async function openNamespacesMenu(player) {
  while (player.isValid) {
    const edit = canEditAliases(player);
    const form = new ActionFormData().title(tr("aliases.title"))
      .body(tr(edit ? "aliases.help" : "aliases.readonly"));
    if (edit) form.button(tr("aliases.add"), "textures/insight/menu/identifiers");
    const entries = Object.entries(getNamespaceNames())
      .filter(([key]) => key !== "minecraft")
      .sort(([a], [b]) => Number(worldAliases.has(b)) - Number(worldAliases.has(a)) || (a < b ? -1 : a > b ? 1 : 0));
    for (const [key, name] of entries) {
      form.button((isMarketplace(key) ? "§g" : "§9") + name + "§r\n" + key);
    }
    form.button(tr("back"), "textures/ui/icon_import");
    const { canceled, selection } = await form.show(player);
    if (canceled) return;
    const index = selection - Number(edit);
    if (index === entries.length) return openCoreMenu(player);
    if (edit && canEditAliases(player)) await editNamespace(player, ...(entries[index] ?? []));
  }
}

export async function openCoreMenu(player) {
  const { slots, active, modified } = getHudProfileState(player);
  const current = tr(modified ? "profiles.current_modified" : "profiles.current", { rawtext: [profileName(slots, active)] });
  const groups = [
    [
      [tr("search.title"), "ui/magnifying_glass", openSettingsSearchMenu],
      [menuButton("main_settings", "core_behavior_and_targeting"), "ui/gear", openMainSettingsMenu],
    ],
    [
      [menuButton("block_settings", "tools_tiers_and_tags"), "ui/category_icon_blocks", openBlockSettingsMenu],
      [menuButton("entity_settings", "health_families_and_tags"), "ui/icon_staffpicks", openEntitySettingsMenu],
      [menuButton("hud_elements", "durability_armor_souls_and_saturation"), "ui/icon_recipe_item", openHudElementsMenu],
      [menuButton("style_settings", "waila_player_hud_and_entity_details"), "ui/color_picker", openStyleSettingsMenu],
      [tr("details.title"), "ui/settings_pause_menu_icon", openDetailVisibilityMenu],
    ],
    [
      [profileStatus(tr("profiles.title"), current), "insight/menu/profiles", openHudProfilesMenu],
      [tr("reset.title"), "ui/refresh_light", openResetSectionMenu],
    ],
    [
      [menuButton("aliases.title", "aliases.detail"), "insight/menu/identifiers", openNamespacesMenu],
    ],
  ];
  const target = recipeTarget(player, getCoreSettings(player).main);
  if (target) groups[0].push(
    [tr("viewer.recipes"), "ui/icon_recipe_item", () => requestRecipes(player, target, "recipes")],
    [tr("viewer.uses"), "ui/icon_recipe_item", () => requestRecipes(player, target, "uses")],
  );
  const form = new ActionFormData().title(infoLabel("dorios_insight_core"))
    .body(mutedText("choose_the_personal_settings_group_to_edit"));
  const actions = [];
  for (const group of groups) {
    if (actions.length) form.divider();
    for (const [label, icon, action] of group) {
      form.button(label, "textures/" + icon);
      actions.push(action);
    }
  }
  const result = await form.show(player);
  if (!result.canceled) await actions[result.selection]?.(player);
}

function registerCommand(definition) {
  try {
    globalThis.DoriosAPI?.register?.command?.(definition);
  } catch (error) {
    console.warn(`[Dorios Insight Core] Failed to register command ${definition?.name}: ${error}`);
  }
}

export function initializeCoreMenu() {
  if (initialized) {
    return;
  }

  initialized = true;

  system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
    itemComponentRegistry.registerCustomComponent(INSIGHT_SETTINGS_ITEM, {
      onUse({ source }) {
        if (source?.typeId === "minecraft:player") {
          system.run(() => openCoreMenu(source));
        }
      },
    });
  });

  world.afterEvents.playerSpawn.subscribe(({ initialSpawn, player }) => {
    if (!initialSpawn || player.hasTag(INSIGHT_SETTINGS_GRANTED_TAG)) return;
    const inventory = player.getComponent("minecraft:inventory")?.container;
    if (!inventory) return;

    // A crafted or previously granted book can satisfy the first-join grant.
    for (let slot = 0; slot < inventory.size; slot++) {
      if (inventory.getItem(slot)?.typeId === INSIGHT_SETTINGS_ITEM) {
        player.addTag(INSIGHT_SETTINGS_GRANTED_TAG);
        return;
      }
    }

    const remainder = inventory.addItem(new ItemStack(INSIGHT_SETTINGS_ITEM));
    if (!remainder) player.addTag(INSIGHT_SETTINGS_GRANTED_TAG);
  });

  registerCommand({
    name: "insightmenu",
    description: "Open Dorios Insight Core settings",
    permissionLevel: "any",
    parameters: [],
    callback(origin) {
      const player = getPlayerFromOrigin(origin);
      if (!player) {
        return;
      }

      system.run(async () => {
        await openCoreMenu(player);
      });
    }
  });

  registerCommand({
    name: "insightcore",
    description: "Open Dorios Insight Core settings",
    permissionLevel: "any",
    parameters: [],
    callback(origin) {
      const player = getPlayerFromOrigin(origin);
      if (!player) {
        return;
      }

      system.run(async () => {
        await openCoreMenu(player);
      });
    }
  });

  registerCommand({
    name: "insightbridge",
    description: "Enables or disables the StatsCore Insight bridge",
    permissionLevel: "any",
    parameters: [
      { name: "mode", type: "enum", enum: ["on", "off"], optional: true },
    ],
    callback(origin, mode) {
      const player = getPlayerFromOrigin(origin);
      if (!player) {
        return;
      }

      if (mode === undefined) {
        sendMessage(
          player,
          `§7StatsCore Insight bridge: §f${getStatsCoreInsightBridgeEnabled(player) ? "on" : "off"}`,
        );
        return;
      }

      const normalized = String(mode).trim().toLowerCase();
      if (normalized !== "on" && normalized !== "off") {
        sendMessage(player, "§cUse on or off.");
        return;
      }

      const enabled = normalized === "on";
      if (!setStatsCoreInsightBridgeEnabled(player, enabled)) {
        sendMessage(player, "§cCould not save the StatsCore Insight bridge setting.");
        return;
      }

      sendMessage(player, `§aStatsCore Insight bridge ${enabled ? "enabled" : "disabled"}.`);
    },
  });
}
