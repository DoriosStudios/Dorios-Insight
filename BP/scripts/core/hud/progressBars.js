import { ItemTypes, world } from "@minecraft/server";
import { dependenciesRegistry } from "../../DoriosAPI/dependencyChecker.js";

export function isProgressBarAvailable(bar) {
    switch (bar) {
        case "xp": return true;
        case "mana": return dependenciesRegistry.has("dorios_trinkets");
        case "souls": return Boolean(ItemTypes.get("dungeons:bottle_of_souls"));
        case "insanity": return Boolean(world.scoreboard.getObjective("zx:insanity"));
        default: return false;
    }
}
