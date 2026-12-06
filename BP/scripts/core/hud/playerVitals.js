import { GameMode, system, world } from "@minecraft/server";
import { isProgressBarAvailable } from "./progressBars.js";
import { readEntityComponent, readField } from "../entities/components.js";

export const VITALS_CHANNEL = "insight_vitals:";
const HEARTS_PER_ROW = 20;
const MAX_HEART_CARDS = 4;
const HEART_CARD_SPACING = 3;
const SOUL_HUD_EVENT = "insight:soul_hud_v1";
const SOUL_HUD_REFRESH_TICKS = 100;
const soulHudAnnouncements = new Map();
const ARMOR_SLOTS = ["Head", "Chest", "Legs", "Feet"];
const EMPTY_SOULS = "s--~~~~~~~";
const EMPTY_HEART_CARD = "e00r00g00";
const EMPTY_HEARTS = "h0" + EMPTY_HEART_CARD.repeat(MAX_HEART_CARDS);
const EMPTY_SATURATION_SLOTS = "nnnnnnnnnn";
const EMPTY_SATURATION = "t---~~~~" + EMPTY_SATURATION_SLOTS;
const XP_LOCATOR_ROUTE = new Map([["left", "x1"], ["right", "x2"], ["stacked", "x3"]]);
const DEFAULT_XP_LOCATOR_ROUTE = "x0";
const EMPTY_RESOURCE_CLIP = "2000";
const EMPTY_MANA = "m0" + EMPTY_RESOURCE_CLIP;
const PROGRESS_ROUTES = ["p0", "p1", "p5", "p3", "p6", "p2", "p7", "p4"];
export const EMPTY_VITALS = EMPTY_SOULS + EMPTY_HEARTS + EMPTY_SATURATION + DEFAULT_XP_LOCATOR_ROUTE
    + "p0" + EMPTY_MANA + EMPTY_RESOURCE_CLIP + "v0";

function field(prefix, value) {
    return prefix + String(value).padStart(2, "0");
}

export function readSouls(player, equippable) {
    try {
        const objective = world.scoreboard?.getObjective("soulGauge");
        if (!objective) return undefined;

        let score;
        try {
            score = objective.getScore(player);
        } catch {
            // A world with the Dungeons pack can have players without a score yet.
            score = 0;
        }
        const souls = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
        const hasBagSet = souls <= 100 && ARMOR_SLOTS.every((slot) => {
            const item = equippable?.getEquipment(slot);
            return item && (item.hasTag("dungeons:bag_o_souls") ||
                item.getDynamicProperty("dungeons:gild_bag_o_souls"));
        });
        const capacity = souls > 100 || hasBagSet ? 200 : 100;
        const current = Math.min(souls, capacity);
        return { current, capacity };
    } catch {
        return undefined;
    }
}

function encodeResourceClip(current, capacity) {
    const ratio = Math.min(1, Math.max(0, current / capacity));
    // Keep the four-digit wire format. The resource pack uses its first three digits to pick a frame.
    return String(2000 - Math.round(ratio * 1000));
}

function readInsanityFrame(player) {
    try {
        // Foreboding publishes each player's percentage in hundredths.
        const score = world.scoreboard.getObjective("zx:insanity")?.getScore(player);
        if (Number.isFinite(score)) {
            // The fourth character enables the independent Insanity lane.
            return encodeResourceClip(score, 10000).slice(0, 3) + "i";
        }
    } catch {
        // The objective can exist before Foreboding has registered this player.
    }
}

function encodeMana(player) {
    try {
        const scoreboard = world.scoreboard;
        const capacity = scoreboard.getObjective("dorios:mana_max")?.getScore(player);
        const balance = scoreboard.getObjective("dorios:mana");
        if (!Number.isFinite(capacity) || capacity <= 0 || !balance) return EMPTY_MANA;
        const current = balance.getScore(player) ?? 0;
        return Number.isFinite(current) ? "m1" + encodeResourceClip(current, capacity) : EMPTY_MANA;
    } catch {
        return EMPTY_MANA;
    }
}

export function readHeartLayout(player, style) {
    const fallback = { payload: EMPTY_HEARTS, armorGap: 0 };
    try {
        const health = player.getComponent("minecraft:health");
        const max = health?.effectiveMax;
        const current = health?.currentValue;
        if (!Number.isFinite(max) || max <= 0) return fallback;

        const absorptionComponent = readEntityComponent(player, "minecraft:absorption");
        const absorptionValue = absorptionComponent?.currentValue ?? absorptionComponent?.value;
        const absorptionEffect = player.getEffect("minecraft:absorption");
        const knowsAbsorption = Number.isFinite(absorptionValue);
        const gold = knowsAbsorption
            ? Math.max(0, Math.ceil(absorptionValue))
            : 0;
        // If the balance is unavailable, reserve room for the effect's capacity.
        // Only the native heart renderer can display the actual gold hearts in that case.
        const amplifier = absorptionEffect?.amplifier;
        const nativeGoldSpace = !knowsAbsorption && Number.isFinite(amplifier)
            ? Math.max(0, (amplifier + 1) * 4)
            : gold;
        const extraRows = Math.ceil((Math.ceil(max) + nativeGoldSpace) / HEARTS_PER_ROW) - 1;
        fallback.armorGap = Math.min(8, Math.max(0, extraRows)) * 10;
        // An effect's amplifier is capacity, not the current remaining absorption.
        if (style !== "cards" || !Number.isFinite(current) || (absorptionEffect && !knowsAbsorption) ||
            world.isHardcore || player.getEffect("minecraft:poison") || player.getEffect("minecraft:wither")) {
            return fallback;
        }

        let capacity = Math.ceil(max);
        let remaining = Math.min(capacity, Math.max(0, Math.ceil(current)));
        let remainingGold = gold;
        if (capacity <= HEARTS_PER_ROW && gold === 0) return fallback;
        const cardCount = Math.ceil(capacity / HEARTS_PER_ROW) + Math.ceil(gold / HEARTS_PER_ROW);
        if (cardCount > MAX_HEART_CARDS) return fallback;

        let cards = "";
        for (let i = 0; i < MAX_HEART_CARDS; i++) {
            if (capacity) {
                const empty = Math.min(HEARTS_PER_ROW, capacity);
                const filled = Math.min(empty, remaining);
                cards += field("e", empty) + field("r", filled) + "g00";
                capacity -= empty;
                remaining -= filled;
            } else {
                const amount = Math.min(HEARTS_PER_ROW, remainingGold);
                cards += "e00r00" + field("g", amount);
                remainingGold -= amount;
            }
        }
        return { payload: "h1" + cards, armorGap: (cardCount - 1) * HEART_CARD_SPACING };
    } catch {
        return fallback;
    }
}

