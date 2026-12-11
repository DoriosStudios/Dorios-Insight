import { rememberTamedOwnerName } from "./entities/taming.js";
import { ItemTypes, system, world } from "@minecraft/server";
import {
    ARMOR_OVERFLOW_STYLES,
    CHANNEL_WAILA,
    CORE_LIMITS,
    CORE_SETTINGS_DYNAMIC_PROPERTY,
    DEFAULT_CORE_SETTINGS,
    getWailaPositionIndex,
    PANEL_STYLES,
    isProgressBarContent,
    STAT_DISPLAY_STYLES,
    WAILA_ARMOR_BAR_STYLES,
    WAILA_HEALTH_BAR_STYLES,
    WAILA_FONT_SCALE_FIELD_LENGTH,
    WAILA_FONT_SCALE_OPTIONS,
    WAILA_POSITIONS,
    WAILA_META_FIELD_LENGTH,
    WAILA_SOURCE_FIELD_LENGTH,
    WAILA_STYLE_TEXTURE_FIELD_LENGTH,
    WAILA_TOOL_TEXTURE_FIELD_LENGTH
} from "./const.js";
import { resolvePlayerTarget, TargetKinds } from "./target.js";
import { resolveNamespaceLabel } from "./format.js";
import { composeBlockTarget } from "./blocks/general.js";
import { composeEntityTarget } from "./entities/index.js";
import { getBlockPreviewMeta, getCachedBlockPreviewMeta, isBlockCaptureDue, onPreviewOwnerDeath, pickBlockItem, restoreBlockSlot } from "./render/blockRender.js";
import { initializeActionbarQueue, configureSecondaryActionbar } from "./actionbarQueue.js";
import { initializeActionbarQueueBridge } from "./actionbarQueueBridge.js";
import { initializeCustomEffectsHud } from "./effects/titleHandler.js";
import { initializeStatsCoreActivityHud } from "./hud/statsCoreActivity.js";
import { updateDurabilityIndicator } from "./hud/durabilityIndicator.js";
import { clearBiomeNotice, createBiomeNotice, updateBiomeNotice } from "./hud/biomeNotice.js";
import { clearSoulHudAnnouncement } from "./hud/playerVitals.js";
import { initializeTitleBus, sendLatchedPair } from "./titleBus.js";

const MIN_DURABILITY_INTERVAL_TICKS = 8;
const SETTINGS_VERSION = 1;

let initialized = false;
let nextPlayerPhase = 0;
const playerSettingsCache = new Map();
const playerUpdates = new Map();

/** @typedef {import("./const.js").CoreSettings} CoreSettings */
/** @typedef {import("./const.js").MainSettings} MainSettings */

function clampNumber(value, min, max, fallback) {
    const number = Math.floor(Number(value));
    if (!Number.isFinite(number)) {
        return fallback;
    }

    return Math.min(max, Math.max(min, number));
}

function clampFloat(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
        return fallback;
    }

    return Math.round(Math.min(max, Math.max(min, number)) * 100) / 100;
}

function getNearestFontScale(value) {
    const scale = clampFloat(
        value,
        CORE_LIMITS.minFontScale,
        CORE_LIMITS.maxFontScale,
        DEFAULT_CORE_SETTINGS.main.fontScale
    );

    let nearest = WAILA_FONT_SCALE_OPTIONS[0].scale;
    let nearestDistance = Infinity;
    for (const option of WAILA_FONT_SCALE_OPTIONS) {
        const distance = Math.abs(option.scale - scale);
        if (distance < nearestDistance) {
            nearest = option.scale;
            nearestDistance = distance;
        }
    }

    return nearest;
}

function isMobilePlatform(player) {
    try {
        return player?.clientSystemInfo?.platformType === "Mobile";
    } catch {
        return false;
    }
}

function getSettingsSection(settings, key) {
    const section = settings?.[key];
    return section && typeof section === "object" ? section : settings;
}

