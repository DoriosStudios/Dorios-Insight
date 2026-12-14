import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, system, world } from "@minecraft/server";
import { isMarketplace, worldAliases } from "./namespaceRegistry.js";

const KEY = "dorios_insight:namespace_aliases_v1";
const ACTION = "utilitycraft:insight_namespace_action";
const KIND = "utilitycraft:insight_namespace_kind";
const fail = message => ({ status: CustomCommandStatus.Failure, message });

function validKey(key) {
  return typeof key === "string" && /^[a-z0-9_.-]{1,64}$/.test(key) && key !== "minecraft";
}

function validName(name) {
  return typeof name === "string" && name.length <= 61 && name.trim() && !/[\x00-\x1f§~]/.test(name);
}

// Both the command and the book check permission before calling this.
export function saveWorldAlias(key, name, kind) {
  if (!validKey(key) || (name !== undefined && !validName(name))) return false;
  const next = new Map(worldAliases);
  if (name === undefined) next.delete(key);
  else next.set(key, { name, marketplace: kind ? kind === "marketplace" : isMarketplace(key) });
  try {
    world.setDynamicProperty(KEY, next.size ? JSON.stringify([...next]) : undefined);
  } catch {
    return false;
  }
  if (name === undefined) worldAliases.delete(key);
  else worldAliases.set(key, next.get(key));
  return true;
}

function changeAlias(origin, action, namespace, displayName, kind) {
  const key = namespace.trim().toLowerCase();
  const name = displayName?.trim();
  const remove = action === "remove";
  if (!validKey(key)) return fail("Enter a custom namespace without a colon.");
  if (remove && (name || kind)) return fail("Usage: /insightnamespace remove <namespace>");
  if (!remove && !validName(name)) return fail('Enter a name of up to 61 characters. Quote names with spaces.');

  const sender = origin.sourceEntity;
  system.run(() => {
    const reply = message => {
      if (sender?.isValid) sender.sendMessage(message);
      else console.warn(message);
    };
    if (remove && !worldAliases.has(key)) return reply("No saved alias for " + key);
    if (action === "add" && worldAliases.has(key)) return reply("Alias exists. Use set to update " + key);
    if (!saveWorldAlias(key, remove ? undefined : name, kind)) return reply("Could not save the namespace.");
    const marketplace = isMarketplace(key);
    reply(remove ? "Restored default for " + key : key + " → " + (marketplace ? "§g" : "§9") + name + "§r");
  });
  return { status: CustomCommandStatus.Success };
}

export function initializeNamespaceCommands() {
  world.afterEvents.worldLoad.subscribe(() => {
    try {
      const saved = JSON.parse(world.getDynamicProperty(KEY) ?? "[]");
      for (const [key, alias] of saved) {
        if (validKey(key) && validName(alias?.name) && typeof alias.marketplace === "boolean") {
          worldAliases.set(key, alias);
        }
      }
    } catch {
      console.warn("[Insight] Could not load saved namespace aliases.");
    }
  });
  system.beforeEvents.startup.subscribe(({ customCommandRegistry: registry }) => {
    registry.registerEnum(ACTION, ["add", "set", "remove"]);
    registry.registerEnum(KIND, ["marketplace", "standard"]);
    registry.registerCommand({
      name: "utilitycraft:insightnamespace",
      description: "Customize the WAILA addon name for a namespace in this world.",
      permissionLevel: CommandPermissionLevel.GameDirectors,
      cheatsRequired: true,
      mandatoryParameters: [
        { name: ACTION, type: CustomCommandParamType.Enum },
        { name: "namespace", type: CustomCommandParamType.String },
      ],
      optionalParameters: [
        { name: "displayName", type: CustomCommandParamType.String },
        { name: KIND, type: CustomCommandParamType.Enum },
      ],
    }, changeAlias);
  });
}
