import { InjectionToken } from '@angular/core';
import type { TranslationDictionary } from '../i18n.types';

/** A dictionary kept between two visits with the version hash the API sent as its ETag. */
export interface StoredBundle {
  readonly hash: string;
  readonly entries: TranslationDictionary;
}

/**
 * Where the dictionaries survive a reload. The version hash (the ETag) is small and readable synchronously, so the very first request
 * of a visit can already carry `If-None-Match`; the entries (megabytes) live in IndexedDB and are read only when the API answers 304.
 */
export interface TranslationBundleStorage {
  /** The version hash of the stored bundle, synchronously; null when there is none. */
  peekHash(key: string): string | null;
  read(key: string): Promise<StoredBundle | null>;
  write(key: string, bundle: StoredBundle): Promise<void>;
  clear(key: string): Promise<void>;
}

const HASH_PREFIX = 'ff_i18n_bundle_hash:';
const DB_NAME = 'ff-i18n';
const STORE = 'bundles';

/** Bundles in memory: the fallback when IndexedDB is not available (private mode, tests) and the double of the unit tests. */
export class MemoryBundleStorage implements TranslationBundleStorage {
  private readonly bundles = new Map<string, StoredBundle>();

  peekHash(key: string): string | null {
    return this.bundles.get(key)?.hash ?? null;
  }

  read(key: string): Promise<StoredBundle | null> {
    return Promise.resolve(this.bundles.get(key) ?? null);
  }

  write(key: string, bundle: StoredBundle): Promise<void> {
    this.bundles.set(key, bundle);
    return Promise.resolve();
  }

  clear(key: string): Promise<void> {
    this.bundles.delete(key);
    return Promise.resolve();
  }
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

/** Entries in IndexedDB, the hash in localStorage; every failure degrades to "nothing stored" and never blocks the dictionary. */
export class IndexedDbBundleStorage implements TranslationBundleStorage {
  private database: Promise<IDBDatabase> | null = null;

  peekHash(key: string): string | null {
    try {
      return window.localStorage.getItem(HASH_PREFIX + key);
    } catch {
      return null;
    }
  }

  async read(key: string): Promise<StoredBundle | null> {
    const hash = this.peekHash(key);
    if (hash === null) {
      return null;
    }
    try {
      const database = await this.open();
      const entries = await requestToPromise(
        database.transaction(STORE, 'readonly').objectStore(STORE).get(key),
      );
      return entries && typeof entries === 'object'
        ? { hash, entries: entries as TranslationDictionary }
        : null;
    } catch {
      return null;
    }
  }

  async write(key: string, bundle: StoredBundle): Promise<void> {
    try {
      const database = await this.open();
      await requestToPromise(
        database.transaction(STORE, 'readwrite').objectStore(STORE).put(bundle.entries, key),
      );
      window.localStorage.setItem(HASH_PREFIX + key, bundle.hash);
    } catch {
      // Storage is an optimisation: without it the next visit downloads the dictionary again.
    }
  }

  async clear(key: string): Promise<void> {
    try {
      window.localStorage.removeItem(HASH_PREFIX + key);
      const database = await this.open();
      await requestToPromise(
        database.transaction(STORE, 'readwrite').objectStore(STORE).delete(key),
      );
    } catch {
      // Nothing to clear.
    }
  }

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB unavailable'));
    });
    return this.database;
  }
}

/** The storage of the running environment: IndexedDB where it exists, memory otherwise. */
export function createBundleStorage(): TranslationBundleStorage {
  return typeof indexedDB !== 'undefined' && typeof window !== 'undefined'
    ? new IndexedDbBundleStorage()
    : new MemoryBundleStorage();
}

export const TRANSLATION_BUNDLE_STORAGE = new InjectionToken<TranslationBundleStorage>(
  'TRANSLATION_BUNDLE_STORAGE',
  {
    providedIn: 'root',
    factory: () => createBundleStorage(),
  },
);
