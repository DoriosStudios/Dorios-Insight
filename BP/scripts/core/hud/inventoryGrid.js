import { getPreviewReplacement } from "../render/blockRender.js";

// The grid reads four ASCII bytes per slot, then the layout. Preserve a
// color prefix like handCaption so a bare number never reaches a text binding.
export function encodeInventoryGrid(layout, countAt) {
    let counts = "";
    for (let slot = 9; slot <= 35; slot++) {
        const amount = countAt(slot);
        const caption = amount > 0 ? "f" + Math.min(999, amount) : "";
        counts += caption.padEnd(4, "~");
    }
    return counts + layout;
}

// JSON UI reads the layout after all 27 fields. Send a complete replacement
// even when hiding the grid, so no previous position or captions survive.
export const HIDDEN_INVENTORY_GRID = encodeInventoryGrid("off", () => 0);

export function shouldShowInventoryGrid(player, main) {
    return main.enabled !== false && (main.inventoryGrid === "always" ||
        (main.inventoryGrid === "sneak" && player.isSneaking));
}

export function readInventoryGrid(player, layout) {
    try {
        const bag = player.getComponent("minecraft:inventory")?.container;
        // WAILA may temporarily move a stack to a different slot. Sample
        // after restoration instead of publishing the intermediate order.
        if (!bag || getPreviewReplacement(player, bag)) return undefined;
        return encodeInventoryGrid(layout, slot => {
            const item = slot < bag.size ? bag.getItem(slot) : undefined;
            // Show a lone stackable item too. Equipment needs no count.
            return item && (item.amount > 1 || item.maxAmount > 1) ? item.amount : 0;
        });
    } catch {
        // Containers can become invalid during respawn or dimension changes.
        return undefined;
    }
}
