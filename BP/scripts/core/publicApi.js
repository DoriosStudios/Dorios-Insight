import {
  ACTIONBAR_QUEUE_LIFETIME_TICKS,
  clearQueuedActionbar,
  sendQueuedActionbar,
} from "./actionbarQueue.js";
import {
  getNamespaceName,
  getNamespaceNames,
  registerIdentifiers,
  setNamespaceName,
} from "./namespaceRegistry.js";
import {
  CUSTOM_EFFECTS_MAX_VISIBLE,
  clearCustomEffects,
  removeCustomEffect,
  replaceCustomEffects,
  upsertCustomEffect,
} from "./effects/titleHandler.js";
import { getStoredInsightEntityEffects } from "./effects/store.js";
import { suggestInsightDefaults } from "./settingsBridge.js";
import { clearPlayerTitle, showPlayerTitle, updatePlayerSubtitle } from "./titleBus.js";

export function exposeInsightApi() {
  globalThis.DoriosAPI ??= {};
  globalThis.DoriosAPI.insight ??= {};

  Object.assign(globalThis.DoriosAPI.insight, {
    settings: {
      version: 1,
      suggestDefaults: suggestInsightDefaults,
    },
    title: {
      show: showPlayerTitle,
      updateSubtitle: updatePlayerSubtitle,
      clear: clearPlayerTitle,
    },
    actionbarQueue: {
      lifetimeTicks: ACTIONBAR_QUEUE_LIFETIME_TICKS,
      supportsSlots: true,
      send: sendQueuedActionbar,
      clear: clearQueuedActionbar,
    },
    effects: {
      version: 2,
      entityScoped: true,
      maxVisibleEffects: CUSTOM_EFFECTS_MAX_VISIBLE,
      getActive: getStoredInsightEntityEffects,
      upsert: upsertCustomEffect,
      remove: removeCustomEffect,
      replace: replaceCustomEffects,
      clear: clearCustomEffects,
    },
    registerIdentifiers,
    setNamespaceName,
    getNamespaceName,
    getNamespaceNames,
  });

  // Keep the first draft's API name working while integrations migrate.
  globalThis.DoriosAPI.insight.customEffects =
    globalThis.DoriosAPI.insight.effects;
}