function normalizeMainSettings(settings = {}, player) {
    const main = getSettingsSection(settings, "main");
    const mobilePlatform = isMobilePlatform(player);
    const legacyMobileLayout = typeof main.mobileLayout === "boolean"
        ? main.mobileLayout
        : undefined;

    return {
        biomeNotice: typeof main.biomeNotice === "boolean" ? main.biomeNotice : DEFAULT_CORE_SETTINGS.main.biomeNotice,
        secondaryActionbar: main.secondaryActionbar !== false,
        secondaryActionbarAnchor: main.secondaryActionbarAnchor === "bottom" ? "bottom" : DEFAULT_CORE_SETTINGS.main.secondaryActionbarAnchor,
        enabled: main.enabled !== false,
        updateIntervalTicks: clampNumber(
            main.updateIntervalTicks,
            CORE_LIMITS.minUpdateIntervalTicks,
            CORE_LIMITS.maxUpdateIntervalTicks,
            DEFAULT_CORE_SETTINGS.main.updateIntervalTicks
        ),
        maxDistance: clampNumber(
            main.maxDistance,
            CORE_LIMITS.minMaxDistance,
            CORE_LIMITS.maxMaxDistance,
            DEFAULT_CORE_SETTINGS.main.maxDistance
        ),
        panelStyleId: clampNumber(
            main.panelStyleId,
            CORE_LIMITS.minPanelStyleId,
            CORE_LIMITS.maxPanelStyleId,
            DEFAULT_CORE_SETTINGS.main.panelStyleId
        ),
        fontScale: getNearestFontScale(main.fontScale),
        wailaPosition: WAILA_POSITIONS[getWailaPositionIndex(main.wailaPosition)].id,
        mainhandDurability: main.mainhandDurability !== false,
        offhandDurability: main.offhandDurability !== false,
        armorDurability: main.armorDurability !== false,
        armorOverflow: typeof main.armorOverflow === "boolean"
            ? main.armorOverflow : DEFAULT_CORE_SETTINGS.main.armorOverflow,
        heartHudStyle: main.heartHudStyle === "cards" ? "cards" : "vanilla",
        armorOverflowStyle: ARMOR_OVERFLOW_STYLES.find(style => style.id === main.armorOverflowStyle)?.id
            ?? DEFAULT_CORE_SETTINGS.main.armorOverflowStyle,
        soulGauge: main.soulGauge !== false,
        saturationHud: typeof main.saturationHud === "boolean" ? main.saturationHud : DEFAULT_CORE_SETTINGS.main.saturationHud,
        saturationDisplayStyle: main.saturationDisplayStyle === "value" ? "value" : "overlay",
        xpLocatorLayout: ["vanilla", "left", "right", "stacked"].includes(main.xpLocatorLayout)
            ? main.xpLocatorLayout
            : DEFAULT_CORE_SETTINGS.main.xpLocatorLayout,
        progressBarContent: isProgressBarContent(main.progressBarContent) ? main.progressBarContent : DEFAULT_CORE_SETTINGS.main.progressBarContent,
        progressBarStyle: main.progressBarStyle === "plain" ? "plain" : "icons",
        wailaMobileLayout: typeof main.wailaMobileLayout === "boolean"
            ? main.wailaMobileLayout
            : legacyMobileLayout ?? mobilePlatform,
        durabilityMobileLayout: typeof main.durabilityMobileLayout === "boolean"
            ? main.durabilityMobileLayout
            : legacyMobileLayout ?? mobilePlatform
    };
}

function normalizeBlockSettings(settings = {}) {
    const block = getSettingsSection(settings, "block");

    return {
        energyContainers: typeof block.energyContainers === "boolean" ? block.energyContainers : DEFAULT_CORE_SETTINGS.block.energyContainers,
        fluidContainers: block.fluidContainers === true,
        gasContainers: block.gasContainers === true,
        overclockLevel: block.overclockLevel === true,
        machineStatus: block.machineStatus !== false,
        containerPreview: block.containerPreview === true,
        heldTool: block.heldTool !== false,
        cropGrowth: block.cropGrowth !== false,
        contextStates: block.contextStates !== false,
        blockRender: block.blockRender !== false,
        lockBlockRenderSlot: block.lockBlockRenderSlot === true,
        preferredTool: typeof block.preferredTool === "boolean" ? block.preferredTool : DEFAULT_CORE_SETTINGS.block.preferredTool,
        preferredToolDisplayStyle: block.preferredToolDisplayStyle === "text" ? "text" : DEFAULT_CORE_SETTINGS.block.preferredToolDisplayStyle,
        toolTier: block.toolTier === true,
        location: block.location === true,
        identifier: block.identifier === true,
        blockTags: block.blockTags === true,
        states: block.states === true,
        separators: typeof block.separators === "boolean" ? block.separators : DEFAULT_CORE_SETTINGS.block.separators
    };
}

