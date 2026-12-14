// Presentation gates only hide enabled information; they never change saved options.
export const DETAIL_GROUPS = [
  { key: "detailBlockContext", label: "details.block_context", section: "block", fields: ["cropGrowth", "contextStates"] },
  { key: "detailBlockTechnical", label: "details.block_technical", section: "block", fields: ["identifier", "blockTags", "states", "location"] },
  { key: "detailMachines", label: "details.machines", section: "block", fields: ["machineStatus", "energyContainers", "fluidContainers", "gasContainers", "overclockLevel"] },
  { key: "detailEntityStats", label: "details.entity_stats", section: "entity", fields: ["armor", "absorption", "hunger", "saturation", "air", "attackDamage", "movementSpeed", "effects", "soulGauge"] },
  { key: "detailEntityTechnical", label: "details.entity_technical", section: "entity", fields: ["identifier", "typeFamilies", "tags", "properties", "hostile", "specialInfo"] },
];
export const DETAIL_MODES = ["always", "sneaking", "hidden"];
export function normalizeDetailModes(main = {}) {
  return Object.fromEntries(DETAIL_GROUPS.map(({key}) => [key, DETAIL_MODES.includes(main[key]) ? main[key] : "always"]));
}
export function getVisibleTargetSettings(settings, isSneaking) {
  const visible = { ...settings, block: { ...settings.block }, entity: { ...settings.entity } };
  for (const group of DETAIL_GROUPS) {
    const mode = settings.main[group.key];
    if (mode === "hidden" || (mode === "sneaking" && !isSneaking)) {
      for (const key of group.fields) visible[group.section][key] = false;
    }
  }
  return visible;
}
