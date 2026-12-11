const PICKAXE = { id: "pickaxe", label: "Pickaxe" };
const AXE = { id: "axe", label: "Axe" };
const TOOLS = [
  PICKAXE,
  AXE,
  { id: "shovel", label: "Shovel" },
  { id: "hoe", label: "Hoe" },
  { id: "shears", label: "Shears" },
  { id: "sword", label: "Sword" },
];

const AETHERIUM = { id: "aetherium", label: "Aetherium" };
const TIERS = [
  { id: "netherite", label: "Netherite" },
  { id: "diamond", label: "Diamond" },
  { id: "iron", label: "Iron" },
  { id: "copper", label: "Copper" },
  { id: "stone", label: "Stone" },
  { id: "gold", label: "Gold", alias: "golden" },
  { id: "wood", label: "Wood", alias: "wooden" },
];

const VANILLA_PICKAXE_TIERS = {
  "minecraft:gold_ore": "iron",
  "minecraft:deepslate_gold_ore": "iron",
  "minecraft:diamond_ore": "iron",
  "minecraft:deepslate_diamond_ore": "iron",
  "minecraft:emerald_ore": "iron",
  "minecraft:deepslate_emerald_ore": "iron",
  "minecraft:redstone_ore": "iron",
  "minecraft:lit_redstone_ore": "iron",
  "minecraft:deepslate_redstone_ore": "iron",
  "minecraft:lit_deepslate_redstone_ore": "iron",
  "minecraft:lapis_ore": "stone",
  "minecraft:deepslate_lapis_ore": "stone",
  "minecraft:copper_ore": "stone",
  "minecraft:deepslate_copper_ore": "stone",
  "minecraft:ancient_debris": "diamond",
  "minecraft:iron_ore": "stone",
  "minecraft:deepslate_iron_ore": "stone",
  "minecraft:obsidian": "diamond",
  "minecraft:crying_obsidian": "diamond",
};

const NIOBIUM_ORES = new Set([
  "utilitycraft:niobium_ore",
  "utilitycraft:end_niobium_ore",
  "utilitycraft:end_dense_niobium_ore",
]);

function hasToolTag(tags, id) {
  return tags.has(`minecraft:is_${id}_item_destructible`) ||
    tags.has(`minecraft:${id}_item_destructible`);
}

function hasTierTag(tags, namespace, id) {
  return tags.has(`${namespace}:${id}_tier_destructible`) ||
    tags.has(`${namespace}:is_${id}_tier_destructible`);
}

export function getBlockToolRequirements(typeId, tags) {
  if (NIOBIUM_ORES.has(typeId)) return { tools: [PICKAXE], tier: AETHERIUM };

  const tools = TOOLS.filter((tool) =>
    hasToolTag(tags, tool.id) || (tool === AXE && hasToolTag(tags, "hatchet"))
  );
  const vanillaTier = VANILLA_PICKAXE_TIERS[typeId];
  if (!tools.length) {
    if (vanillaTier) tools.push(PICKAXE);
    else if (tags.has("log") || tags.has("wood")) tools.push(AXE);
  }

  const tier = hasTierTag(tags, "utilitycraft", "aetherium") ? AETHERIUM : TIERS.find((candidate) =>
    hasTierTag(tags, "minecraft", candidate.id) ||
    (candidate.alias && hasTierTag(tags, "minecraft", candidate.alias))
  ) ?? TIERS.find(({ id }) => id === vanillaTier);
  const handHarvest = typeId?.startsWith("minecraft:") &&
    (tags.has("log") || tags.has("wood") || tools.some(tool => tool.id === "axe") ||
      (tools.some(tool => tool.id === "shovel") && !["minecraft:snow", "minecraft:snow_layer", "minecraft:snow_block"].includes(typeId)));
  const toolRequired = Boolean(tier) || (typeId?.startsWith("minecraft:") &&
    (tools.some(tool => tool.id === "pickaxe") || ["minecraft:snow", "minecraft:snow_layer", "minecraft:snow_block"].includes(typeId)));
  return { tools, tier, handHarvest, toolRequired };
}

export function getPreferredToolIcon({ tools, tier }) {
  const tool = tools[0];
  if (!tool) return "textures/ui/permissions_visitor_hand";
  if (tool.id === "shears") return "shears";
  if (tier === AETHERIUM) return `tools/aetherium_${tool.id}`;
  return `${tier?.id ?? "wood"}_${tool.id}`;
}

const HARVEST_RANK = { wood: 0, wooden: 0, gold: 0, golden: 0, stone: 1, copper: 1, iron: 2, diamond: 3, netherite: 3 };

export function getHeldToolCompatibility(requirements, item) {
  const { tools, tier } = requirements;
  if (!tools.length) return undefined;
  const tags = new Set(item?.getTags?.() ?? []);
  const vanilla = /^minecraft:(wooden|golden|stone|copper|iron|diamond|netherite)_(pickaxe|axe|shovel|hoe|sword)$/.exec(item?.typeId ?? "");
  const matches = tools.some(tool => tags.has(`minecraft:is_${tool.id}`) ||
    (tool.id === "axe" && tags.has("minecraft:is_hatchet")) || vanilla?.[2] === tool.id ||
    (tool.id === "shears" && item?.typeId === "minecraft:shears"));
  if (!matches) return requirements.handHarvest ? "hand_suitable" : (tier || requirements.toolRequired) ? "wrong_tool" : "unknown_tool";
  if (tier?.id === "aetherium") return tags.has("utilitycraft:harvests_niobium") ? "suitable" : "low_tier";
  if (!tier || !tools.some(tool => tool.id === "pickaxe")) return "suitable";
  let rank = vanilla ? HARVEST_RANK[vanilla[1]] : undefined;
  for (const [material, value] of Object.entries(HARVEST_RANK)) {
    if (tags.has(`minecraft:${material}_tier`)) rank = Math.max(rank ?? -1, value);
  }
  if (rank === undefined) return "unknown_tool";
  return rank >= HARVEST_RANK[tier.id] ? "suitable" : "low_tier";
}

// One fixed-width status character is consumed by the WAILA tool indicator.
export function getHeldToolStatus(requirements, player) {
  if (!player) return "-";
  if (!requirements.tools.length) return "u";
  try {
    const item = player.getComponent("minecraft:equippable")?.getEquipment("Mainhand");
    const status = getHeldToolCompatibility(requirements, item);
    return ({ suitable: "y", hand_suitable: "h", wrong_tool: "n", low_tier: "n" })[status] ?? "u";
  } catch { return "u"; }
}
