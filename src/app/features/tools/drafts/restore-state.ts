/**
 * Rebuilds the state of a tool from a stored draft. A draft is only as good as what was saved, possibly by an
 * older version of the tool, so a value is taken only when it has the kind of the default.
 */
export function restoreState<T extends object>(defaults: T, payload: Record<string, unknown>): T {
  const state = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof T & string)[]) {
    const stored = payload[key];
    if (stored !== undefined && sameKind(defaults[key], stored)) {
      state[key] = stored as T[typeof key];
    }
  }
  return state;
}

/** A null default stands for an optional number. */
function sameKind(expected: unknown, actual: unknown): boolean {
  if (expected === null) {
    return actual === null || typeof actual === 'number';
  }
  if (Array.isArray(expected)) {
    return Array.isArray(actual);
  }
  return actual !== null && !Array.isArray(actual) && typeof actual === typeof expected;
}
