import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { PosCartStore } from './pos-cart.store';
import { PosCartTotals } from './pos-money';
import { PosCatalog, PosOfflineDbService, PosStoredCashMovement } from './pos-offline-db.service';
import { buildPayments, PosPaymentEntry, PosPaymentSummary } from './pos-payment';
import { blindSession, canStartClosing, localXReport, toLocalOrder } from './pos-session.logic';
import { PosTerminalApiService } from './pos-terminal-api.service';
import { PosSyncService } from './pos-sync.service';
import {
  PosCartLine,
  PosCashMovementInput,
  PosCashMovementType,
  PosClosePayload,
  PosCloseResult,
  PosCustomer,
  PosDocumentType,
  PosGiftCardLookup,
  PosLocalOrder,
  PosLoyaltyLookup,
  PosNewCustomer,
  PosOrder,
  PosOrderInput,
  PosParkedCart,
  PosPaymentInput,
  PosSession,
  PosTerminal,
  PosXReport,
} from './pos-terminal.models';
import {
  currencyOf,
  customerDisplayName,
  defaultDenominations,
  newUuid,
  resolveShortcuts,
  usesCashRounding,
} from './pos-util';

const TERMINAL_STORAGE_KEY = 'ff_pos_terminal_id';

/** A refusal of the server (validation, business rule): the sale is not queued, the cashier must fix it. */
export class PosBusinessError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** True when the failure means "the server could not be reached or is down": the work can be queued and retried. */
export function isRetryableFailure(error: unknown): boolean {
  return error instanceof HttpErrorResponse
    ? error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500
    : !(error instanceof PosBusinessError);
}

/** The message of a Problem Details / envelope error body, or the first validation error. */
export function errorMessageOf(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return error instanceof Error ? error.message : null;
  }
  const body = error.error as {
    message?: unknown;
    detail?: unknown;
    errors?: Record<string, unknown>;
  } | null;
  const firstValidation = body?.errors ? Object.values(body.errors).flat()[0] : null;
  for (const candidate of [firstValidation, body?.detail, body?.message]) {
    if (typeof candidate === 'string' && candidate.trim() !== '') {
      return candidate;
    }
  }
  return null;
}

/** What the receipt screen shows after a checkout (the same data whether the sale is on the server or queued). */
export interface PosCheckoutResult {
  order: PosOrder | null;
  queued: boolean;
  localRef: string;
  orderNumber: string | null;
  invoiceNumber: string | null;
  qrBillUrl: string | null;
  issuedAt: string;
  documentType: PosDocumentType;
  lines: PosCartLine[];
  totals: PosCartTotals;
  summary: PosPaymentSummary;
  payments: PosPaymentInput[];
  customer: PosCustomer | null;
  currency: string;
  terminalName: string;
  unverifiedGiftCards: boolean;
}

export interface PosCustomerForm extends Omit<PosNewCustomer, 'client_uuid'> {
  /** True when the quick-create form is a company (P.IVA / UID) rather than a person. */
  isCompany: boolean;
}

/**
 * Orchestrates the terminal: terminals, offline catalog, shift, cash drawer, parked carts and checkout, deciding at each
 * step between the API and the offline queue. Provided by the terminal page (one instance per window).
 */
@Injectable()
export class PosTerminalFacade {
  private readonly api = inject(PosTerminalApiService);
  private readonly db = inject(PosOfflineDbService);
  private readonly sync = inject(PosSyncService);
  readonly cart = inject(PosCartStore);

  readonly terminals = signal<PosTerminal[]>([]);
  readonly terminal = signal<PosTerminal | null>(null);
  readonly catalog = signal<PosCatalog | null>(null);
  readonly session = signal<PosSession | null>(null);
  readonly movements = signal<PosStoredCashMovement[]>([]);
  readonly parked = signal<PosParkedCart[]>([]);
  readonly localOrders = signal<PosLocalOrder[]>([]);
  readonly closeResult = signal<PosCloseResult | null>(null);
  readonly loading = signal(false);
  /** The terminals came from the offline cache because the API could not be reached. */
  readonly terminalsFromCache = signal(false);

