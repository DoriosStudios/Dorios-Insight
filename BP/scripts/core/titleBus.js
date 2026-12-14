import { system, world } from "@minecraft/server";
import { SLOT_CAPTURE_HOLD_TICKS } from "./render/blockRender.js";

const TITLE_OPTIONS = {
    fadeInDuration: 0,
    stayDuration: 100,
    fadeOutDuration: 0
};

const KEEPALIVE_TICKS = 40;
const PLAYER_TITLE_EVENT = "insight:title";
const PLAYER_TITLE_TIMES = {
    fadeInDuration: 10,
    stayDuration: 70,
    fadeOutDuration: 20
};

const previews = new Map();
const pendingByPlayer = new Map();
const lastByPlayer = new Map();
const visibleUntilByPlayer = new Map();
const nextSlotCaptureByPlayer = new Map();
let initialized = false;

function normalizeTitle(namespace, payload) {
    if (payload && typeof payload === "object") {
        const parts = Array.isArray(payload.rawtext) ? payload.rawtext : [payload];
        if (typeof parts[0]?.text === "string" && parts[0].text.startsWith(namespace)) return payload;
        return { rawtext: [{ text: namespace }, ...parts] };
    }
    const text = String(payload ?? "");
    return text.startsWith(namespace) ? text : `${namespace}${text}`;
}

function titleKey(title) {
    return typeof title === "string" ? title : JSON.stringify(title);
}

function subtitleKey(subtitle) {
    if (subtitle === undefined) {
        return "";
    }

    return typeof subtitle === "string" ? subtitle : JSON.stringify(subtitle);
}

function enqueue(player, namespace, title, subtitle, options) {
    const playerId = player.id;
    let queue = pendingByPlayer.get(playerId);
    if (!queue) {
        queue = [];
        pendingByPlayer.set(playerId, queue);
    }
    const existingIndex = queue.findIndex((entry) => entry.namespace === namespace);
    const { prepareTitle, priority } = options;
    const entry = { player, namespace, title, subtitle, prepareTitle };

    if (existingIndex >= 0) {
        queue[existingIndex] = entry;
        return;
    }

    if (priority) queue.unshift(entry);
    else queue.push(entry);
}

export function sendLatchedTitle(player, namespace, payload, options = {}) {
    sendLatchedPair(player, namespace, normalizeTitle(namespace, payload), undefined, options);
}

export function sendLatchedPair(player, namespace, title, subtitle, options = {}) {
    if (!player?.id || !namespace) {
        return;
    }

    title = normalizeTitle(namespace, title);
    const now = system.currentTick;
    const lastForPlayer = lastByPlayer.get(player.id) ?? new Map();
    const nextTitleKey = titleKey(title);
    const nextSubtitleKey = subtitleKey(subtitle);
    const last = lastForPlayer.get(namespace);
    const keepaliveTicks = Number(options.keepaliveTicks ?? KEEPALIVE_TICKS);

    if (
        last
        && last.titleKey === nextTitleKey
        && last.subtitleKey === nextSubtitleKey
        && now - last.tick < keepaliveTicks
    ) {
        return;
    }

    lastForPlayer.set(namespace, {
        title: options.prepareTitle ? undefined : title,
        subtitle,
        titleKey: nextTitleKey,
        subtitleKey: nextSubtitleKey,
        tick: now
    });
    lastByPlayer.set(player.id, lastForPlayer);
    enqueue(player, namespace, title, subtitle, options);
}

export function clearLatched(player, namespace) {
    sendLatchedPair(player, namespace, namespace, "");
}

function titleTicks(value, defaultValue) {
    return Number.isFinite(value) ? Math.min(2147483647, Math.max(0, Math.trunc(value))) : defaultValue;
}

function isTitleText(text) {
    return typeof text === "string" || (text !== null && typeof text === "object");
}

export function showPlayerTitle(player, title, options = {}) {
    if (!player?.id || !isTitleText(title)) return false;
    if (title === "") return clearPlayerTitle(player);

    const fadeInDuration = titleTicks(options.fadeInDuration, PLAYER_TITLE_TIMES.fadeInDuration);
    const stayDuration = titleTicks(options.stayDuration, PLAYER_TITLE_TIMES.stayDuration);
    const fadeOutDuration = titleTicks(options.fadeOutDuration, PLAYER_TITLE_TIMES.fadeOutDuration);
    const subtitle = isTitleText(options.subtitle) ? options.subtitle : "";

    try {
        player.onScreenDisplay.setTitle(title, { fadeInDuration, stayDuration, fadeOutDuration, subtitle });
        // Keep the final frame available until the client can finish the native fade.
        visibleUntilByPlayer.set(player.id, system.currentTick + fadeInDuration + stayDuration + fadeOutDuration + 1);
        return true;
    } catch {
        return false;
    }
}

export function getPlayerTitleEndTick(player) {
    return visibleUntilByPlayer.get(player.id) ?? 0;
}

