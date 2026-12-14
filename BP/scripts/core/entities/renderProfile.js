const HEIGHTS = [
    [0.4, "tiny"], [0.7, "mini"], [1, "small"], [1.4, "medium"],
    [1.7, "short"], [2, "human"], [2.4, "tall"], [3, "high"],
    [4, "giant"], [Infinity, "huge"]
];
const PROFILES = [...HEIGHTS.map(([, name]) => name), "wide"];
// Add confirmed exceptions here only if the visual model differs from its collision box.
const MODEL_OVERRIDES = new Map();
const previews = new Map();

export function measureEntity(entity) {
    try {
        const extent = entity.getAABB().extent;
        const height = extent.y * 2;
        const width = Math.max(extent.x, extent.z) * 2;
        if (Number.isFinite(height) && height > 0) {
            return { height, width: Number.isFinite(width) && width > 0 ? width : 0 };
        }
    } catch { /* Removed entities and clients without bounds use the standard frame. */ }
    return { height: 0, width: 0 };
}

export function automaticProfile({ height, width }) {
    if (!height) return "human";
    if (width >= 1.2 && width > height * 1.35 && width <= 2) return "wide";
    // Keep oversized horizontal models within the same width budget as tall ones.
    const span = Math.max(height, width);
    return HEIGHTS.find(([limit]) => span <= limit)[1];
}

export function entityProfile(entity, viewer) {
    if (entity.typeId === "minecraft:player") return "p2";
    const preview = previews.get(viewer?.id);
    if (preview?.typeId === entity.typeId) return preview.profile;
    return MODEL_OVERRIDES.get(entity.typeId) ?? automaticProfile(measureEntity(entity));
}

export function clearEntityPreview(playerId) {
    previews.delete(playerId);
}

export function calibrateEntity(player, entity, option, system) {
    if (option === "reset") {
        clearEntityPreview(player.id);
        player.sendMessage("Insight | Entity preview reset");
        return;
    }
    if (!entity || entity.typeId === "minecraft:item" || entity.typeId === "minecraft:player") {
        player.sendMessage("Insight | Look at a mob first.");
        return;
    }
    const bounds = measureEntity(entity);
    const auto = automaticProfile(bounds);
    const current = entityProfile(entity, player);
    let profile = option || current;
    if (option === "next" || option === "prev") {
        const step = option === "next" ? 1 : -1;
        profile = PROFILES[(PROFILES.indexOf(current) + step + PROFILES.length) % PROFILES.length];
    }
    if (!PROFILES.includes(profile)) {
        player.sendMessage("Insight | entity [next, prev, reset, " + PROFILES.join(", ") + "]");
        return;
    }
    const { typeId } = entity;
    if (option) {
        const id = player.id;
        const preview = { typeId, profile };
        previews.set(id, preview);
        // A previous timeout must not clear a more recent adjustment.
        system.runTimeout(() => {
            if (previews.get(id) === preview) clearEntityPreview(id);
        }, 60 * 20);
    }
    const size = bounds.height ? bounds.width.toFixed(2) + " x " + bounds.height.toFixed(2) : "?";
    player.sendMessage("Insight | " + typeId + " | " + size + " | auto " + auto + " | " + profile);
}