  readonly jurisdiction = computed(() => this.terminal()?.jurisdiction ?? 'IT');
  readonly currency = computed(() => currencyOf(this.terminal()?.jurisdiction));
  readonly cashRounding = computed(() => usesCashRounding(this.terminal()));
  readonly shortcuts = computed(() => resolveShortcuts(this.terminal()?.settings));
  readonly denominations = computed(
    () =>
      this.terminal()?.settings?.cash_denominations ??
      defaultDenominations(this.terminal()?.jurisdiction),
  );
  readonly loyaltyPointValue = computed(
    () =>
      this.terminal()?.settings?.loyalty_point_value ??
      this.catalog()?.loyalty.point_value ??
      '0.0100',
  );
  readonly sessionOpen = computed(() => this.session()?.status === 'open');
  readonly online = this.sync.online;

  // --- Start-up ---

  /** Loads the terminals (API first, offline cache as a fallback) and re-enters the terminal used last. */
  async init(): Promise<void> {
    this.loading.set(true);
    try {
      await this.sync.start();
      await this.loadTerminals();

      const lastId =
        typeof localStorage === 'undefined' ? null : localStorage.getItem(TERMINAL_STORAGE_KEY);
      const last = this.terminals().find((candidate) => candidate.id === lastId);
      if (last) {
        await this.selectTerminal(last);
      }
    } finally {
      this.loading.set(false);
    }
  }

  async loadTerminals(): Promise<void> {
    try {
      const terminals = await firstValueFrom(this.api.listTerminals(true));
      await this.db.saveTerminals(terminals);
      this.terminals.set(terminals);
      this.terminalsFromCache.set(false);
    } catch {
      this.terminals.set((await this.db.loadTerminals()).filter((terminal) => terminal.is_active));
      this.terminalsFromCache.set(true);
    }
  }