export function updatePlayerSubtitle(player, subtitle) {
    if (!isTitleText(subtitle) || !(visibleUntilByPlayer.get(player?.id) > system.currentTick)) return false;
    try {
        player.onScreenDisplay.updateSubtitle(subtitle);
        return true;
    } catch {
        return false;
    }
}

export function clearPlayerTitle(player) {
    if (!player?.id) return false;
    try {
        player.onScreenDisplay.setTitle("");
        visibleUntilByPlayer.delete(player.id);
        return true;
    } catch {
        return false;
    }
}

function receivePlayerTitle(event) {
    const request = JSON.parse(event.message);
    if (!request || typeof request !== "object" || Array.isArray(request)) return;

    const actor = event.sourceEntity;
    const player = actor?.typeId === "minecraft:player"
        ? actor
        : typeof request.playerId === "string" ? world.getEntity(request.playerId) : undefined;
    if (player?.typeId !== "minecraft:player") return;

    if (request.clear === true) {
        clearPlayerTitle(player);
    } else if (request.title !== undefined) {
        showPlayerTitle(player, request.title, request);
    } else {
        updatePlayerSubtitle(player, request.subtitle);
    }
}

// A preview owns only this player's display. Producers keep coalescing real
// updates in the normal queue. Never run inventory capture for sample frames.
export function startHudPreview(player, frames, ticks) {
    stopHudPreview(player);
    const start = system.currentTick;
    const animated = frames.find(frame => frame.refresh);
    previews.set(player.id, { player, frames, animated, start, index: 0, until: start + ticks });
}

export function stopHudPreview(player) {
    const preview = previews.get(player.id);
    if (!preview) return;
    previews.delete(player.id);
    const queue = pendingByPlayer.get(player.id);
    const last = lastByPlayer.get(player.id);
    for (const frame of preview.frames.slice(0, preview.index)) {
        const { namespace, reset = "", resetSubtitle = "" } = frame;
        if (queue?.some(entry => entry.namespace === namespace)) continue;
        const real = last?.get(namespace);
        enqueue(player, namespace, real?.title ?? reset, real?.subtitle ?? resetSubtitle, {});
        if (!real?.title) last?.delete(namespace);
    }
}

function tickPreviews(tick) {
    for (const [id, preview] of previews) {
        if (tick >= preview.until) {
            stopHudPreview(preview.player);
            continue;
        }
        if (visibleUntilByPlayer.has(id)) continue;
        const initial = preview.frames[preview.index];
        const frame = initial ?? preview.animated;
        const elapsed = tick - preview.start;
        if (!frame || (!initial && elapsed % 5 !== 0)) continue;
        try {
            // Reuse the original channel so teardown restores it exactly once.
            const title = frame.refresh ? frame.refresh(elapsed) : frame.title;
            preview.player.onScreenDisplay.setTitle(normalizeTitle(frame.namespace, title), {
                ...TITLE_OPTIONS, subtitle: frame.subtitle ?? ""
            });
            if (initial) preview.index++;
        } catch {
            stopHudPreview(preview.player);
        }
    }
}

export function clearTitleBusPlayer(playerId) {
    previews.delete(playerId);
    pendingByPlayer.delete(playerId);
    lastByPlayer.delete(playerId);
    visibleUntilByPlayer.delete(playerId);
    nextSlotCaptureByPlayer.delete(playerId);
}

export function initializeTitleBus() {
    if (initialized) {
        return;
    }

    initialized = true;

    system.runInterval(() => {
        const tick = system.currentTick;
        for (const [playerId, until] of visibleUntilByPlayer) {
            if (tick >= until) visibleUntilByPlayer.delete(playerId);
        }
        if (previews.size) tickPreviews(tick);
        for (const [playerId, queue] of pendingByPlayer) {
            if (previews.has(playerId) || visibleUntilByPlayer.has(playerId)) continue;
            if (queue[0].prepareTitle && tick < (nextSlotCaptureByPlayer.get(playerId) ?? 0)) continue;
            const entry = queue.shift();
            if (!queue.length) {
                pendingByPlayer.delete(playerId);
            }
            // Internal channels must not inherit an entity ID or a previous player subtitle.
            const options = { ...TITLE_OPTIONS, subtitle: entry.subtitle ?? "" };

            try {
                if (entry.prepareTitle) nextSlotCaptureByPlayer.set(playerId, tick + SLOT_CAPTURE_HOLD_TICKS + 1);
                const title = normalizeTitle(entry.namespace, entry.prepareTitle ? entry.prepareTitle() : entry.title);
                entry.player.onScreenDisplay.setTitle(title, options);
            } catch {
                // UI may not be available on this tick.
            }
        }
    }, 1);

    world.afterEvents.playerLeave.subscribe((event) => {
        clearTitleBusPlayer(event.playerId);
    });

    system.afterEvents.scriptEventReceive.subscribe((event) => {
        if (event.id !== PLAYER_TITLE_EVENT) return;
        try {
            receivePlayerTitle(event);
        } catch {
            // Ignore malformed requests and disconnected targets.
        }
    });
}
