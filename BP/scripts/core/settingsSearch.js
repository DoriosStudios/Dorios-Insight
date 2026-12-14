import { SETTINGS_SEARCH_INDEX } from "./settingsSearchIndex.js";
export function normalizeSearchText(value) {
  return String(value ?? "").replace(/§./g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
const entries = SETTINGS_SEARCH_INDEX.map(entry => ({ ...entry, normalized: entry.terms.map(normalizeSearchText) }));
export function searchSettings(query, limit = 20) {
  const text = normalizeSearchText(query).slice(0, 128);
  if (!text) return [];
  const words = text.split(/\s+/);
  return entries.map(entry => {
    const score = entry.normalized.some(term => term === text) ? 3
      : entry.normalized.some(term => term.includes(text)) ? 2
      : words.every(word => entry.normalized.some(term => term.includes(word))) ? 1 : 0;
    return {entry, score};
  }).filter(result => result.score > 0).sort((a,b) => b.score-a.score || a.entry.key.localeCompare(b.entry.key))
    .slice(0, limit).map(({entry}) => ({key:entry.key, route:entry.route, sectionLabel:entry.sectionLabel}));
}
