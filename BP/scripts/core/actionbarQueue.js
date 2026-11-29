import { system, world } from "@minecraft/server";
import { CHANNEL_ACTIONBAR_SECONDARY } from "./const.js";
import { sendLatchedTitle } from "./titleBus.js";

export const ACTIONBAR_QUEUE_LIFETIME_TICKS = 100;

const ACTIONBAR_KEEPALIVE_TICKS = 40;
const SECONDARY_CLEAR_REFRESH_TICKS = 80;
const MAX_QUEUE_ENTRIES = 32;

const stateByPlayer = new Map();
const secondaryDisabledByPlayer = new Set();
const secondaryAnchorByPlayer = new Map();
const retiredSecondaryByPlayer = new Map();
let sequence = 0;
let initialized = false;

function normalizeNamespace(namespace) {
  const value = String(namespace ?? "").trim().toLowerCase();
  return /^[a-z0-9_.-]+$/.test(value) ? value : "";
}

function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }

  const entries = Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`);
  return `{${entries.join(",")}}`;
}

function payloadKey(payload) {
  return typeof payload === "string"
    ? `string:${payload}`
    : `raw:${stableStringify(payload)}`;
}

function toRawtextParts(payload) {
  if (typeof payload === "string") {
    return [{ text: payload }];
  }

  if (Array.isArray(payload)) {
    return payload.flatMap(toRawtextParts);
  }

  if (Array.isArray(payload?.rawtext)) {
    return payload.rawtext;
  }

  return payload && typeof payload === "object" ? [payload] : [];
}

function compareEntries(left, right) {
  return right.priority - left.priority || right.sequence - left.sequence;
}

function selectDisplays(entries, secondaryEnabled) {
  const primary = entries.find((entry) => entry.slot !== "secondary");
  const secondary = secondaryEnabled
    ? entries.find((entry) => entry.slot === "secondary") ??
      entries.find((entry) => entry !== primary && entry.slot === "auto")
    : undefined;
  return { primary, secondary };
}

function composeSecondaryTitle(entry, anchor) {
  return {
    rawtext: [
      { text: CHANNEL_ACTIONBAR_SECONDARY + anchor },
      ...toRawtextParts(entry.payload),
    ],
  };
}

function ensurePlayerState(player) {
  const playerId = String(player?.id ?? "");
  if (!playerId) {
    return undefined;
  }

  if (!stateByPlayer.has(playerId)) {
    stateByPlayer.set(playerId, {
      player,
      entries: [],
      primaryKey: "",
      secondaryKey: "",
      primaryTick: -Infinity,
      secondaryTick: -Infinity,
    });
  }

  const state = stateByPlayer.get(playerId);
  state.player = player;
  return state;
}

function normalizeLifetimeTicks(value) {
  const ticks = Math.floor(Number(value));
  return Number.isFinite(ticks) && ticks > 0
    ? ticks
    : ACTIONBAR_QUEUE_LIFETIME_TICKS;
}

function normalizeSlot(value) {
  return value === "secondary" || value === "primary" ? value : "auto";
}

function removeExpiredEntries(state, currentTick) {
  state.entries = state.entries.filter((entry) => entry.expiresAt > currentTick);
}

function displayKey(entry) {
  return entry ? JSON.stringify([entry.namespace, entry.payloadKey]) : "";
}

function renderState(state, currentTick) {
  const { primary, secondary } = selectDisplays(
    state.entries,
    !secondaryDisabledByPlayer.has(state.player.id),
  );
  const primaryKey = displayKey(primary);
  const anchor = secondaryAnchorByPlayer.get(state.player.id) ?? "b";
  const secondaryKey = secondary ? anchor + displayKey(secondary) : "";

  if (primaryKey !== state.primaryKey ||
      (primary && currentTick - state.primaryTick >= ACTIONBAR_KEEPALIVE_TICKS)) {
    try {
      state.player.onScreenDisplay.setActionBar(
        primary ? { rawtext: toRawtextParts(primary.payload) } : "",
      );
      state.primaryKey = primaryKey;
      state.primaryTick = currentTick;
    } catch {
      // The native channel will be retried while the player is available.
    }
  }

  if (secondaryKey !== state.secondaryKey ||
      (secondary && currentTick - state.secondaryTick >= ACTIONBAR_KEEPALIVE_TICKS)) {
    sendLatchedTitle(
      state.player,
      CHANNEL_ACTIONBAR_SECONDARY,
      secondary ? composeSecondaryTitle(secondary, anchor) : CHANNEL_ACTIONBAR_SECONDARY,
    );
    if (secondary) retiredSecondaryByPlayer.delete(state.player.id);
    else retiredSecondaryByPlayer.set(state.player.id, state.player);
    state.secondaryKey = secondaryKey;
    state.secondaryTick = currentTick;
  }
}

/**
 * Sends or refreshes one message in the cooperative actionbar queue.
 *
 * Explicit slots retain their hierarchy. Untargeted messages may overflow to
 * the secondary line. A publisher updates one entry per slot; a refresh of
 * identical content extends its life without changing its order.
 *
 * @param {import("@minecraft/server").Player} player
 * @param {string} namespace Stable addon/channel namespace.
 * @param {import("@minecraft/server").RawMessage|string|Array<import("@minecraft/server").RawMessage|string>} payload
 * @param {{ lifetimeTicks?: number, slot?: "primary"|"secondary", priority?: number }} [options]
 * @returns {boolean}
 */
export function sendQueuedActionbar(
  player,
  namespace,
  payload,
  options = {},
) {
  const normalizedNamespace = normalizeNamespace(namespace);
  const state = ensurePlayerState(player);

  if (!normalizedNamespace || !state) {
    return false;
  }

  if (payload === undefined || payload === null || payload === "") {
    return clearQueuedActionbar(player, normalizedNamespace);
  }

  const currentTick = system.currentTick;
  removeExpiredEntries(state, currentTick);

  const key = payloadKey(payload);
  const slot = normalizeSlot(options.slot);
  const requestedPriority = Number(options.priority);
  const priority = Number.isFinite(requestedPriority) ? requestedPriority : 0;
  const expiresAt = currentTick + normalizeLifetimeTicks(options.lifetimeTicks);
  const existing = state.entries.find(
    (entry) => entry.namespace === normalizedNamespace && entry.slot === slot,
  );

  if (existing) {
    if (existing.payloadKey !== key || existing.priority !== priority) existing.sequence = ++sequence;
    Object.assign(existing, { payload, payloadKey: key, priority, expiresAt });
  } else {
    state.entries.push({
      namespace: normalizedNamespace,
      payload,
      payloadKey: key,
      expiresAt,
      slot,
      priority,
      sequence: ++sequence,
    });

  }
  state.entries.sort(compareEntries);
  if (state.entries.length > MAX_QUEUE_ENTRIES) state.entries.pop();

  return true;
}

/**
 * Clears all messages, or only messages owned by one namespace.
 *
 * @param {import("@minecraft/server").Player} player
 * @param {string} [namespace]
 * @returns {boolean}
 */
export function clearQueuedActionbar(player, namespace) {
  const state = ensurePlayerState(player);
  if (!state) {
    return false;
  }

  if (namespace === undefined) {
    state.entries = [];
    return true;
  }

  const normalizedNamespace = normalizeNamespace(namespace);
  if (!normalizedNamespace) {
    return false;
  }

  state.entries = state.entries.filter(
    (entry) => entry.namespace !== normalizedNamespace,
  );
  return true;
}

export function configureSecondaryActionbar(player, settings) {
  if (settings.secondaryActionbar) secondaryDisabledByPlayer.delete(player.id);
  else secondaryDisabledByPlayer.add(player.id);
  if (settings.secondaryActionbarAnchor === "waila") {
    secondaryAnchorByPlayer.set(player.id, settings.wailaMobileLayout ? "m" : "d");
  } else secondaryAnchorByPlayer.delete(player.id);
}

export function initializeActionbarQueue() {
  if (initialized) {
    return;
  }

  initialized = true;

  system.runInterval(() => {
    const currentTick = system.currentTick;

    for (const [playerId, state] of stateByPlayer) {
      removeExpiredEntries(state, currentTick);
      renderState(state, currentTick);

      if (!state.entries.length && !state.primaryKey && !state.secondaryKey) {
        stateByPlayer.delete(playerId);
      }
    }
  }, 1);

  // A menu can suspend title bindings, so repeat the clear for players
  // who had a visible secondary line, even after their active queue ended.
  system.runInterval(() => {
    for (const player of retiredSecondaryByPlayer.values()) {
      sendLatchedTitle(player, CHANNEL_ACTIONBAR_SECONDARY, CHANNEL_ACTIONBAR_SECONDARY, { keepaliveTicks: 0 });
    }
  }, SECONDARY_CLEAR_REFRESH_TICKS);

  world.afterEvents.playerLeave.subscribe((event) => {
    stateByPlayer.delete(event.playerId);
    secondaryDisabledByPlayer.delete(event.playerId);
    secondaryAnchorByPlayer.delete(event.playerId);
    retiredSecondaryByPlayer.delete(event.playerId);
  });
}
