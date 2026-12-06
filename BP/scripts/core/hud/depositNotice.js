import { ItemStack, ScriptEventSource, system, world } from "@minecraft/server";
import { CHANNEL_DEPOSIT } from "../const.js";
import { captureBlockSlot } from "../render/blockRender.js";
import { sendLatchedPair } from "../titleBus.js";

const DISCOVER = "insight:deposit_notice_discover_v1";
const READY = "insight:deposit_notice_ready_v1";
const NOTICE = "insight:deposit_notice_v1";
const DISPLAY_TICKS = 70;
const MAX_ROWS = 5;
const players = new Map();

function layout(state) {
    const ranks = "ABCDE".slice(0, state.rows.length).padEnd(MAX_ROWS, "-");
    return `${state.rows[0]?.slot ?? 0}${ranks}`;
}

function scheduleFrame(player, state) {
    if (state.scheduled) return;
    state.scheduled = true;
    sendLatchedPair(player, CHANNEL_DEPOSIT, CHANNEL_DEPOSIT, undefined, {
        keepaliveTicks: 0,
        priority: true,
        prepareTitle() {
            state.scheduled = false;
            const now = system.currentTick;
            while (state.rows[0]?.expiresAt <= now) state.rows.shift();
            const notice = state.pending.shift();
            if (!notice) return `${CHANNEL_DEPOSIT}x:${layout(state)}n|`;

            const slot = state.nextSlot;
            state.nextSlot = (slot + 1) % MAX_ROWS;
            if (state.rows.length === MAX_ROWS) state.rows.shift();
            const row = { slot, expiresAt: now + DISPLAY_TICKS };
            state.rows.push(row);
            let phase = "n";
            try {
                if (captureBlockSlot(player, new ItemStack(notice.type))) {
                    phase = state.phases[slot] === "a" ? "b" : "a";
                    state.phases[slot] = phase;
                }
            } catch {
                // The message can still be shown if the inventory cannot provide an icon.
            }
            system.runTimeout(() => {
                if (player.isValid && state.rows.includes(row)) scheduleFrame(player, state);
            }, DISPLAY_TICKS);
            if (state.pending.length) {
                system.run(() => {
                    if (player.isValid && state.pending.length) scheduleFrame(player, state);
                });
            }
            return {
                rawtext: [
                    { text: `${CHANNEL_DEPOSIT}${slot}:${layout(state)}${phase}|×${notice.amount} ` },
                    notice.name ? { text: notice.name } : { translate: notice.translate },
                ],
            };
        },
    });
}

function enqueue(event) {
    const { playerId, type, name, translate, amount } = JSON.parse(event.message);
    if (typeof playerId !== "string" || typeof type !== "string" || typeof translate !== "string" ||
        !Number.isSafeInteger(amount) || amount <= 0) return;
    const player = world.getEntity(playerId);
    if (player?.typeId !== "minecraft:player") return;
    let state = players.get(playerId);
    if (!state) {
        state = { pending: [], rows: [], phases: [], nextSlot: 0, scheduled: false };
        players.set(playerId, state);
    }
    if (state.pending.length === MAX_ROWS) state.pending.shift();
    state.pending.push({ type, name, translate, amount });
    scheduleFrame(player, state);
}

export function initializeDepositNotices() {
    system.afterEvents.scriptEventReceive.subscribe(event => {
        if (event.sourceType !== ScriptEventSource.Server) return;
        if (event.id === DISCOVER) {
            system.sendScriptEvent(READY, "1");
        } else if (event.id === NOTICE) {
            try {
                enqueue(event);
            } catch {
                // A disconnected player or malformed notice cannot be displayed.
            }
        }
    }, { namespaces: ["insight"] });
    world.afterEvents.playerLeave.subscribe(({ playerId }) => players.delete(playerId));
}