function normalizeEntitySettings(settings = {}) {
  const entity = getSettingsSection(settings, "entity");
  const healthBarStyle = entity?.healthBarStyle === "cards" ? "rows" : entity?.healthBarStyle;
  const armorBarStyle = entity?.armorBarStyle === "cards" ? "rows" : entity?.armorBarStyle;
  const displayStyleIds = new Set(STAT_DISPLAY_STYLES.map((style) => style.id));
  const normalizeDisplayStyle = (value, fallback) =>
    displayStyleIds.has(value) ? value : fallback;

  return {
    entityRender: entity?.entityRender !== false,
    health: entity?.health !== false,
    maxHeartDisplayHealth: clampNumber(
      entity?.maxHeartDisplayHealth,
      CORE_LIMITS.minHeartDisplayHealth,
      CORE_LIMITS.maxHeartDisplayHealth,
      DEFAULT_CORE_SETTINGS.entity.maxHeartDisplayHealth,
    ),
    effectHearts: entity?.effectHearts !== false,
    tamingInfo: entity?.tamingInfo !== false,
    mountDetails: entity?.mountDetails !== false,
    tamedHearts: typeof entity?.tamedHearts === "boolean"
      ? entity.tamedHearts
      : entity?.animalHearts !== false,
    absorption: entity?.absorption !== false,
    hunger: entity?.hunger !== false,
    saturation: entity?.saturation !== false,
    armor: entity?.armor !== false,
    soulGauge: entity?.soulGauge !== false,
    healthBarStyle: WAILA_HEALTH_BAR_STYLES.find(({ id }) => id === healthBarStyle)?.id
      ?? DEFAULT_CORE_SETTINGS.entity.healthBarStyle,
    armorBarStyle: WAILA_ARMOR_BAR_STYLES.find(({ id }) => id === armorBarStyle)?.id
      ?? DEFAULT_CORE_SETTINGS.entity.armorBarStyle,
    soulDisplayStyle: normalizeDisplayStyle(entity?.soulDisplayStyle, DEFAULT_CORE_SETTINGS.entity.soulDisplayStyle),
    air: entity?.air !== false,
    attackDamage: typeof entity?.attackDamage === "boolean"
      ? entity.attackDamage
      : typeof entity?.attributes === "boolean" ? entity.attributes : DEFAULT_CORE_SETTINGS.entity.attackDamage,
    movementSpeed: entity?.movementSpeed === true,
    effects: entity?.effects !== false,
    maxVisibleEffects: clampNumber(
      entity?.maxVisibleEffects,
      CORE_LIMITS.minVisibleEffects,
      CORE_LIMITS.maxVisibleEffects,
      DEFAULT_CORE_SETTINGS.entity.maxVisibleEffects,
    ),
    hostile: entity?.hostile === true,
    specialInfo: entity?.specialInfo === true,
    identifier: entity?.identifier === true,
    typeFamilies: entity?.typeFamilies === true,
    tags: entity?.tags === true,
    properties: entity?.properties === true,
    separators: typeof entity?.separators === "boolean" ? entity?.separators : DEFAULT_CORE_SETTINGS.entity.separators,
    healthDisplayStyle: normalizeDisplayStyle(
      entity?.healthDisplayStyle,
      DEFAULT_CORE_SETTINGS.entity.healthDisplayStyle,
    ),
    hungerDisplayStyle: normalizeDisplayStyle(
      entity?.hungerDisplayStyle,
      DEFAULT_CORE_SETTINGS.entity.hungerDisplayStyle,
    ),
    armorAirDisplayStyle: normalizeDisplayStyle(
      entity?.armorAirDisplayStyle,
      DEFAULT_CORE_SETTINGS.entity.armorAirDisplayStyle,
    ),
    effectsDisplayStyle: entity?.effectsDisplayStyle === "duration" ? "duration" : normalizeDisplayStyle(
      entity?.effectsDisplayStyle,
      DEFAULT_CORE_SETTINGS.entity.effectsDisplayStyle,
    ),
    attributesDisplayStyle: normalizeDisplayStyle(
      entity?.attributesDisplayStyle,
      DEFAULT_CORE_SETTINGS.entity.attributesDisplayStyle,
    ),
  };
}

/**
 * @param {Partial<CoreSettings> | Record<string, unknown>} [settings]
 * @returns {CoreSettings}
 */
export function normalizeSettings(settings = {}, player) {
    return {
        main: normalizeMainSettings(settings, player),
        block: normalizeBlockSettings(settings),
        entity: normalizeEntitySettings(settings),
    };
}

function getPlayerSettingsCacheKey(player) {
    if (!player) {
        return undefined;
    }

    return String(player.id || player.name || "");
}

