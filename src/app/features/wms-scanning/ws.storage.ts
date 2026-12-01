import { InjectionToken } from '@angular/core';

/** Where the terminal keeps its settings, offline queue and snapshot: `localStorage`, or nothing when the browser blocks it. */
export const WS_STORAGE = new InjectionToken<Storage | null>('WS_STORAGE', {
  providedIn: 'root',
  factory: () => {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null;
    }
  },
});

/** Reads and parses a JSON value; the fallback when the key is missing, damaged or of another shape. */
export function readJson<T>(
  storage: Pick<Storage, 'getItem'> | null,
  key: string,
  fallback: T,
  accept: (value: unknown) => value is T,
): T {
  try {
    const raw = storage?.getItem(key);
    if (!raw) {
      return fallback;
    }
    const parsed: unknown = JSON.parse(raw);
    return accept(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/** Writes a JSON value; false when the storage is full or blocked. */
export function writeJson(
  storage: Pick<Storage, 'setItem'> | null,
  key: string,
  value: unknown,
): boolean {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return storage !== null;
  } catch {
    return false;
  }
}
