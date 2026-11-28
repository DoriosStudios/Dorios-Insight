import { ItemLockMode, ItemStack, system, world } from "@minecraft/server";

const SLOT = 35;
const MARKER = "dorios_insight:slot_preview";
const HOLD_TICKS = 2;

// A real stack stays in the inventory whenever there is space. In a full bag
// only a plain, reproducible stack can be represented by its type and count.
function plainStack(item) {
    if (!item || item.lockMode !== ItemLockMode.none || item.keepOnDeath) return false;
    return item.isStackableWith(new ItemStack(item.typeId));
}

function findStorage(container, original, selected) {
    if (!original) return { slot: SLOT };
    let plain = plainStack(original) ? SLOT : undefined;
    for (let i = SLOT - 1; i >= 0; i--) {
        if (i === selected) continue;
        const other = container.getItem(i);
        if (!other) return { slot: i };
        if (plain === undefined && plainStack(other)) plain = i;
    }
    if (plain === undefined) return;
    const displaced = container.getItem(plain);
    return { slot: plain, type: displaced.typeId, amount: displaced.amount };
}

function marker(item) {
    if (item?.lockMode !== ItemLockMode.slot) return;
    const [tag, data] = item.getLore();
    if (tag === MARKER && data) return data;
}

function inventory(player) {
    return player.getComponent("minecraft:inventory")?.container;
}

// Usually this is one slot read. Rejoining or dying can move a kept item.
function findPreview(container, record) {
    if (marker(container.getItem(SLOT)) === record.token) return SLOT;
    for (let i = 0; i < container.size; i++) {
        if (i !== SLOT && marker(container.getItem(i)) === record.token) return i;
    }
}

export function restoreBlockSlot(player, expected) {
    const saved = player.getDynamicProperty(MARKER);
    if (!saved || (expected && expected !== saved)) return;
    const record = JSON.parse(saved);
    const container = inventory(player);
    if (!container) return;
    let index = findPreview(container, record);
    if (!record.died && index === SLOT && record.slot !== SLOT &&
        container.getItem(record.slot)?.typeId === record.originalType) {
        // Move the real item back first. If the final write fails, the tagged
        // copy is still identifiable in the other slot on the next attempt.
        container.swapItems(SLOT, record.slot, container);
        index = record.slot;
    }
    const displaced = record.type ? new ItemStack(record.type, record.amount) : undefined;
    if (index !== undefined) {
        container.setItem(index, displaced);
    } else if (displaced) {
        // Another pack replaced our copy. Keep its edit and repay the plain stack.
        const remainder = container.addItem(displaced);
        if (remainder) player.dimension.spawnItem(remainder, player.location);
    }
    player.setDynamicProperty(MARKER, undefined);
}

export function onPreviewOwnerDeath(player) {
    const saved = player.getDynamicProperty(MARKER);
    if (!saved || world.gameRules.keepInventory) return;
    const record = JSON.parse(saved);
    if (record.died) return;
    // The real, relocated stack follows the usual death rules. Repay a plain
    // displaced stack at the death site. The locked copy is cleaned on respawn.
    if (record.type) player.dimension.spawnItem(new ItemStack(record.type, record.amount), player.location);
    player.setDynamicProperty(MARKER, JSON.stringify({ token: record.token, died: true }));
}

let sequence = 0;

export function captureBlockSlot(player, item) {
    restoreBlockSlot(player);
    const container = inventory(player);
    if (!container || container.size <= SLOT) return false;
    const original = container.getItem(SLOT);
    if (original?.isStackableWith(item)) return true;
    const record = findStorage(container, original, player.selectedSlotIndex);
    if (!record) return false;

    const token = `${system.currentTick}/${++sequence}`;
    const preview = item.clone();
    preview.lockMode = ItemLockMode.slot;
    preview.keepOnDeath = true;
    preview.setLore([MARKER, token]);
    const saved = JSON.stringify({ ...record, originalType: original?.typeId, token });
    player.setDynamicProperty(MARKER, saved);
    let swapped = false;
    try {
        if (record.slot !== SLOT) {
            container.swapItems(SLOT, record.slot, container);
            swapped = true;
        }
        container.setItem(SLOT, preview);
    } catch (error) {
        if (swapped) container.swapItems(SLOT, record.slot, container);
        player.setDynamicProperty(MARKER, undefined);
        throw error;
    }
    system.runTimeout(() => {
        if (player.isValid) restoreBlockSlot(player, saved);
    }, HOLD_TICKS);
    return true;
}

export function pickBlockItem(block, state) {
    const previous = state.blockPick;
    const permutation = block.permutation;
    if (previous?.typeId === block.typeId && permutation.matches(previous.typeId, previous.states)) return previous;
    return state.blockPick = {
        typeId: block.typeId,
        states: permutation.getAllStates(),
        item: block.getItemStack(1, false),
        revision: (previous?.revision ?? 0) + 1
    };
}