function readStoredSettings(source, player) {
    try {
        const raw = source?.getDynamicProperty?.(CORE_SETTINGS_DYNAMIC_PROPERTY);
        if (typeof raw === "string" && raw.length) {
            const settings = JSON.parse(raw);
            const main = getSettingsSection(settings, "main");
            // Before settings were versioned, every saved profile wrote out
            // the default refresh interval even if the player never set it.
            if (settings?.settingsVersion === undefined && main?.updateIntervalTicks === 4) {
                main.updateIntervalTicks = DEFAULT_CORE_SETTINGS.main.updateIntervalTicks;
            }
            return normalizeSettings(settings, player);
        }
    } catch {
        // Use defaults when the property is missing or malformed.
    }

    return undefined;
}

/**
 * @param {import("@minecraft/server").Player} [player]
 * @returns {CoreSettings}
 */
function loadSettings(player) {
    return readStoredSettings(player, player) ?? readStoredSettings(world, player) ?? getDefaultCoreSettings(player);
}

export function getDefaultCoreSettings(player) {
    // A registered item identifies the active pack, even before its soul scoreboard is ready.
    const main = player && ItemTypes.get("dungeons:bottle_of_souls")
        ? { progressBarContent: "xp_souls" }
        : {};
    return normalizeSettings({ main }, player);
}

/**
 * @param {import("@minecraft/server").Player | undefined} player
 * @param {Partial<CoreSettings> | Record<string, unknown>} settings
 * @returns {CoreSettings}
 */
function saveSettings(player, settings) {
    const normalized = normalizeSettings(settings, player);

    try {
        const target = player ?? world;
        target.setDynamicProperty(CORE_SETTINGS_DYNAMIC_PROPERTY, JSON.stringify({
            settingsVersion: SETTINGS_VERSION,
            ...normalized
        }));
    } catch {
        // Runtime settings still work in memory if persistence is unavailable.
    }

    const cacheKey = getPlayerSettingsCacheKey(player);
    if (cacheKey) {
        playerSettingsCache.set(cacheKey, normalized);
        configureSecondaryActionbar(player, normalized.main);
        startPlayerUpdates(player, true);
    }

    return normalized;
}

/**
 * @param {import("@minecraft/server").Player} [player]
 * @returns {CoreSettings}
 */
export function getCoreSettings(player) {
    const cacheKey = getPlayerSettingsCacheKey(player);
    if (!cacheKey) {
        return loadSettings(player);
    }

    if (!playerSettingsCache.has(cacheKey)) {
        playerSettingsCache.set(cacheKey, loadSettings(player));
    }

    return playerSettingsCache.get(cacheKey);
}

/**
 * @param {import("@minecraft/server").Player} player
 * @param {Partial<CoreSettings> | Record<string, unknown>} settings
 * @returns {CoreSettings}
 */
export function setCoreSettings(player, settings) {
    if (!settings) {
        settings = player;
        player = undefined;
    }

    const current = getCoreSettings(player);
    const hasSections = Boolean(settings?.main || settings?.block || settings?.entity);

    if (!hasSections) {
        return saveSettings(player, {
            main: {
                ...current.main,
                ...settings
            },
            block: {
                ...current.block,
                ...settings
            },
            entity: current.entity
        });
    }

    return saveSettings(player, {
        main: {
            ...current.main,
            ...settings?.main
        },
        block: {
            ...current.block,
            ...settings?.block
        },
        entity: {
            ...current.entity,
            ...settings?.entity
        }
    });
}

/** @param {MainSettings} mainSettings */
function buildStyleTextureField(mainSettings) {
    const style = PANEL_STYLES[mainSettings.panelStyleId] ?? PANEL_STYLES[0];
    return style.texture
        .slice(0, WAILA_STYLE_TEXTURE_FIELD_LENGTH)
        .padEnd(WAILA_STYLE_TEXTURE_FIELD_LENGTH, "~");
}

/** @param {MainSettings} mainSettings */
function buildFontScaleField(mainSettings) {
    const scale = getNearestFontScale(mainSettings.fontScale);
    const encodedScale = Math.round(scale * 100);
    return String(encodedScale)
        .slice(0, WAILA_FONT_SCALE_FIELD_LENGTH)
        .padEnd(WAILA_FONT_SCALE_FIELD_LENGTH, "~");
}

/** @param {MainSettings} mainSettings */
function buildWailaRoute(mainSettings) {
    const layout = mainSettings.wailaMobileLayout ? "m" : "d";
    return `${CHANNEL_WAILA}${layout}${getWailaPositionIndex(mainSettings.wailaPosition)}`;
}

