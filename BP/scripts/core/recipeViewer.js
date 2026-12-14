import { ScriptEventSource, system } from "@minecraft/server";
import { resolvePlayerTarget, TargetKinds } from "./target.js";

// Viewers register a unique ID, then handle only queries addressed to that ID.
const viewers = new Set();
export function initializeRecipeViewer() {
  system.afterEvents.scriptEventReceive.subscribe(({ id, sourceType, message }) => {
    if (id !== "insight:recipe_viewer_v1" || sourceType !== ScriptEventSource.Server) return;
    if (/^[a-z0-9_.-]{1,64}$/.test(message)) viewers.add(message);
  });
}

export function recipeTarget(player, main) {
  if (!viewers.size) return;
  try {
    const target = resolvePlayerTarget(player, main);
    if (target.kind !== TargetKinds.Block) return;
    const blockId = target.block.typeId;
    const itemId = target.block.getItemStack(1, false)?.typeId ?? blockId;
    return { blockId, itemId, viewer: viewers.values().next().value };
  } catch { return undefined; }
}

export function requestRecipes(player, target, mode) {
  if (!player.isValid || !viewers.has(target.viewer) || !["recipes", "uses"].includes(mode)) return;
  system.sendScriptEvent("insight:recipe_query_v1", JSON.stringify({ ...target, playerId: player.id, mode }));
}
