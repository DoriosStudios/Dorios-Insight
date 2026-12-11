import { formatTypeIdToText, safeTranslateOrText } from "../format.js";
import { getEnergyLine } from "./energyContainers.js";
import { getFluidLines } from "./fluidContainers.js";
import { getGasLines } from "./gasContainers.js";
import { getOverclockLine } from "./overclockLevel.js";
import { getMachineStatusLines } from "./machineStatus.js";
import { getContainerPreviewLines } from "./containerPreview.js";
import { getBlockToolRequirements, getPreferredToolIcon, getHeldToolStatus } from "./preferredTool.js";
import { getBlockContextLines } from "./contextInfo.js";

/**
 * @typedef {object} RawTextPart
 * @property {string} [text]
 * @property {string} [translate]
 */

/** @typedef {import("../const.js").BlockSettings} BlockSettings */

function getDividerLine() {
  return { text: "\n§7--------------------§r" };
}

/**
 * @param {RawTextPart[]} rawtext
 * @param {RawTextPart[]} lines
 * @param {boolean} showSeparators
 */
function pushSection(rawtext, lines, showSeparators) {
  if (!lines.length) {
    return;
  }

  if (showSeparators) rawtext.push(getDividerLine());
  rawtext.push(...lines);
}

/**
 * @param {import("@minecraft/server").Block | undefined} block
 * @returns {RawTextPart[]}
 */
function getBlockName(block) {
  const typeId = String(block?.typeId || "").trim();
  const fallbackName = formatTypeIdToText(typeId || "minecraft:unknown");
  const localizationKey = typeof block?.localizationKey === "string" ? block.localizationKey.trim() : "";
  return [safeTranslateOrText(localizationKey, fallbackName)];
}

/**
 * @param {import("@minecraft/server").Block | undefined} block
 * @returns {string[]}
 */
function getBlockTags(block) {
  try {
    const tags = block?.getTags?.();
    if (!Array.isArray(tags)) {
      return [];
    }

    return tags.map((tag) => String(tag || "").trim()).filter((tag) => tag.length > 0);
  } catch {
    return [];
  }
}

/**
 * @param {import("@minecraft/server").Block | undefined} block
 * @returns {RawTextPart | undefined}
 */
function getBlockLocationLine(block) {
  const location = block?.location;
  if (!location) {
    return undefined;
  }

  return { text: `\n§fLocation: ${Math.floor(location.x)} ${Math.floor(location.y)} ${Math.floor(location.z)}§r` };
}

/**
 * @param {import("@minecraft/server").Block | undefined} block
 * @returns {RawTextPart | undefined}
 */
function getBlockIdentifierLine(block) {
  const typeId = String(block?.typeId || "").trim();
  if (!typeId) {
    return undefined;
  }

  return { text: `\n§7ID: ${typeId}§r` };
}

/**
 * @param {string[]} blockTags
 * @returns {RawTextPart | undefined}
 */
function getBlockTagsLine(blockTags) {
  if (!blockTags.length) {
    return undefined;
  }

  return { text: `\n§7Tags: ${blockTags.join(", ")}§r` };
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function formatStateValue(value) {
  if (typeof value === "string") {
    return value;
  }

  return String(value);
}

/**
 * @param {import("@minecraft/server").Block | undefined} block
 * @returns {RawTextPart | undefined}
 */
function getBlockStatesLine(block) {
  try {
    const states = block?.permutation?.getAllStates?.();
    if (!states || typeof states !== "object") {
      return undefined;
    }

    const stateLines = Object.entries(states)
      .filter(([stateName]) => String(stateName || "").trim().length > 0)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([stateName, value]) => `\n§7${stateName}: ${formatStateValue(value)}§r`);

    if (!stateLines.length) {
      return undefined;
    }

    return { text: stateLines.join("") };
  } catch {
    return undefined;
  }
}

function findBlockContainerEntity(block) {
  const { x, y, z } = block.location;
  return block.dimension.getEntitiesAtBlockLocation(block.location).find((entity) => {
    try {
      const position = entity.location;
      if (Math.floor(position.x) !== x || Math.floor(position.y) !== y || Math.floor(position.z) !== z) return false;
      const family = entity.getComponent("minecraft:type_family");
      return family?.hasTypeFamily("utilitycraft:block_container") || family?.hasTypeFamily("dorios:machine");
    } catch {
      return false;
    }
  });
}

