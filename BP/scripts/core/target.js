export const TargetKinds = {
    None: "none",
    Block: "block",
    Entity: "entity"
};

/** @typedef {import("./const.js").MainSettings} MainSettings */

const CONTAINER_FAMILY = "utilitycraft:block_container";
const OUTLINE = "utilitycraft:block_container_outline";
const TARGET_DISTANCE_EPSILON = 0.1;

function getDistanceBetween(left, right) {
    if (!left || !right) {
        return Number.POSITIVE_INFINITY;
    }

    const dx = Number(left.x) - Number(right.x);
    const dy = Number(left.y) - Number(right.y);
    const dz = Number(left.z) - Number(right.z);

    if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dz)) {
        return Number.POSITIVE_INFINITY;
    }

    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function getBlockHitDistance(player, blockHit) {
    if (!blockHit?.block) {
        return Number.POSITIVE_INFINITY;
    }

    const origin = player.getHeadLocation?.() ?? player.location;
    const blockLocation = blockHit.block.location;
    const face = blockHit.faceLocation ?? { x: 0.5, y: 0.5, z: 0.5 };
    return getDistanceBetween(origin, {
        x: blockLocation.x + face.x,
        y: blockLocation.y + face.y,
        z: blockLocation.z + face.z
    });
}

function getEntityHitDistance(player, entityHit) {
    if (typeof entityHit?.distance === "number" && Number.isFinite(entityHit.distance)) {
        return entityHit.distance;
    }

    return getDistanceBetween(player.getHeadLocation?.() ?? player.location, entityHit?.entity?.location);
}

// UtilityCraft temporarily disables the block selection box while its container
// handles interaction. Both the container and its outline live in the owner's cell.
function resolveEntityHit(entity) {
    if (!entity || entity.isValid === false) return;
    const family = entity.getComponent("minecraft:type_family");
    if (entity.typeId === OUTLINE || family?.hasTypeFamily(CONTAINER_FAMILY)) {
        const { x, y, z } = entity.location;
        const block = entity.dimension.getBlock({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
        if (block && !block.isAir && typeof block.permutation.getState("utilitycraft:has_selection") === "boolean") {
            return { kind: TargetKinds.Block, block };
        }
        return;
    }
    if (entity.typeId === "minecraft:item" || !family?.hasTypeFamily("inanimate")) return { kind: TargetKinds.Entity, entity };
}

/**
 * @param {import("@minecraft/server").Player} player
 * @param {MainSettings} settings
 */
export function resolvePlayerTarget(player, settings) {
    const options = {
        maxDistance: Math.max(1, Number(settings?.maxDistance) || 8),
        includeLiquidBlocks: settings?.includeLiquidBlocks !== false,
        includePassableBlocks: true
    };
    let target = { kind: TargetKinds.None };
    let distance = Infinity;
    try {
        const hit = player.getBlockFromViewDirection(options);
        if (hit?.block) {
            target = { kind: TargetKinds.Block, block: hit.block };
            distance = getBlockHitDistance(player, hit);
        }
    } catch { /* The block may have unloaded. */ }

    let hits;
    try {
        hits = player.getEntitiesFromViewDirection(options);
    } catch { return target; }
    for (const hit of hits ?? []) {
        try {
            const hitDistance = getEntityHitDistance(player, hit);
            const tolerance = target.kind === TargetKinds.Block ? TARGET_DISTANCE_EPSILON : 0;
            if (hitDistance + tolerance >= distance) continue;
            const candidate = resolveEntityHit(hit.entity);
            if (candidate) {
                target = candidate;
                distance = hitDistance;
            }
        } catch { /* A short-lived outline can expire between the raycast and lookup. */ }
    }
    return target;
}