function encodeSaturation(player, settings) {
    if (!settings.saturationHud) return EMPTY_SATURATION;
    const saturation = readEntityComponent(player, "minecraft:player.saturation");
    const value = readField(saturation, "currentValue");
    if (!Number.isFinite(value)) return EMPTY_SATURATION;

    const points = Math.min(Math.max(value, 0), 20);
    const showValue = settings.saturationDisplayStyle === "value";
    const units = Math.ceil(points);
    const full = Math.floor(units / 2);
    const half = units % 2;
    const slots = showValue
        ? EMPTY_SATURATION_SLOTS
        : ("f".repeat(full) + "h".repeat(half)).padEnd(10, "n");
    return field(showValue ? "tv" : "to", units) + points.toFixed(1).padEnd(4, "~") + slots;
}

/** Fixed fields: souls (10), hearts (38), saturation (18), locator (2), mode (2), mana (6), soul clip (4), XP artwork (2). */
export function encodeVitals(player, equippable, settings, heartLayout) {
    if (settings.enabled === false) return EMPTY_VITALS;
    const selected = (settings.progressBarContent ?? "vanilla").split("_");
    const xp = selected.includes("xp");
    const showSouls = selected.includes("souls");
    const soulBalance = (showSouls || settings.soulGauge !== false) && isProgressBarAvailable("souls")
        ? readSouls(player, equippable) : undefined;
    const hasSoulLane = showSouls && Boolean(soulBalance);
    const soulFrame = hasSoulLane ? encodeResourceClip(soulBalance.current, soulBalance.capacity) : EMPTY_RESOURCE_CLIP;
    const souls = soulBalance
        // Only the standalone strip displays text. A selected Soul lane uses those bytes for its independent frame.
        ? field(hasSoulLane ? "b" : "s", Math.ceil(soulBalance.current * 20 / soulBalance.capacity))
            + (hasSoulLane ? soulFrame.slice(0, 3) : `${soulBalance.current}/${soulBalance.capacity}`).padEnd(7, "~")
        : EMPTY_SOULS;
    const hearts = heartLayout?.payload ??
        (settings.heartHudStyle === "cards" ? readHeartLayout(player, "cards").payload : EMPTY_HEARTS);
    const xpRoute = XP_LOCATOR_ROUTE.get(settings.xpLocatorLayout) ?? DEFAULT_XP_LOCATOR_ROUTE;
    const mana = selected.includes("mana") && isProgressBarAvailable("mana") ? encodeMana(player) : EMPTY_MANA;
    const insanityFrame = selected.includes("insanity") && isProgressBarAvailable("insanity") ? readInsanityFrame(player) : undefined;
    const hasMana = mana !== EMPTY_MANA;
    const hasLastLane = hasSoulLane || insanityFrame !== undefined;
    // Index bits: XP, Mana, and the space used by Souls/Insanity. Keep the original p0–p6 routes.
    const route = PROGRESS_ROUTES[Number(xp) + 2 * Number(hasMana) + 4 * Number(hasLastLane)];
    const manaField = settings.progressBarStyle === "plain" ? mana.slice(0, -1) + "n" : mana;
    return souls + hearts + encodeSaturation(player, settings) + xpRoute + route + manaField
        + (insanityFrame ?? soulFrame) + (route === "p0" ? "v0" : "v1");
}

export function clearSoulHudAnnouncement(playerId) {
    soulHudAnnouncements.delete(playerId);
}

/** A Dungeons HUD adapter can subscribe to this short-lived, per-player claim. */
export function announceSoulHud(player, vitals) {
    const playerId = player.id;
    const previous = soulHudAnnouncements.get(playerId);
    if (vitals.startsWith(EMPTY_SOULS) && previous === undefined) return;

    try {
        const mode = player.getGameMode();
        const active = !vitals.startsWith(EMPTY_SOULS) && (mode === GameMode.Survival || mode === GameMode.Adventure);
        if (!active && previous === undefined) return;

        const now = system.currentTick;
        if (active && previous !== undefined && now - previous < SOUL_HUD_REFRESH_TICKS) return;

        system.sendScriptEvent(SOUL_HUD_EVENT, JSON.stringify({ playerId, active }));
        if (active) {
            soulHudAnnouncements.set(playerId, now);
        } else {
            soulHudAnnouncements.delete(playerId);
        }
    } catch {
        // If the announcement fails, the other HUD can resume when its claim expires.
    }
}
