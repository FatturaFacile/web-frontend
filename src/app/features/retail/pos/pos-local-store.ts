/**
 * Small key-value store for the till: the offline sales queue, the catalogue cache and the active cart survive a reload
 * or a lost connection. IndexedDB is used when the browser has it, localStorage otherwise.
 */
export interface PosKeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
}

const DB_NAME = 'fatturafacile-pos';
const STORE_NAME = 'kv';

export class LocalStorageKeyValueStore implements PosKeyValueStore {
  constructor(private readonly prefix = 'ff-pos:') {}

  get<T>(key: string): Promise<T | undefined> {
    try {
      const raw = localStorage.getItem(this.prefix + key);

      return Promise.resolve(raw === null ? undefined : (JSON.parse(raw) as T));
    } catch {
      return Promise.resolve(undefined);
    }
  }

  set<T>(key: string, value: T): Promise<void> {
    try {
      localStorage.setItem(this.prefix + key, JSON.stringify(value));
    } catch {
      // Storage full or blocked: the till keeps working from memory.
    }

    return Promise.resolve();
  }

  delete(key: string): Promise<void> {
    try {
      localStorage.removeItem(this.prefix + key);
    } catch {
      // Nothing to remove.
    }

    return Promise.resolve();
  }
}

export class IndexedDbKeyValueStore implements PosKeyValueStore {
  private database: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);

      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return this.database;
  }

  private async run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const database = await this.open();

    return new Promise<T>((resolve, reject) => {
      const request = action(database.transaction(STORE_NAME, mode).objectStore(STORE_NAME));

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  get<T>(key: string): Promise<T | undefined> {
    return this.run<T | undefined>('readonly', (store) => store.get(key) as IDBRequest<T | undefined>);
  }

  async set<T>(key: string, value: T): Promise<void> {
    await this.run('readwrite', (store) => store.put(value, key));
  }

  async delete(key: string): Promise<void> {
    await this.run('readwrite', (store) => store.delete(key));
  }
}

/** IndexedDB when available, localStorage otherwise. */
export function createPosStore(): PosKeyValueStore {
  return typeof indexedDB !== 'undefined' ? new IndexedDbKeyValueStore() : new LocalStorageKeyValueStore();
}
