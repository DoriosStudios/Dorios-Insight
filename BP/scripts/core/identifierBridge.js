import { ScriptEventSource, system } from "@minecraft/server";
import { registerIdentifiers } from "./namespaceRegistry.js";

export function initializeIdentifierBridge() {
  system.afterEvents.scriptEventReceive.subscribe(({ id, sourceType, message }) => {
    if (id !== "insight:register_identifiers_v1" || sourceType !== ScriptEventSource.Server) return;
    try {
      registerIdentifiers(JSON.parse(message));
    } catch {
      // Ignore malformed requests from other packs.
    }
  });
}