  /** Enters a terminal: loads its catalog, resumes an open shift and restores the cart in progress. */
  async selectTerminal(terminal: PosTerminal): Promise<void> {
    this.loading.set(true);
    try {
      this.terminal.set(terminal);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(TERMINAL_STORAGE_KEY, terminal.id);
      }

      await this.loadCatalog(terminal.id);
      await this.resumeSession(terminal);
      this.configureCart();

      const draft = await this.db.loadDraft(terminal.id);
      if (draft && draft.lines.length > 0) {
        this.cart.restore(draft);
      }
    } finally {
      this.loading.set(false);
    }
  }

  /** Leaves the terminal (back to the terminal chooser). */
  leaveTerminal(): void {
    this.terminal.set(null);
    this.session.set(null);
    this.catalog.set(null);
    this.cart.clear();
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(TERMINAL_STORAGE_KEY);
    }
  }

  private configureCart(): void {
    const catalog = this.catalog();
    this.cart.configure({
      priceLists: catalog?.price_lists ?? [],
      defaultPriceListId: this.terminal()?.default_price_list_id ?? null,
      cashRounding: this.cashRounding(),
    });
  }

  // --- Catalog ---

  /** Downloads a fresh snapshot when online, else reads the cached one; the barcode index is rebuilt either way. */
  async loadCatalog(terminalId: string): Promise<void> {
    let catalog: PosCatalog | null = null;

    try {
      const snapshot = await firstValueFrom(this.api.catalogSnapshot(terminalId));
      catalog = await this.db.saveCatalog(terminalId, snapshot);
    } catch {
      catalog = await this.db.loadCatalog(terminalId);
    }

    this.catalog.set(catalog);
  }

  /** The "refresh catalog" action; resolves false when the API could not be reached. */
  async refreshCatalog(): Promise<boolean> {
    const terminal = this.terminal();
    if (!terminal) {
      return false;
    }
    try {
      const snapshot = await firstValueFrom(this.api.catalogSnapshot(terminal.id));
      this.catalog.set(await this.db.saveCatalog(terminal.id, snapshot));
      this.configureCart();
      return true;
    } catch {
      return false;
    }
  }

  // --- Shift ---

  private async resumeSession(terminal: PosTerminal): Promise<void> {
    const cached = await this.db.loadSession(terminal.id);
    let session: PosSession | null = cached && !cached.closed ? cached.session : null;

    try {
      const remote = await firstValueFrom(this.api.currentSession(terminal.id));
      session = remote;
      if (remote) {
        await this.db.saveSession({
          pos_terminal_id: terminal.id,
          session: blindSession(remote),
          closed: false,
        });
      } else if (cached) {
        await this.db.clearSession(terminal.id);
      }
    } catch {
      // Offline: an already open shift can be resumed from the cache.
    }

    this.session.set(session ? blindSession(session) : null);
    await this.reloadSessionData();
  }

  private async reloadSessionData(): Promise<void> {
    const session = this.session();
    if (!session) {
      this.movements.set([]);
      this.parked.set([]);
      this.localOrders.set([]);
      return;
    }
    this.movements.set(await this.db.listCashMovements(session.id));
    this.parked.set(await this.db.listParked(session.id));
    this.localOrders.set(await this.db.listLocalOrders(session.id));
  }

  /** Opens the shift with the counted opening float. The contract has no offline session open: it needs the API. */
  async openSession(openingCashFloat: string): Promise<PosSession> {
    const terminal = this.requireTerminal();
    const session = blindSession(
      await this.callApi(this.api.openSession(terminal.id, openingCashFloat, newUuid())),
    );
    await this.db.saveSession({ pos_terminal_id: terminal.id, session, closed: false });
    this.session.set(session);
    await this.reloadSessionData();
    return session;
  }

  // --- Cash drawer ---

  /** Records a cash in/out/safe drop: idempotent by uuid, sent now when online and queued when it cannot be sent. */
  async recordCashMovement(
    type: PosCashMovementType,
    amount: string,
    reason: string | null,
  ): Promise<void> {
    const session = this.requireSession();
    const movement: PosCashMovementInput = {
      client_offline_uuid: newUuid(),
      type,
      amount,
      reason,
      occurred_at: new Date().toISOString(),
    };
    await this.db.putCashMovement({
      ...movement,
      occurred_at: movement.occurred_at ?? '',
      pos_session_id: session.id,
      synced: false,
    });

    let sent = false;
    if (this.sync.online()) {
      try {
        await firstValueFrom(this.api.recordCashMovement(session.id, movement));
        await this.db.markCashMovementSynced(movement.client_offline_uuid);
        sent = true;
      } catch (error) {
        if (!isRetryableFailure(error)) {
          throw new PosBusinessError(
            errorMessageOf(error) ?? 'refused',
            (error as HttpErrorResponse).status,
          );
        }
      }
    }
    if (!sent) {
      await this.sync.enqueueCashMovement(session.id, movement);
    }
    this.movements.set(await this.db.listCashMovements(session.id));
  }

  /** The live X report: from the API when reachable, else a local approximation marked `local`. */
  async xReport(): Promise<PosXReport> {
    const session = this.requireSession();
    if (this.sync.online()) {
      try {
        return await firstValueFrom(this.api.xReport(session.id));
      } catch {
        // Falls through to the local report.
      }
    }
    await this.reloadSessionData();
    return localXReport(session, this.localOrders(), this.movements(), this.parked().length);
  }

  // --- Parked carts ---

  /** Parks the cart in progress (kept in IndexedDB, mirrored to the server when online) and empties the cart. */
  async park(note: string, tableLabel: string): Promise<void> {
    const session = this.requireSession();
    const terminal = this.requireTerminal();
    if (this.cart.isEmpty()) {
      return;
    }
    this.cart.setNote(note);
    this.cart.setTableLabel(tableLabel);

    const snapshot = this.cart.snapshot();
    const order = this.cart.toOrderInput(session.id, []);
    const entry: PosParkedCart = {
      client_offline_uuid: snapshot.client_offline_uuid,
      pos_terminal_id: terminal.id,
      pos_session_id: session.id,
      cart: snapshot,
      total_gross_cents: this.cart.totals().total_gross_cents,
      parked_at: new Date().toISOString(),
      mirrored: false,
      server_order_id: null,
    };
    await this.db.putParked(entry);

    this.cart.clear();
    await this.db.clearDraft(terminal.id);
    this.parked.set(await this.db.listParked(session.id));

    if (this.sync.online()) {
      try {
        const saved = await firstValueFrom(this.api.parkOrder(order));
        await this.db.putParked({ ...entry, mirrored: true, server_order_id: saved.id });
        this.parked.set(await this.db.listParked(session.id));
      } catch {
        // The local copy is the source of truth; it stays unmirrored.
      }
    }
  }

  /** Resumes a parked cart (the cart in progress, if any, is parked first so nothing is lost). */
  async resume(parked: PosParkedCart): Promise<void> {
    if (!this.cart.isEmpty()) {
      await this.park(this.cart.note(), this.cart.tableLabel());
    }
    this.cart.restore(parked.cart);
    await this.db.deleteParked(parked.client_offline_uuid);
    await this.persistDraft();
    const session = this.session();
    if (session) {
      this.parked.set(await this.db.listParked(session.id));
    }
  }

  async discardParked(parked: PosParkedCart): Promise<void> {
    await this.db.deleteParked(parked.client_offline_uuid);
    const session = this.session();
    if (session) {
      this.parked.set(await this.db.listParked(session.id));
    }
    if (parked.mirrored && parked.server_order_id && this.sync.online()) {
      try {
        await firstValueFrom(this.api.discardOrder(parked.server_order_id));
      } catch {
        // The server copy of a discarded parked order is purged with the shift.
      }
    }
  }

  /** Saves the cart in progress so a reload does not lose it. */
  async persistDraft(): Promise<void> {
    const terminal = this.terminal();
    if (!terminal) {
      return;
    }
    if (this.cart.isEmpty()) {
      await this.db.clearDraft(terminal.id);
    } else {
      await this.db.saveDraft(terminal.id, this.cart.snapshot());
    }
  }

  // --- Customers ---

  /** Quick create: online through the API, otherwise a customer with a client generated id sent later as `new_customer`. */
  async createCustomer(form: PosCustomerForm): Promise<PosCustomer> {
    const { isCompany, ...fields } = form;
    const payload: PosNewCustomer = {
      ...fields,
      company_name: isCompany ? (fields.company_name ?? null) : null,
      first_name: isCompany ? null : (fields.first_name ?? null),
      last_name: isCompany ? null : (fields.last_name ?? null),
    };

    if (this.sync.online()) {
      try {
        const created = await firstValueFrom(this.api.quickCustomer(payload));
        await this.db.upsertCustomer(created);
        return created;
      } catch (error) {
        if (!isRetryableFailure(error)) {
          throw new PosBusinessError(
            errorMessageOf(error) ?? 'refused',
            (error as HttpErrorResponse).status,
          );
        }
      }
    }

    const clientUuid = newUuid();
    const customer: PosCustomer = {
      id: clientUuid,
      display_name: customerDisplayName(payload),
      vat_number: payload.vat_number ?? null,
      fiscal_code: payload.fiscal_code ?? null,
      sdi_code: payload.sdi_code ?? null,
      pec: payload.pec ?? null,
      uid_number: payload.uid_number ?? null,
      country: payload.country,
      email: payload.email ?? null,
      price_list_id: null,
      pending: true,
      new_customer: { ...payload, client_uuid: clientUuid },
    };
    await this.db.upsertCustomer(customer);
    return customer;
  }

  lookupGiftCard(code: string): Promise<PosGiftCardLookup> {
    return firstValueFrom(this.api.lookupGiftCard(code));
  }

  lookupLoyalty(customerId: string): Promise<PosLoyaltyLookup> {
    return firstValueFrom(this.api.lookupLoyalty(customerId));
  }

  // --- Checkout ---

  /**
   * Completes the sale: `POST /orders/complete` when online, else (or when the network fails) the same payload goes into
   * the persisted sync queue and the cashier gets the local receipt. A refusal of the server is raised, not queued.
   */
  async checkout(
    entries: readonly PosPaymentEntry[],
    summary: PosPaymentSummary,
  ): Promise<PosCheckoutResult> {
    const session = this.requireSession();
    const terminal = this.requireTerminal();
    const totals = this.cart.totals();
    const lines = this.cart.lines();
    const customer = this.cart.customer();
    const payments = buildPayments(summary, entries);
    const order: PosOrderInput = this.cart.toOrderInput(session.id, payments);

    let saved: PosOrder | null = null;
    if (this.sync.online()) {
      try {
        saved = await firstValueFrom(this.api.completeOrder(order));
      } catch (error) {
        if (!isRetryableFailure(error)) {
          throw new PosBusinessError(
            errorMessageOf(error) ?? 'refused',
            (error as HttpErrorResponse).status,
          );
        }
      }
    }

    await this.db.putLocalOrder(
      toLocalOrder(
        order,
        totals,
        summary,
        saved ? 'synced' : 'queued',
        saved?.order_number ?? null,
      ),
    );
    if (!saved) {
      await this.sync.enqueueOrder(order);
    }

    const result: PosCheckoutResult = {
      order: saved,
      queued: saved === null,
      localRef: order.client_offline_uuid.slice(0, 8).toUpperCase(),
      orderNumber: saved?.order_number ?? null,
      invoiceNumber:
        saved?.invoice?.invoice_number ?? saved?.commercial_document?.document_number ?? null,
      qrBillUrl: saved?.invoice?.qr_bill_url ?? null,
      issuedAt: order.issued_at,
      documentType: order.document_type,
      lines,
      totals,
      summary,
      payments,
      customer,
      currency: this.currency(),
      terminalName: terminal.name,
      unverifiedGiftCards: entries.some((entry) => entry.unverified === true),
    };

    this.cart.clear();
    await this.db.clearDraft(terminal.id);
    await this.reloadSessionData();
    return result;
  }

  // --- Closing ---

  /** Moves the shift to `closing_control`. Refused while orders wait in the sync queue. */
  async beginClosing(): Promise<void> {
    const session = this.requireSession();
    if (!canStartClosing(this.sync.pendingCount())) {
      throw new PosBusinessError('sync_pending', 0);
    }
    const updated = blindSession(await this.callApi(this.api.beginClosing(session.id)));
    this.session.set(updated);
    const terminal = this.requireTerminal();
    await this.db.saveSession({ pos_terminal_id: terminal.id, session: updated, closed: false });
  }

  /** Closes the shift blind (only the counted cash is sent) and posts it to the general ledger. */
  async closeSession(payload: PosClosePayload): Promise<PosCloseResult> {
    const session = this.requireSession();
    const terminal = this.requireTerminal();
    const result = await this.callApi(this.api.closeSession(session.id, payload));
    this.closeResult.set(result);
    await this.db.clearSession(terminal.id);
    await this.db.clearDraft(terminal.id);
    return result;
  }

  /** After the Z report was shown: back to the shift gate. */
  finishClosing(): void {
    this.closeResult.set(null);
    this.session.set(null);
    this.movements.set([]);
    this.parked.set([]);
    this.localOrders.set([]);
    this.cart.clear();
  }

  // --- Helpers ---

  /** Runs an API call and turns a refusal into a `PosBusinessError` with the server message. */
  private async callApi<T>(call: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(call);
    } catch (error) {
      if (error instanceof HttpErrorResponse) {
        throw new PosBusinessError(errorMessageOf(error) ?? `HTTP ${error.status}`, error.status);
      }
      throw error;
    }
  }

  private requireTerminal(): PosTerminal {
    const terminal = this.terminal();
    if (!terminal) {
      throw new Error('No terminal selected');
    }
    return terminal;
  }

  private requireSession(): PosSession {
    const session = this.session();
    if (!session) {
      throw new Error('No open session');
    }
    return session;
  }
}