function hideWaila(player, mainSettings, state) {
    if (state) state.renderedBlockPick = undefined;
    // A route without a body hides the panel and keeps the secondary bar at the chosen edge.
    sendLatchedPair(player, CHANNEL_WAILA, buildWailaRoute(mainSettings), "");
}

function normalizeRawtextParts(parts) {
    if (!Array.isArray(parts)) {
        return [];
    }

    return parts.filter((part) => {
        if (!part || typeof part !== "object") {
            return false;
        }

        return typeof part.text === "string" || typeof part.translate === "string";
    });
}

/**
 * @param {Array<object>} parts
 * @param {MainSettings} mainSettings
 */
function buildWailaRawMessage(parts, mainSettings, meta, source, toolIcon = "", toolStatus = "-") {
    const rawtext = normalizeRawtextParts(parts);

    if (!rawtext.length) {
        return {
            rawtext: [{ text: buildWailaRoute(mainSettings) }]
        };
    }

    const sourceField = source.slice(0, WAILA_SOURCE_FIELD_LENGTH).padEnd(WAILA_SOURCE_FIELD_LENGTH, "~");
    const metaField = String(meta || "default:")
        .slice(0, WAILA_META_FIELD_LENGTH)
        .padEnd(WAILA_META_FIELD_LENGTH, "~");
    const toolTexture = toolIcon ? (toolIcon.startsWith("textures/") ? toolIcon : `textures/items/${toolIcon}`) : "";
    const toolField = toolTexture.slice(0, WAILA_TOOL_TEXTURE_FIELD_LENGTH).padEnd(WAILA_TOOL_TEXTURE_FIELD_LENGTH, "~");

    return {
        rawtext: [
            { text: `${buildWailaRoute(mainSettings)}${buildStyleTextureField(mainSettings)}${buildFontScaleField(mainSettings)}${metaField}${sourceField}${toolField}${toolStatus}` },
            ...rawtext
        ]
    };
}

/** @param {CoreSettings} settings */
function sendTargetMessage(player, settings, state) {
    const target = resolvePlayerTarget(player, settings.main);
    const showContainerPreview = target.kind === TargetKinds.Block && settings.block.containerPreview && player.isSneaking;
    if (!showContainerPreview) state.containerPreview = undefined;

    if (target.kind === TargetKinds.Entity) {
        state.renderedBlockPick = undefined;
        const entityTarget = composeEntityTarget(target.entity, settings.entity, player);
        const shouldRenderEntity = settings.entity.entityRender && entityTarget.canRender && entityTarget.entityId;
        const renderMeta = shouldRenderEntity
            ? `entity:${entityTarget.renderHeightClass}:${entityTarget.entityId}`
            : "default:";
        const title = buildWailaRawMessage(entityTarget.rawtext, settings.main, renderMeta, entityTarget.namespaceLabel);
        const subtitle = shouldRenderEntity ? { rawtext: [{ text: entityTarget.entityId }] } : "";
        sendLatchedPair(player, CHANNEL_WAILA, title, subtitle);
        return;
    }

    if (target.kind === TargetKinds.Block) {
        const preview = showContainerPreview
            ? { cache: state.containerPreview ??= {}, tick: system.currentTick }
            : undefined;
        const { rawtext, toolIcon, toolStatus } = composeBlockTarget(target.block, settings.block, preview, player);
        const source = resolveNamespaceLabel(target.block.typeId);
        const message = meta => buildWailaRawMessage(rawtext, settings.main, meta, source, toolIcon, toolStatus);
        let pick;
        if (settings.block.blockRender) {
            try { pick = pickBlockItem(target.block, state); } catch { /* The block label is still available. */ }
        }
        if (!pick?.item) {
            state.renderedBlockPick = undefined;
            return sendLatchedPair(player, CHANNEL_WAILA, message("default:"), "");
        }

        const lockSlot = settings.block.lockBlockRenderSlot;
        if (!isBlockCaptureDue(player, state, pick, lockSlot)) {
            if (state.renderedBlockPick !== pick) state.renderedBlockPick = undefined;
            return sendLatchedPair(player, CHANNEL_WAILA, message(getCachedBlockPreviewMeta(state, pick)), "", {
                keepaliveTicks: Infinity
            });
        }

        // Pulse the slot only when the title that captures it actually goes out.
        return sendLatchedPair(player, CHANNEL_WAILA, message("block:pending"), "", {
            keepaliveTicks: 0,
            prepareTitle: () => message(getBlockPreviewMeta(player, state, pick, lockSlot)),
        });
    }

    return hideWaila(player, settings.main, state);
}

