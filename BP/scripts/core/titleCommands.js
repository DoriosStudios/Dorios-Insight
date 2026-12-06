import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, system, world } from "@minecraft/server";
import { clearPlayerTitle, showPlayerTitle, updatePlayerSubtitle } from "./titleBus.js";

const COMMAND = "utilitycraft:titles";
const ACTION = "utilitycraft:insight_title_action";
const MAX_TITLE_TICKS = 2147483647;
const preferencesByPlayer = new Map();

function failure(message) {
    return { status: CustomCommandStatus.Failure, message };
}

function readTimings(firstArgument, stayDuration, fadeOutDuration) {
    if (!/^\d+$/.test(firstArgument ?? "")) return undefined;
    const fadeInDuration = Number(firstArgument);
    const ticks = [fadeInDuration, stayDuration, fadeOutDuration];
    if (!ticks.every(value => Number.isInteger(value) && value >= 0 && value <= MAX_TITLE_TICKS)) {
        return undefined;
    }
    return { fadeInDuration, stayDuration, fadeOutDuration };
}

function applyTitleAction(player, action, message, timings) {
    const preferences = preferencesByPlayer.get(player.id) ?? {};
    switch (action) {
        case "title":
            showPlayerTitle(player, message, preferences);
            break;
        case "subtitle":
            preferencesByPlayer.set(player.id, { ...preferences, subtitle: message });
            updatePlayerSubtitle(player, message);
            break;
        case "actionbar":
            player.onScreenDisplay.setActionBar(message);
            break;
        case "times":
            preferencesByPlayer.set(player.id, { ...preferences, ...timings });
            break;
        case "clear":
            clearPlayerTitle(player);
            break;
        case "reset":
            preferencesByPlayer.delete(player.id);
            updatePlayerSubtitle(player, "");
            break;
    }
}

function runTitleCommand(_origin, players, action, message, stay, fadeOut) {
    if (!players?.length) return failure("No players matched the target.");

    const timings = action === "times" ? readTimings(message, stay, fadeOut) : undefined;
    if (action === "times" && !timings) {
        return failure(`Usage: /${COMMAND} <players> times "<fadeIn>" <stay> <fadeOut> (non-negative ticks)`);
    }
    if (action !== "times") {
        const hasTimingArguments = stay !== undefined || fadeOut !== undefined;
        const expectsText = action === "title" || action === "subtitle" || action === "actionbar";
        if (hasTimingArguments || (expectsText ? typeof message !== "string" : message !== undefined)) {
            return failure(`Usage: /${COMMAND} <players> ${action}${expectsText ? ' "<text>"' : ""}`);
        }
    }

    // Commands run in restricted execution. Send screen updates on the next tick.
    system.run(() => {
        for (const player of players) {
            if (!player.isValid) continue;
            try {
                applyTitleAction(player, action, message, timings);
            } catch {
                // A target can disconnect between command resolution and the UI update.
            }
        }
    });
    return { status: CustomCommandStatus.Success };
}

export function initializeTitleCommands() {
    system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
        customCommandRegistry.registerEnum(ACTION, ["title", "subtitle", "actionbar", "times", "clear", "reset"]);
        customCommandRegistry.registerCommand({
            name: COMMAND,
            description: "Display titles and subtitles that stay visible alongside the Insight HUD.",
            permissionLevel: CommandPermissionLevel.GameDirectors,
            cheatsRequired: true,
            mandatoryParameters: [
                { name: "players", type: CustomCommandParamType.PlayerSelector },
                { name: ACTION, type: CustomCommandParamType.Enum },
            ],
            optionalParameters: [
                { name: "textOrFadeIn", type: CustomCommandParamType.String },
                { name: "stay", type: CustomCommandParamType.Integer },
                { name: "fadeOut", type: CustomCommandParamType.Integer },
            ],
        }, runTitleCommand);
    });
    world.afterEvents.playerLeave.subscribe(({ playerId }) => preferencesByPlayer.delete(playerId));
}
