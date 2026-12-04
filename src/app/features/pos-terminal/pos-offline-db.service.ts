import { inject, InjectionToken, Service } from '@angular/core';
import {
  PosCartSnapshot,
  PosCashMovement,
  PosCatalogSnapshot,
  PosCategory,
  PosCustomer,
  PosLocalOrder,
  PosLocalSession,
  PosLot,
  PosParkedCart,
  PosPriceList,
  PosProduct,
  PosQueueItem,
  PosSerial,
  PosSyncIssue,
  PosTerminal,
  PosVatRule,
} from './pos-terminal.models';

/** The IndexedDB factory (replaced by `fake-indexeddb` in the specs). */
export const POS_IDB_FACTORY = new InjectionToken<IDBFactory>('POS_IDB_FACTORY', {
  providedIn: 'root',
  factory: () => globalThis.indexedDB,
});

/** Name of the database: one per tenant, so a shared device never mixes the catalogs and queues of two tenants. */
export const POS_DB_NAME = new InjectionToken<string>('POS_DB_NAME', {
  providedIn: 'root',
  factory: () => {
    const tenant =
      typeof localStorage === 'undefined'
        ? null
        : (localStorage.getItem('ff_active_tenant_id') ??
          localStorage.getItem('tenant_id') ??
          localStorage.getItem('ff_tenant_id'));
    return `ff-pos-${tenant ?? 'default'}`;
  },
});

const DB_VERSION = 1;

const STORE = {
  kv: 'kv',
  products: 'products',
  catalogMeta: 'catalogMeta',
  customers: 'customers',
  sessions: 'sessions',
  cashMovements: 'cashMovements',
  localOrders: 'localOrders',
  parked: 'parked',
  queue: 'queue',
  issues: 'issues',
} as const;

type StoreName = (typeof STORE)[keyof typeof STORE];

/** A locally recorded cash movement and whether the server already knows it. */
export type PosStoredCashMovement = PosCashMovement & { synced: boolean };

/** The catalog of one terminal as read back from IndexedDB. */
export interface PosCatalog {
  terminal_id: string;
  generated_at: string;
  warehouse: { id: string; code: string; name: string };
  categories: PosCategory[];
  price_lists: PosPriceList[];
  vat_rules: PosVatRule[];
  lots: PosLot[];
  serials: PosSerial[];
  loyalty: { point_value: string };
  products: PosProduct[];
}

type CatalogMetaRecord = Omit<PosCatalog, 'products'>;
type StoredProduct = PosProduct & { terminal_id: string };
interface KvRecord {
  key: string;
  value: unknown;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

/**
 * Offline store of the POS terminal: a small typed wrapper over native IndexedDB (catalog snapshot, customers, the open
 * shift with its cash movements and orders, parked carts, the outbound sync queue and the sync issues).
 * The products of the loaded catalog are also kept in memory as two `Map` indexes (barcode -> product and id -> product),
 * so a barcode lookup is O(1) and never waits for the database.
 */
@Service()
export class PosOfflineDbService {
  private readonly factory = inject(POS_IDB_FACTORY);
  private readonly name = inject(POS_DB_NAME);

  private connection: Promise<IDBDatabase> | null = null;

  private catalogState: PosCatalog | null = null;
  private readonly byBarcode = new Map<string, PosProduct>();
  private readonly byId = new Map<string, PosProduct>();
  private customerList: PosCustomer[] = [];

  /** The catalog loaded in memory (null until `loadCatalog` finds one). */
  get catalog(): PosCatalog | null {
    return this.catalogState;
  }

  // --- Connection ---

