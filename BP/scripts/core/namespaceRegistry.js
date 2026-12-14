import { NAMESPACE_LABELS } from "./const.js";

// Public examples: sf_nba:deer (r/MinecraftCommands/1gu7ai6),
// xp_furniture:cabinet (r/BedrockAddons/1nqfw42).
const marketplace = new Map([
  ["sf_nba", "Naturalist Add-On"],
  ["xp_furniture", "FURNITURE Add-On"],
]);
export const worldAliases = new Map();

export function isMarketplace(namespace) {
  return worldAliases.get(namespace)?.marketplace ?? marketplace.has(namespace);
}

const namespaceNames = new Map(
  Object.entries(NAMESPACE_LABELS).map(([namespace, name]) => [
    namespace.toLowerCase(),
    name,
  ]),
);

for (const [key, name] of marketplace) namespaceNames.set(key, name);

function normalizeNamespace(namespace) {
  const value = String(namespace ?? "").trim().toLowerCase();
  const separatorIndex = value.indexOf(":");
  const normalized = separatorIndex >= 0
    ? value.slice(0, separatorIndex)
    : value;

  return /^[a-z0-9_.-]+$/.test(normalized) ? normalized : "";
}

function normalizeNamespaceName(name) {
  return String(name ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .trim();
}

/**
 * Assigns a user-facing name to a content namespace.
 *
 * Addons should call this once during initialization. The registration is
 * intentionally runtime-only so the addon that owns the namespace remains
 * the source of truth on every world load.
 *
 * @param {string} namespace Namespace or namespaced identifier.
 * @param {string} name User-facing addon name.
 * @returns {{ namespace: string, name: string }|undefined}
 */
export function setNamespaceName(namespace, name) {
  const normalizedNamespace = normalizeNamespace(namespace);
  const normalizedName = normalizeNamespaceName(name);

  if (!normalizedNamespace || !normalizedName) {
    return undefined;
  }

  namespaceNames.set(normalizedNamespace, normalizedName);
  return {
    namespace: normalizedNamespace,
    name: normalizedName,
  };
}

/**
 * @param {string} namespace Namespace or namespaced identifier.
 * @returns {string|undefined}
 */
export function getNamespaceName(namespace) {
  const normalizedNamespace = normalizeNamespace(namespace);
  return normalizedNamespace
    ? worldAliases.get(normalizedNamespace)?.name ?? namespaceNames.get(normalizedNamespace)
    : undefined;
}

export function getNamespaceNames() {
  const names = new Map(namespaceNames);
  for (const [key, alias] of worldAliases) names.set(key, alias.name);
  return Object.fromEntries(names);
}


const identifierOwners = new Map();

/** Register a batch of exact type IDs for this world session. */
export function registerIdentifiers(request) {
  const { name, identifiers } = request ?? {};
  if (typeof name !== "string" || !Array.isArray(identifiers) ||
      !identifiers.length || identifiers.length > 256) return false;

  const label = normalizeNamespaceName(name);
  if (!label || label.length > 80 || /[\x00-\x1f§]/.test(label)) return false;

  const ids = new Set();
  let count = identifierOwners.size;
  for (const value of identifiers) {
    if (typeof value !== "string") return false;
    const id = value.trim();
    if (id.length > 256 || !/^[a-z0-9_.-]+:[a-zA-Z0-9_./-]+$/.test(id) ||
        id.startsWith("minecraft:")) return false;
    if (!ids.has(id) && !identifierOwners.has(id)) count++;
    if (count > 16384) return false;
    ids.add(id);
  }
  for (const id of ids) identifierOwners.set(id, label);
  return true;
}

export function getIdentifierOwner(typeId) {
  return identifierOwners.get(typeId);
}
