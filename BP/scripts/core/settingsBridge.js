import { system, world } from "@minecraft/server";
import { CORE_SETTINGS_DYNAMIC_PROPERTY, isProgressBarContent } from "./const.js";
import { setCoreSettings } from "./globalPlayerInterval.js";

const DISCOVER_EVENT = "insight:integration_discover_v1";
const READY_EVENT = "insight:integration_ready_v1";
const SUGGEST_DEFAULTS_EVENT = "insight:settings_suggest_defaults_v1";
const READY_PAYLOAD = JSON.stringify({
  version: 1,
  capabilities: {
    soulHudClaim: 1,
    settingsDefaults: ["progressBarContent"],
  },
});

let initialized = false;

export function suggestInsightDefaults(player, defaults) {
  const content = defaults?.progressBarContent;
  if (!isProgressBarContent(content)) return false;

  try {
    if (!player?.isValid || player.typeId !== "minecraft:player") return false;
    if (player.getDynamicProperty(CORE_SETTINGS_DYNAMIC_PROPERTY) !== undefined ||
        world.getDynamicProperty(CORE_SETTINGS_DYNAMIC_PROPERTY) !== undefined) return false;

    setCoreSettings(player, { main: { progressBarContent: content } });
    return true;
  } catch {
    return false;
  }
}

export function initializeInsightSettingsBridge() {
  if (initialized) return;
  initialized = true;

  system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => {
    try {
      if (id === DISCOVER_EVENT) {
        system.sendScriptEvent(READY_EVENT, READY_PAYLOAD);
      } else if (id === SUGGEST_DEFAULTS_EVENT) {
        const request = JSON.parse(message);
        if (typeof request?.playerId !== "string" || !request.playerId) return;
        suggestInsightDefaults(world.getEntity(request.playerId), request.defaults);
      }
    } catch {
      // Malformed requests and disconnected players can be ignored.
    }
  });
}
