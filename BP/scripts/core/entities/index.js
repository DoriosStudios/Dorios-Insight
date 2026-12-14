import { entityProfile } from "./renderProfile.js";
import { collectEntityGeneral, renderEntityGeneral } from "./general.js";
import { compareEquipment } from "./compare.js";
import { getHeldFoodLines } from "./heldFood.js";

const HIDDEN_RENDER_ENTITY_TYPE_IDS = new Set([
    "minecraft:item",
]);

function shouldRenderEntity(entity) {
    return !HIDDEN_RENDER_ENTITY_TYPE_IDS.has(String(entity?.typeId || "").trim());
}

export function composeEntityTarget(entity, settings, viewer) {
    const general = collectEntityGeneral(entity, settings, viewer);
    const canRender = settings?.entityRender !== false && shouldRenderEntity(entity);

    return {
        typeId: general.typeId,
        entityId: String(entity?.id || ""),
        canRender,
        renderHeightClass: canRender ? entityProfile(entity, viewer) : undefined,
        namespaceLabel: general.namespaceLabel,
        headerText: general.headerText,
        rawtext: [...renderEntityGeneral(general, settings, viewer?.isSneaking === true), ...getHeldFoodLines(entity, viewer, settings),
            ...(settings?.compareEquipment && general.itemStack ? compareEquipment(general.itemStack, viewer) : [])],
        currentHealth: general.health?.current ?? 0,
        maxHealth: general.health?.max ?? 0
    };
}
