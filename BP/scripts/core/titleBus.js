import { system, world } from "@minecraft/server";

const TITLE_OPTIONS = {
    fadeInDuration: 0,
    stayDuration: 100,
    fadeOutDuration: 0
};

const KEEPALIVE_TICKS = 40;

const pendingByPlayer = new Map();
const lastByPlayer = new Map();
let initialized = false;

function normalizeTitle(namespace, payload) {
    if (payload && typeof payload === "object") {
        return payload;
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

function enqueue(player, namespace, title, subtitle, prepareTitle) {
    const playerId = player.id;
    let queue = pendingByPlayer.get(playerId);
    if (!queue) {
        queue = [];
        pendingByPlayer.set(playerId, queue);
    }
    const existingIndex = queue.findIndex((entry) => entry.namespace === namespace);
    const entry = { player, namespace, title, subtitle, prepareTitle };

    if (existingIndex >= 0) {
        queue[existingIndex] = entry;
        return;
    }

    queue.push(entry);
}

export function sendLatchedTitle(player, namespace, payload, options = {}) {
    sendLatchedPair(player, namespace, normalizeTitle(namespace, payload), undefined, options);
}

export function sendLatchedPair(player, namespace, title, subtitle, options = {}) {
    if (!player?.id || !namespace) {
        return;
    }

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
        titleKey: nextTitleKey,
        subtitleKey: nextSubtitleKey,
        tick: now
    });
    lastByPlayer.set(player.id, lastForPlayer);
    enqueue(player, namespace, title, subtitle, options.prepareTitle);
}

export function clearLatched(player, namespace) {
    sendLatchedPair(player, namespace, namespace, "");
}

export function clearTitleBusPlayer(playerId) {
    pendingByPlayer.delete(playerId);
    lastByPlayer.delete(playerId);
}

export function initializeTitleBus() {
    if (initialized) {
        return;
    }

    initialized = true;

    system.runInterval(() => {
        for (const [playerId, queue] of pendingByPlayer) {
            const entry = queue.shift();
            if (!queue.length) {
                pendingByPlayer.delete(playerId);
            }
            const options = { ...TITLE_OPTIONS };
            if (entry.subtitle !== undefined) {
                options.subtitle = entry.subtitle ?? "";
            }

            try {
                const title = entry.prepareTitle ? entry.prepareTitle() : entry.title;
                entry.player.onScreenDisplay.setTitle(title, options);
            } catch {
                // UI may not be available on this tick.
            }
        }
    }, 1);

    world.afterEvents.playerLeave.subscribe((event) => {
        clearTitleBusPlayer(event.playerId);
    });
}
