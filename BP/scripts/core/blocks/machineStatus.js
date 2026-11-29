const STATUS_TRANSLATIONS = new Map([
  ["No Energy", "no_energy"],
  ["Output Full", "output_full"],
  ["Invalid Recipe", "invalid_recipe"],
  ["No Input Item", "no_input"],
  ["No Recipe", "no_recipe"],
  ["No Recipes", "no_recipe"],
  ["Recipe Conflict", "recipe_conflict"],
  ["Running", "running"],
]);

function renderStatus(status, { warning = false, last = false } = {}) {
  const key = STATUS_TRANSLATIONS.get(status);
  return [
    { text: "\n§f" },
    { translate: last ? "ui.dorios.insight.machine.last_warning" : "ui.dorios.insight.machine.status" },
    { text: warning ? " §e" : " §a" },
    key ? { translate: `ui.dorios.insight.machine.${key}` } : { text: status },
    { text: "§r" },
  ];
}

export function getMachineStatusLines(block, getContainerEntity) {
  try {
    const running = block.permutation.getState("utilitycraft:on");
    if (running === true) return renderStatus("Running");

    const entity = getContainerEntity();
    const item = entity?.getComponent("minecraft:inventory")?.container?.getItem(1);
    if (!item?.hasTag("utilitycraft:ui_element")) return [];

    // BasicMachine.setLabel reuses the menu indicator in slot 1. UtilityCraft
    // machines write a colored headline, and multiblocks write a Status line.
    const headline = item.nameTag?.trimStart().split(/\r?\n/, 1)[0].trimEnd();
    const match = headline?.match(/^§r§([e2])(.+)!$/) ??
      headline?.match(/^§r§7Status: §([2ace6])(.+)$/);
    if (!match) return [];

    const warning = "ce6".includes(match[1]);
    const status = match[2].replace(/§./g, "").trim();
    if (!status || (running === false && !warning)) return [];

    // The label is refreshed only while the container screen is open.
    const observedLive = Number(entity.getProperty("utilitycraft:players")) > 0;
    return observedLive || warning ? renderStatus(status, { warning, last: !observedLive }) : [];
  } catch {
    return [];
  }
}
