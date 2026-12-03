import { computed, Service, signal } from '@angular/core';
import {
  canManageOrgUsers,
  SupplierIdentity,
  SupplierPortalUser,
} from '../domain/auth.model';

const TOKEN_KEY = 'ff_supplier_area_token';
const EXPIRES_KEY = 'ff_supplier_area_expires_at';
const USER_KEY = 'ff_supplier_area_user';
const SUPPLIER_KEY = 'ff_supplier_area_supplier';

/** setTimeout cannot wait longer than 2^31 ms. */
const MAX_TIMER_MS = 2_147_000_000;

function read(key: string): string | null {
  try {
    return globalThis.sessionStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) {
      globalThis.sessionStorage?.removeItem(key);
    } else {
      globalThis.sessionStorage?.setItem(key, value);
    }
  } catch {
    // Storage can be blocked (private window): the session then lives in memory only.
  }
}

function readJson<T>(key: string, isShape: (value: unknown) => value is T): T | null {
  const raw = read(key);
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isShape(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isRecordWith(value: unknown, field: string): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && field in value;
}

const isUser = (value: unknown): value is SupplierPortalUser => isRecordWith(value, 'orgRole');
const isSupplier = (value: unknown): value is SupplierIdentity => isRecordWith(value, 'companyName');

/**
 * Session of the external supplier, kept apart from the back-office `AuthStore` and from the customer portal: the bearer
 * token of one supplier user lives in `sessionStorage` (gone when the tab closes) and is read only by the supplier-area
 * interceptor. It expires on its own at the date the API gave.
 */
@Service()
export class SupplierSessionService {
  private readonly tokenState = signal<string | null>(read(TOKEN_KEY));
  private readonly expiresState = signal<string | null>(read(EXPIRES_KEY));
  private readonly userState = signal<SupplierPortalUser | null>(readJson(USER_KEY, isUser));
  private readonly supplierState = signal<SupplierIdentity | null>(readJson(SUPPLIER_KEY, isSupplier));
  private readonly expiredState = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly token = this.tokenState.asReadonly();
  readonly user = this.userState.asReadonly();
  readonly supplier = this.supplierState.asReadonly();
  /** True after a session ended by itself (timeout or a refused token): the login page says so. */
  readonly expired = this.expiredState.asReadonly();

  readonly isAuthenticated = computed(() => {
    const expires = this.expiresState();
    return (
      this.tokenState() !== null && (expires === null || new Date(expires).getTime() > Date.now())
    );
  });
  readonly canManageUsers = computed(() => canManageOrgUsers(this.userState()));

  constructor() {
    const expires = this.expiresState();
    if (this.tokenState() !== null && expires !== null) {
      if (new Date(expires).getTime() > Date.now()) {
        this.schedule(expires);
      } else {
        this.expire();
      }
    }
  }

  start(token: string, expiresAt: string, user: SupplierPortalUser): void {
    this.tokenState.set(token);
    this.expiresState.set(expiresAt);
    this.userState.set(user);
    this.expiredState.set(false);
    write(TOKEN_KEY, token);
    write(EXPIRES_KEY, expiresAt);
    write(USER_KEY, JSON.stringify(user));
    this.schedule(expiresAt);
  }

  setUser(user: SupplierPortalUser): void {
    this.userState.set(user);
    write(USER_KEY, JSON.stringify(user));
  }

  setSupplier(supplier: SupplierIdentity): void {
    this.supplierState.set(supplier);
    write(SUPPLIER_KEY, JSON.stringify(supplier));
  }

  /** Ends the session on purpose (logout). */
  clear(): void {
    this.cancelTimer();
    this.tokenState.set(null);
    this.expiresState.set(null);
    this.userState.set(null);
    this.supplierState.set(null);
    write(TOKEN_KEY, null);
    write(EXPIRES_KEY, null);
    write(USER_KEY, null);
    write(SUPPLIER_KEY, null);
  }

  /** Ends the session because it ran out or the API refused it. */
  expire(): void {
    this.clear();
    this.expiredState.set(true);
  }

  acknowledgeExpired(): void {
    this.expiredState.set(false);
  }

  private schedule(expiresAt: string): void {
    this.cancelTimer();
    const remaining = new Date(expiresAt).getTime() - Date.now();
    if (Number.isFinite(remaining) && remaining > 0) {
      this.timer = setTimeout(() => this.expire(), Math.min(remaining, MAX_TIMER_MS));
    }
  }

  private cancelTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
