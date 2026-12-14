export function formatInventoryCapacity({ used, free, size }, style) {
  if (style === "free") return String(free);
  if (style === "free_max") return `${free}/${size}`;
  if (style === "used") return String(used);
  return `${used}/${size}`;
}
export function formatDurabilityWarning({ percent, remaining, max }, style) {
  if (style === "remaining") return `n§e${remaining}`;
  if (style === "remaining_max") return `n§e${remaining}/${max}`;
  return `p§e${percent > 0 && percent < 1 ? "<1" : Math.floor(percent)}`;
}
