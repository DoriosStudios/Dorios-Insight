import { calibrateEntity, clearEntityPreview } from "../entities/renderProfile.js";
import { resolvePlayerTarget } from "../target.js";
import { encodeInventoryGrid, HIDDEN_INVENTORY_GRID, readInventoryGrid } from "./inventoryGrid.js";
import { crosshairText } from "./durabilityWarning.js";
import { system } from "@minecraft/server";
import {
    inventoryLayout, CHANNEL_INVENTORY, CHANNEL_ACTIONBAR_SECONDARY, CHANNEL_DEPOSIT, CHANNEL_EFFECTS,
    CHANNEL_HUD, CHANNEL_STATSCORE_ACTIVITY, CHANNEL_WAILA
} from "../const.js";
import { clearQueuedActionbar, sendQueuedActionbar } from "../actionbarQueue.js";
import { INSIGHT_EFFECT_CATALOG, EFFECTS_MAX_VISIBLE } from "../effects/catalog.js";
import { EFFECT_LAYOUT, effectLayout } from "../effects/titleHandler.js";
import { getItemDisplayName } from "../format.js";
import { getCoreSettings, buildWailaRawMessage } from "../globalPlayerInterval.js";
import { startHudPreview, stopHudPreview } from "../titleBus.js";
import { encodeDurabilityData, handCaption } from "./durabilityIndicator.js";
import { EMPTY_VITALS, VITALS_CHANNEL } from "./playerVitals.js";
import { encodeActivity } from "./statsCoreActivity.js";
import { PICKUP_LIMITS } from "./survival.js";

const DEBUG = "insight:debug";
const DURATION = 15 * 20;

// Read icons from occupied slots. Never swap items or inject stacks to obtain a preview.
function pickupFrames(player, scale) {
    const size = Math.round(scale * 4) - 2;
    const count = PICKUP_LIMITS[size];
    const bag = player.getComponent("minecraft:inventory")?.container;
    const frames = [];
    let slot = 0;
    let ages = "";
    for (let i = 0; i < count; i++) {
        let item;
        while (!item && slot < (bag?.size ?? 0)) item = bag.getItem(slot++);
        const namespace = "insight_pickups:" + i;
        const name = item ? getItemDisplayName(item) : { text: "Item " + (i + 1) };
        const icon = item ? String(slot - 1).padStart(2, "0") : "99";
        frames.push({
            namespace,
            title: { rawtext: [name, { text: "\n§7x" + (item?.amount ?? 16) + "§r" }] },
            subtitle: namespace + "ABCDE"[size] + icon,
            resetSubtitle: namespace
        });
        ages += "ABCDE"[i] + String(8 + 13 * i).padStart(2, "0");
    }
    frames.push({ namespace: "insight_pickups:t", title: ages });
    return frames;
}

function equipmentFrame(main) {
    const title = encodeDurabilityData({
        armorOverflowFirst: 20, armorOverflowSecond: 20, armorOverflowThird: 20,
        healthGap: 10, durPercent: 8, durVisible: 1, durCurLo: 80, durMaxLo: 99,
        durMaxHi: 9, durDisplayMode: 3, durIconVisible: 1,
        durReserved: main.durabilityMobileLayout ? 1 : 0
    }) + "j05210363k05400528l05240495m05091429n09210336r+68";
    const subtitle = CHANNEL_HUD + handCaption(80, 999, main.mainhandStyle, main.handColors)
        + handCaption(210, 336, main.offhandStyle, main.handColors);
    return {
        namespace: CHANNEL_HUD, title, subtitle,
        reset: encodeDurabilityData({}) + "j99000000k99000000l99000000m99000000n99000000",
        resetSubtitle: CHANNEL_HUD + "~".repeat(72)
    };
}

