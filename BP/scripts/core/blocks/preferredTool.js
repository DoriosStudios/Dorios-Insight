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
  return { tools, tier };
}

export function getPreferredToolIcon({ tools, tier }) {
  const tool = tools[0];
  if (!tool) return "";
  if (tool.id === "shears") return "shears";
  if (tier === AETHERIUM) return `tools/aetherium_${tool.id}`;
  return `${tier?.id ?? "wood"}_${tool.id}`;
}