  private open(): Promise<IDBDatabase> {
    this.connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      if (!this.factory) {
        reject(new Error('IndexedDB is not available'));
        return;
      }
      const opening = this.factory.open(this.name, DB_VERSION);
      opening.onupgradeneeded = () => {
        const db = opening.result;
        db.createObjectStore(STORE.kv, { keyPath: 'key' });
        const products = db.createObjectStore(STORE.products, { keyPath: ['terminal_id', 'id'] });
        products.createIndex('byTerminal', 'terminal_id');
        db.createObjectStore(STORE.catalogMeta, { keyPath: 'terminal_id' });
        db.createObjectStore(STORE.customers, { keyPath: 'id' });
        db.createObjectStore(STORE.sessions, { keyPath: 'pos_terminal_id' });
        const movements = db.createObjectStore(STORE.cashMovements, {
          keyPath: 'client_offline_uuid',
        });
        movements.createIndex('bySession', 'pos_session_id');
        const orders = db.createObjectStore(STORE.localOrders, { keyPath: 'client_offline_uuid' });
        orders.createIndex('bySession', 'pos_session_id');
        const parked = db.createObjectStore(STORE.parked, { keyPath: 'client_offline_uuid' });
        parked.createIndex('bySession', 'pos_session_id');
        db.createObjectStore(STORE.queue, { keyPath: 'id' });
        db.createObjectStore(STORE.issues, { keyPath: 'id' });
      };
      opening.onsuccess = () => {
        const db = opening.result;
        // A newer tab upgrading the schema must not be blocked by this connection.
        db.onversionchange = () => {
          db.close();
          this.connection = null;
        };
        resolve(db);
      };
      opening.onerror = () => reject(opening.error ?? new Error('IndexedDB open failed'));
    });
    return this.connection;
  }

  private async put<T>(store: StoreName, value: T): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value);
    await transactionDone(tx);
  }

  private async putMany<T>(store: StoreName, values: readonly T[]): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(store, 'readwrite');
    const objectStore = tx.objectStore(store);
    for (const value of values) {
      objectStore.put(value);
    }
    await transactionDone(tx);
  }

  private async get<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
    const db = await this.open();
    return (await request(db.transaction(store, 'readonly').objectStore(store).get(key))) as
      T | undefined;
  }

  private async getAll<T>(store: StoreName, index?: string, key?: IDBValidKey): Promise<T[]> {
    const db = await this.open();
    const objectStore = db.transaction(store, 'readonly').objectStore(store);
    const source = index ? objectStore.index(index) : objectStore;
    return (await request(source.getAll(key))) as T[];
  }

  private async remove(store: StoreName, key: IDBValidKey): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    await transactionDone(tx);
  }

  private async count(store: StoreName): Promise<number> {
    const db = await this.open();
    return request(db.transaction(store, 'readonly').objectStore(store).count());
  }

  // --- Key/value (terminals cache, drafts) ---

  async setValue(key: string, value: unknown): Promise<void> {
    await this.put<KvRecord>(STORE.kv, { key, value });
  }

  async getValue<T>(key: string): Promise<T | null> {
    const record = await this.get<KvRecord>(STORE.kv, key);
    return record ? (record.value as T) : null;
  }

  async deleteValue(key: string): Promise<void> {
    await this.remove(STORE.kv, key);
  }

  // --- Terminals ---

  saveTerminals(terminals: readonly PosTerminal[]): Promise<void> {
    return this.setValue('terminals', terminals);
  }

  async loadTerminals(): Promise<PosTerminal[]> {
    return (await this.getValue<PosTerminal[]>('terminals')) ?? [];
  }

  // --- Catalog snapshot ---

  /** Replaces the catalog of the terminal with a new snapshot (one transaction) and loads it in memory. */
  async saveCatalog(terminalId: string, snapshot: PosCatalogSnapshot): Promise<PosCatalog> {
    const db = await this.open();
    const stores = [STORE.products, STORE.catalogMeta];
    const tx = db.transaction(stores, 'readwrite');
    const products = tx.objectStore(STORE.products);

    const existing = products.index('byTerminal').getAllKeys(terminalId);
    existing.onsuccess = () => {
      for (const key of existing.result) {
        products.delete(key);
      }
      for (const product of snapshot.products) {
        products.put({ ...product, terminal_id: terminalId } satisfies StoredProduct);
      }
    };

    const meta: CatalogMetaRecord = {
      terminal_id: terminalId,
      generated_at: snapshot.generated_at,
      warehouse: snapshot.warehouse,
      categories: snapshot.categories,
      price_lists: snapshot.price_lists,
      vat_rules: snapshot.vat_rules,
      lots: snapshot.lots,
      serials: snapshot.serials,
      loyalty: snapshot.loyalty,
    };
    tx.objectStore(STORE.catalogMeta).put(meta);
    await transactionDone(tx);

    await this.saveCustomers(snapshot.customers);
    return this.indexCatalog({ ...meta, products: [...snapshot.products] });
  }

  /** Reads the catalog of the terminal from IndexedDB into memory (and builds the barcode index). */
  async loadCatalog(terminalId: string): Promise<PosCatalog | null> {
    const meta = await this.get<CatalogMetaRecord>(STORE.catalogMeta, terminalId);
    if (!meta) {
      this.catalogState = null;
      this.byBarcode.clear();
      this.byId.clear();
      return null;
    }

    const stored = await this.getAll<StoredProduct>(STORE.products, 'byTerminal', terminalId);
    const products = stored.map((row) => {
      const product: Partial<StoredProduct> = { ...row };
      delete product.terminal_id;
      return product as PosProduct;
    });
    await this.loadCustomers();
    return this.indexCatalog({ ...meta, products });
  }

  private indexCatalog(catalog: PosCatalog): PosCatalog {
    this.byBarcode.clear();
    this.byId.clear();

    for (const product of catalog.products) {
      this.byId.set(product.id, product);
      for (const code of [product.sku, product.barcode, ...product.barcodes]) {
        if (code) {
          this.byBarcode.set(code.trim().toLowerCase(), product);
        }
      }
    }

    this.catalogState = catalog;
    return catalog;
  }

  /** O(1) lookup of a product by barcode (or SKU) in the in-memory index. */
  findByBarcode(code: string): PosProduct | undefined {
    return this.byBarcode.get(code.trim().toLowerCase());
  }

  productById(id: string): PosProduct | undefined {
    return this.byId.get(id);
  }

  /** Products matching a text on name, SKU or barcode, optionally limited to a category. */
  searchProducts(query: string, categoryId: string | null = null, limit = 200): PosProduct[] {
    const needle = query.trim().toLowerCase();
    const result: PosProduct[] = [];
    for (const product of this.catalogState?.products ?? []) {
      if (categoryId !== null && product.category_id !== categoryId) {
        continue;
      }
      if (
        needle === '' ||
        product.name.toLowerCase().includes(needle) ||
        product.sku.toLowerCase().includes(needle) ||
        product.barcodes.some((code) => code.toLowerCase().includes(needle)) ||
        (product.barcode ?? '').toLowerCase().includes(needle)
      ) {
        result.push(product);
        if (result.length >= limit) {
          break;
        }
      }
    }
    return result;
  }

  // --- Customers ---

  async saveCustomers(customers: readonly PosCustomer[]): Promise<void> {
    if (customers.length > 0) {
      await this.putMany(STORE.customers, customers);
    }
    await this.loadCustomers();
  }

  async upsertCustomer(customer: PosCustomer): Promise<void> {
    await this.put(STORE.customers, customer);
    const index = this.customerList.findIndex((candidate) => candidate.id === customer.id);
    if (index >= 0) {
      this.customerList[index] = customer;
    } else {
      this.customerList.push(customer);
    }
  }

  async loadCustomers(): Promise<PosCustomer[]> {
    this.customerList = (await this.getAll<PosCustomer>(STORE.customers)).sort((a, b) =>
      a.display_name.localeCompare(b.display_name),
    );
    return this.customerList;
  }

  /** Offline customer search on name, VAT number, fiscal code, UID, SDI code and e-mail. */
  searchCustomers(query: string, limit = 20): PosCustomer[] {
    const needle = query.trim().toLowerCase();
    if (needle === '') {
      return this.customerList.slice(0, limit);
    }
    return this.customerList
      .filter((customer) =>
        [
          customer.display_name,
          customer.vat_number,
          customer.fiscal_code,
          customer.uid_number,
          customer.sdi_code,
          customer.email,
        ].some((field) => (field ?? '').toLowerCase().includes(needle)),
      )
      .slice(0, limit);
  }

  // --- Session ---

  saveSession(local: PosLocalSession): Promise<void> {
    return this.put(STORE.sessions, local);
  }

  async loadSession(terminalId: string): Promise<PosLocalSession | null> {
    return (await this.get<PosLocalSession>(STORE.sessions, terminalId)) ?? null;
  }

  async clearSession(terminalId: string): Promise<void> {
    await this.remove(STORE.sessions, terminalId);
  }

  // --- Cash movements ---

  putCashMovement(movement: PosStoredCashMovement): Promise<void> {
    return this.put(STORE.cashMovements, movement);
  }

  listCashMovements(sessionId: string): Promise<PosStoredCashMovement[]> {
    return this.getAll<PosStoredCashMovement>(STORE.cashMovements, 'bySession', sessionId);
  }

  async markCashMovementSynced(uuid: string): Promise<void> {
    const stored = await this.get<PosStoredCashMovement>(STORE.cashMovements, uuid);
    if (stored && !stored.synced) {
      await this.put(STORE.cashMovements, { ...stored, synced: true });
    }
  }

  // --- Orders completed on this device ---

  putLocalOrder(order: PosLocalOrder): Promise<void> {
    return this.put(STORE.localOrders, order);
  }

  listLocalOrders(sessionId: string): Promise<PosLocalOrder[]> {
    return this.getAll<PosLocalOrder>(STORE.localOrders, 'bySession', sessionId);
  }

  async updateLocalOrder(uuid: string, patch: Partial<PosLocalOrder>): Promise<void> {
    const stored = await this.get<PosLocalOrder>(STORE.localOrders, uuid);
    if (stored) {
      await this.put(STORE.localOrders, { ...stored, ...patch });
    }
  }

  // --- Parked carts ---

  putParked(parked: PosParkedCart): Promise<void> {
    return this.put(STORE.parked, parked);
  }

  getParked(uuid: string): Promise<PosParkedCart | null> {
    return this.get<PosParkedCart>(STORE.parked, uuid).then((value) => value ?? null);
  }

  async listParked(sessionId: string): Promise<PosParkedCart[]> {
    const parked = await this.getAll<PosParkedCart>(STORE.parked, 'bySession', sessionId);
    return parked.sort((a, b) => a.parked_at.localeCompare(b.parked_at));
  }

  async deleteParked(uuid: string): Promise<void> {
    await this.remove(STORE.parked, uuid);
  }

  // --- Draft of the active cart ---

  saveDraft(terminalId: string, cart: PosCartSnapshot): Promise<void> {
    return this.setValue(`draft:${terminalId}`, cart);
  }

  loadDraft(terminalId: string): Promise<PosCartSnapshot | null> {
    return this.getValue<PosCartSnapshot>(`draft:${terminalId}`);
  }

  clearDraft(terminalId: string): Promise<void> {
    return this.deleteValue(`draft:${terminalId}`);
  }

  // --- Outbound sync queue ---

  putQueueItem(item: PosQueueItem): Promise<void> {
    return this.put(STORE.queue, item);
  }

  async listQueue(): Promise<PosQueueItem[]> {
    const items = await this.getAll<PosQueueItem>(STORE.queue);
    return items.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  countQueue(): Promise<number> {
    return this.count(STORE.queue);
  }

  async deleteQueueItem(id: string): Promise<void> {
    await this.remove(STORE.queue, id);
  }

  // --- Sync issues ---

  putIssue(issue: PosSyncIssue): Promise<void> {
    return this.put(STORE.issues, issue);
  }

  async listIssues(): Promise<PosSyncIssue[]> {
    const issues = await this.getAll<PosSyncIssue>(STORE.issues);
    return issues.sort((a, b) => b.at.localeCompare(a.at));
  }

  async deleteIssue(id: string): Promise<void> {
    await this.remove(STORE.issues, id);
  }

  // --- Maintenance ---

  /** Drops every store (used on logout of the cashier and by the specs). */
  async clearAll(): Promise<void> {
    const db = await this.open();
    const names = Object.values(STORE);
    const tx = db.transaction(names, 'readwrite');
    for (const name of names) {
      tx.objectStore(name).clear();
    }
    await transactionDone(tx);
    this.catalogState = null;
    this.byBarcode.clear();
    this.byId.clear();
    this.customerList = [];
  }

  /** Closes the connection (the next call opens it again). */
  async close(): Promise<void> {
    if (this.connection) {
      (await this.connection).close();
      this.connection = null;
    }
  }
}