// Exercise each HUD channel, including optional integrations, without firing
// gameplay events or writing to the player's profile, effects or scoreboards.
export function buildDebugFrames(player, main) {
    const anchor = main.secondaryActionbarAnchor === "waila" ? (main.wailaMobileLayout ? "m" : "d") : "b";
    const frames = [
        equipmentFrame(main),
        {
            namespace: CHANNEL_WAILA,
            title: buildWailaRawMessage([{ text: "Cherry Leaves\n§7Location 12 73 56" }],
                main, "default:", "§9§o@Minecraft", "shears", "y"),
            reset: buildWailaRawMessage([], main)
        },
        {
            namespace: VITALS_CHANNEL,
            title: "s1272/120~" + "h1e20r20g00e20r12g00e00r00g00e00r00g00"
                + "to066.0~fffnnnnnnn" + "x3p3m113502000v1",
            reset: EMPTY_VITALS
        },
        { namespace: "insight_food:", title: "h16h17h18h19s06s07s08s09s10s11" },
        { namespace: "insight_capacity:", title: "§e33/36" },
        { namespace: CHANNEL_INVENTORY, reset: HIDDEN_INVENTORY_GRID, get title() { return readInventoryGrid(player, inventoryLayout(main)) ?? HIDDEN_INVENTORY_GRID; } },
        { namespace: "insight_warning:", title: crosshairText("p§e8", main.fontScale) },
        { namespace: "insight_held:", title: crosshairText("b§71 (3)", main.fontScale) },
        { namespace: "insight_biome:", title: "6§dCherry Grove", subtitle: "Overworld", reset: "0" },
        { namespace: CHANNEL_ACTIONBAR_SECONDARY, title: anchor + "Insight • 2" },
        {
            namespace: CHANNEL_STATSCORE_ACTIVITY,
            title: encodeActivity("Mining +24 XP", "Strength +2", "Level 12"),
            reset: encodeActivity("", "", "")
        },
        { namespace: CHANNEL_DEPOSIT, title: "0:0A----n|×32 Copper", reset: "x:0-----n|" },
        ...pickupFrames(player, main.fontScale),
        { namespace: CHANNEL_DEPOSIT, title: "1:0AB3--n|×16 Redstone", reset: "x:0-----n|" }
    ];
    return frames.concat(effectFrames(main.effectStyle));
}

function effectFrames(style) {
    const frames = [];
    const effects = Object.values(INSIGHT_EFFECT_CATALOG).slice(0, EFFECTS_MAX_VISIBLE);
    const samples = effects.map((effect, slot) => ({
        ...effect, currentCharges: 3, startedAt: -slot * 70, expiresAt: DURATION
    }));
    const layout = elapsed => effectLayout(style, samples, elapsed);
    frames.push({
        namespace: EFFECT_LAYOUT, title: layout(0), reset: "c",
        refresh: style === "minimal" ? layout : undefined
    });
    effects.forEach(({ name, glyph, displayMode }, slot) => {
        const prefix = CHANNEL_EFFECTS + slot + ":";
        frames.push(
            { namespace: prefix + "duration:", title: displayMode === "charges" ? "§z3/5" : "§z0:" + (59 - slot) },
            { namespace: prefix + "name:", title: name },
            { namespace: prefix + "glyph:", title: glyph }
        );
    });
    return frames;
}

export function initializeHudDebug() {
    system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity: player, message }) => {
        if (id !== DEBUG || player?.typeId !== "minecraft:player") return;
        const command = message.trim().toLowerCase();
        if (command === "entity" || command.startsWith("entity ")) {
            const option = command.slice(6).trim();
            const target = option === "reset" ? undefined : resolvePlayerTarget(player, getCoreSettings(player).main);
            calibrateEntity(player, target?.entity, option, system);
        } else if (command === "stop") {
            clearEntityPreview(player.id);
            stopHudPreview(player);
            clearQueuedActionbar(player, DEBUG);
        } else if (command === "inventory") {
            const layout = inventoryLayout(getCoreSettings(player).main);
            // Number even empty cells. This tests the HUD without writing items.
            const title = encodeInventoryGrid(layout, slot => slot - 8);
            startHudPreview(player, [{ namespace: CHANNEL_INVENTORY, title, reset: HIDDEN_INVENTORY_GRID }], DURATION);
            // Show the real captions separately, only to the caller. Wait for
            // WAILA to release any slot it was borrowing when the preview began.
            system.runTimeout(() => {
                if (!player.isValid) return;
                const actual = readInventoryGrid(player, layout);
                if (!actual) return;
                const rows = [0, 9, 18].map(start => Array.from({ length: 9 }, (_, col) => {
                    const i = (start + col) * 4;
                    return actual.slice(i + 1, i + 4).replaceAll("~", "") || "·";
                }).join("  "));
                player.sendMessage("§bInsight §7[9–35]§r\n" + rows.join("\n"));
            }, 3);
        } else if (command === "effects") {
            startHudPreview(player, effectFrames(getCoreSettings(player).main.effectStyle), DURATION);
        } else if (command === "all") {
            const frames = buildDebugFrames(player, getCoreSettings(player).main);
            startHudPreview(player, frames, DURATION);
            sendQueuedActionbar(player, DEBUG, "Insight • HUD Debug", {
                slot: "primary", priority: 999, lifetimeTicks: DURATION
            });
        }
    });
}