/**
 * @param {import("@minecraft/server").Block | undefined} block
 * @param {BlockSettings} [settings]
 * @param {{cache: {key?: string, nextRefresh?: number, lines?: RawTextPart[]}, tick: number}} [preview]
 * @returns {{rawtext: RawTextPart[], toolIcon: string}}
 */
export function composeBlockTarget(block, settings = {}, preview, player) {
  const blockTags = getBlockTags(block);
  const tagSet = new Set(blockTags);
  const rawtext = [{ text: "§f" }, ...getBlockName(block)];
  const containerDetails = [];
  const isMachine = tagSet.has("dorios:machine");
  let containerEntity;

  function getContainerEntity() {
    if (containerEntity === undefined) {
      const hasContainer = isMachine || tagSet.has("dorios:container") ||
        typeof block?.permutation.getState("utilitycraft:has_selection") === "boolean";
      containerEntity = (hasContainer ? findBlockContainerEntity(block) : undefined) ?? null;
    }
    return containerEntity;
  }

  if (isMachine && settings.machineStatus !== false) {
    containerDetails.push(...getMachineStatusLines(block, getContainerEntity));
  }

  if (settings.energyContainers) {
    const energyLine = getEnergyLine(block);
    if (energyLine) {
      containerDetails.push(energyLine);
    }
  }

  if (settings.fluidContainers) {
    containerDetails.push(...getFluidLines(block));
  }

  if (settings.gasContainers) {
    containerDetails.push(...getGasLines(block));
  }

  if (settings.overclockLevel) {
    const overclockLine = getOverclockLine(block);
    if (overclockLine) {
      containerDetails.push(overclockLine);
    }
  }

  pushSection(rawtext, containerDetails, settings.separators !== false);
  pushSection(rawtext, getBlockContextLines(block, settings), settings.separators !== false);

  if (preview && settings.containerPreview === true) {
    pushSection(rawtext, getContainerPreviewLines(block, getContainerEntity, preview), settings.separators !== false);
  }

  const details = [];
  let toolIcon = "";
  let toolStatus = "-";

  if (settings.preferredTool || settings.toolTier || settings.heldTool) {
    const requirements = getBlockToolRequirements(block?.typeId, tagSet);
    const { tools, tier } = requirements;
    if (settings.heldTool) toolStatus = getHeldToolStatus(requirements, player);
    if (settings.heldTool || (settings.preferredTool && settings.preferredToolDisplayStyle === "icon")) {
      toolIcon = getPreferredToolIcon(requirements);
    }

    if (!toolIcon) {
      if (settings.preferredTool) {
        details.push({ text: `\n§fTool: ${tools.map(({ label }) => label).join(", ") || "Hand"}§r` });
      }
      if (settings.toolTier) {
        const onlyHandTierTools = tools.every(({ id }) => id === "shovel" || id === "hoe" || id === "shears");
        details.push({ text: `\n§fTier: ${tier?.label ?? (onlyHandTierTools ? "Hand" : "Wood")}§r` });
      }
    }
  }

  if (settings.location) {
    const locationLine = getBlockLocationLine(block);
    if (locationLine) {
      details.push(locationLine);
    }
  }

  pushSection(rawtext, details, settings.separators !== false);

  const tagDetails = [];

  if (settings.identifier) {
    const identifierLine = getBlockIdentifierLine(block);
    if (identifierLine) {
      tagDetails.push(identifierLine);
    }
  }

  if (settings.blockTags) {
    const tagsLine = getBlockTagsLine(blockTags);
    if (tagsLine) {
      tagDetails.push(tagsLine);
    }
  }

  pushSection(rawtext, tagDetails, settings.separators !== false);

  if (settings.states) {
    const statesLine = getBlockStatesLine(block);
    if (statesLine) {
      pushSection(rawtext, [statesLine], settings.separators !== false);
    }
  }

  return { rawtext, toolIcon, toolStatus };
}