function stopPlayerUpdates(playerId) {
    const state = playerUpdates.get(playerId);
    if (!state) {
        return;
    }

    system.clearRun(state.job);
    playerUpdates.delete(playerId);
}

function startPlayerUpdates(player, settingsChanged = false) {
    const previousState = playerUpdates.get(player.id);
    if (previousState && !settingsChanged) return;
    if (previousState) stopPlayerUpdates(player.id);

    const settings = getCoreSettings(player);
    const biomeEnabled = settings.main.enabled && settings.main.biomeNotice;
    if (!biomeEnabled && previousState?.biome) clearBiomeNotice(player);
    if (!settings.main.enabled) {
        hideWaila(player, settings.main);
        if (settingsChanged) {
            updateDurabilityIndicator(player, {
                ...settings.main,
                mainhandDurability: false,
                offhandDurability: false,
                armorDurability: false
            });
        }
        return;
    }

    // Players with the same refresh interval should not all do raycasts on the same tick.
    let delay = 1;
    if (!settingsChanged) {
        const interval = settings.main.updateIntervalTicks;
        const phase = nextPlayerPhase++ % interval;
        const firstTickPhase = (system.currentTick + 1) % interval;
        delay += (phase + interval - firstTickPhase) % interval;
    }
    const state = {
        nextWaila: system.currentTick + delay,
        nextDurability: system.currentTick + delay,
        blockCaptureTick: previousState?.blockCaptureTick,
        iconPhase: previousState?.iconPhase,
        biome: biomeEnabled ? previousState?.biome ?? createBiomeNotice(system.currentTick + delay) : undefined,
        job: system.runTimeout(() => updatePlayer(player, state), delay)
    };
    playerUpdates.set(player.id, state);
}

function updatePlayer(player, state) {
    if (playerUpdates.get(player.id) !== state) {
        return;
    }

    const settings = getCoreSettings(player);
    const now = system.currentTick;
    const wailaInterval = settings.main.updateIntervalTicks;

    if (now >= state.nextWaila) {
        state.nextWaila = now + wailaInterval;
        try {
            sendTargetMessage(player, settings, state);
        } catch {
            hideWaila(player, settings.main, state);
        }
    }

    if (now >= state.nextDurability) {
        state.nextDurability = now + Math.max(MIN_DURABILITY_INTERVAL_TICKS, wailaInterval);
        try {
            updateDurabilityIndicator(player, settings.main);
        } catch {
            // Try again on the next durability update if the player's UI is unavailable.
        }
    }

    const nextBiome = state.biome ? updateBiomeNotice(player, state.biome, now) : Infinity;
    const nextUpdate = Math.min(state.nextWaila, state.nextDurability, nextBiome);
    state.job = system.runTimeout(() => updatePlayer(player, state), nextUpdate - now);
}

export function initializeGlobalPlayerInterval() {
    if (initialized) {
        return;
    }

    initialized = true;

    initializeTitleBus();
    initializeActionbarQueue();
    initializeActionbarQueueBridge();
    initializeStatsCoreActivityHud();
    initializeCustomEffectsHud();
    world.afterEvents.playerSpawn.subscribe(({ player }) => {
        rememberTamedOwnerName(player);
        restoreBlockSlot(player);
        const state = playerUpdates.get(player.id);
        if (state) state.renderedBlockPick = undefined;
        configureSecondaryActionbar(player, getCoreSettings(player).main);
        startPlayerUpdates(player);
    });
    world.afterEvents.playerDimensionChange.subscribe(({ player }) => {
        const state = playerUpdates.get(player.id);
        if (state) state.renderedBlockPick = undefined;
    });
    world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
        if (deadEntity?.isValid && deadEntity.typeId === "minecraft:player") {
            onPreviewOwnerDeath(deadEntity);
        }
    });
    world.afterEvents.playerLeave.subscribe(({ playerId }) => {
        clearSoulHudAnnouncement(playerId);
        stopPlayerUpdates(playerId);
        playerSettingsCache.delete(playerId);
    });
    world.afterEvents.worldLoad.subscribe(() => {
        for (const player of world.getAllPlayers()) {
            rememberTamedOwnerName(player);
            restoreBlockSlot(player);
            configureSecondaryActionbar(player, getCoreSettings(player).main);
            startPlayerUpdates(player);
        }
    });
}
