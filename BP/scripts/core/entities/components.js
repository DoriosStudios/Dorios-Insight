export function readEntityComponent(entity, id) {
  try {
    return entity?.getComponent(id);
  } catch {
    return undefined;
  }
}

export function readField(component, key) {
  try {
    return component?.[key];
  } catch {
    return undefined;
  }
}
