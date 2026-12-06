import { splitTypeId, toTitleWords } from "../format.js";
import { getPlayerTitleEndTick, sendLatchedPair } from "../titleBus.js";
import {
    COLD_BIOMES, HOT_DRY_BIOMES, HUMID_BIOMES, VANILLA_BIOME_ALIASES, VANILLA_BIOME_NAMES
} from "./biomeCatalog.js";

const CHANNEL = "insight_biome:";
const SAMPLE_TICKS = 16;
const FADE_IN_STEP_TICKS = 2;
const STAY_TICKS = 38;
const FADE_OUT_STEP_TICKS = 2;
const OPACITY_LEVELS = 6;

export function createBiomeNotice(firstTick) {
    return { nextSample: firstTick };
}

function observeBiome(player, state) {
    try {
        const { dimension, location } = player;
        const { id: dimensionId } = dimension;
        const x = Math.floor(location.x);
        const y = Math.floor(location.y);
        const z = Math.floor(location.z);
        const last = state.observed;
        if (last?.dimensionId === dimensionId && last.x === x && last.y === y && last.z === z) {
            return last;
        }
        const biome = dimension.getBiome({ x, y, z });
        const biomeId = biome?.id;
        if (!biomeId) return undefined;
        return { x, y, z, biome, biomeId, dimensionId, dimensionKey: dimension.localizationKey };
    } catch {
        // A player can be between dimensions or still waiting for a chunk.
        return undefined;
    }
}

function sameBiome(a, b) {
    return a?.dimensionId === b?.dimensionId && a?.biomeId === b?.biomeId;
}

function biomeAppearance({ biome, biomeId, dimensionId }) {
    const { namespace, id } = splitTypeId(biomeId);
    const vanilla = namespace === "minecraft";
    const name = VANILLA_BIOME_ALIASES.get(id) ?? id;
    const label = vanilla && VANILLA_BIOME_NAMES.has(name)
        ? { translate: "ui.dorios.insight.biome." + name }
        : biome.localizationKey ? { translate: biome.localizationKey } : { text: toTitleWords(id) };
    let tint = "";
    if (dimensionId === "minecraft:the_end") tint = "§5";
    else if (dimensionId === "minecraft:nether") tint = "§c";
    else if (vanilla) {
        if (COLD_BIOMES.has(id)) tint = "§b";
        else if (HOT_DRY_BIOMES.has(id)) tint = "§6";
        else if (HUMID_BIOMES.has(id)) tint = "§a";
    }
    return { tint, label };
}

function sampleBiome(player, state) {
    const previous = state.observed;
    const area = observeBiome(player, state);
    state.observed = area;
    if (!area || sameBiome(area, state.confirmed)) return;

    // Within one dimension, confirm the same biome twice to ignore short boundary crossings.
    if (state.confirmed?.dimensionId === area.dimensionId && !sameBiome(previous, area)) return;
    state.confirmed = area;
    const { tint, label } = biomeAppearance(area);
    const subtitle = area.dimensionKey
        ? { translate: area.dimensionKey }
        : { text: toTitleWords(splitTypeId(area.dimensionId).id) };
    state.popup = { tint, label, subtitle };
}

function nextOpacity(elapsed) {
    const fadeInTicks = (OPACITY_LEVELS - 1) * FADE_IN_STEP_TICKS;
    if (elapsed < fadeInTicks) {
        const step = Math.floor(elapsed / FADE_IN_STEP_TICKS) + 1;
        return [step, step * FADE_IN_STEP_TICKS];
    }
    const fadeOutStart = fadeInTicks + STAY_TICKS;
    if (elapsed < fadeOutStart) return [OPACITY_LEVELS, fadeOutStart];
    const step = Math.floor((elapsed - fadeOutStart) / FADE_OUT_STEP_TICKS) + 1;
    return [Math.max(0, OPACITY_LEVELS - step), fadeOutStart + step * FADE_OUT_STEP_TICKS];
}

export function updateBiomeNotice(player, state, tick) {
    if (tick >= state.nextSample) {
        state.nextSample = tick + SAMPLE_TICKS;
        sampleBiome(player, state);
    }

    const popup = state.popup;
    if (!popup) return state.nextSample;
    const titleEnds = getPlayerTitleEndTick(player);
    if (titleEnds > tick && popup.started === undefined) {
        return Math.min(state.nextSample, titleEnds);
    }
    if (popup.nextFrame > tick) return Math.min(state.nextSample, popup.nextFrame);

    popup.started ??= tick;
    const [opacity, nextFrame] = nextOpacity(tick - popup.started);
    popup.nextFrame = popup.started + nextFrame;
    if (opacity === 0) {
        clearBiomeNotice(player);
        state.popup = undefined;
        return state.nextSample;
    }

    // Marker + one opacity digit + localized biome. The dimension is the paired subtitle.
    sendLatchedPair(player, CHANNEL, {
        rawtext: [{ text: CHANNEL + opacity + popup.tint }, popup.label]
    }, { rawtext: [popup.subtitle] });
    return Math.min(state.nextSample, popup.nextFrame);
}

export function clearBiomeNotice(player) {
    sendLatchedPair(player, CHANNEL, CHANNEL + "0", "");
}
