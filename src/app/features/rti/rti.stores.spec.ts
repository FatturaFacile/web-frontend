import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  RtiApiService,
  RtiBilling,
  RtiContainerType,
  RtiEnvelope,
  RtiMovement,
  RtiPickup,
  RtiUnit,
} from '@core';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RtiDirectory } from './rti-directory';
import {
  RtiBalancesStore,
  RtiBillingStore,
  RtiCatalogStore,
  RtiCustodyStore,
  RtiDashboardStore,
  RtiSanitationStore,
  RtiUnitsStore,
} from './rti.stores';

const envelope = <T>(data: T, meta?: RtiEnvelope<T>['meta']): Observable<RtiEnvelope<T>> =>
  of({ success: true, message: 'ok', data, meta });

const problem = (
  code: string,
  detail: string,
  context: Record<string, unknown> = {},
): HttpErrorResponse => new HttpErrorResponse({ status: 422, error: { code, detail, context } });

const unit = (id: string, overrides: Partial<RtiUnit> = {}): RtiUnit =>
  ({
    id,
    rti_container_type_id: 't1',
    serial_number: `IBC-${id}`,
    status: 'available_clean',
    current_holder_type: 'warehouse',
    inspection_expired: false,
    type: null,
    ...overrides,
  }) as RtiUnit;

const movement = (id: string): RtiMovement =>
  ({ id, movement_number: `RTI-MOV-${id}` }) as RtiMovement;

const billing = (id: string, overrides: Partial<RtiBilling> = {}): RtiBilling =>
  ({
    id,
    billing_number: `RTI-DEM-${id}`,
    status: 'draft',
    total_amount: 100,
    ...overrides,
  }) as RtiBilling;

describe('RTI stores', () => {
  const api = {
    getDashboard: vi.fn(),
    listTypes: vi.fn(),
    saveType: vi.fn(),
    deleteType: vi.fn(),
    listRules: vi.fn(),
    saveRule: vi.fn(),
    deleteRule: vi.fn(),
    resolveTerms: vi.fn(),
    listUnits: vi.fn(),
    saveUnit: vi.fn(),
    deleteUnit: vi.fn(),
    generateUnits: vi.fn(),
    scanUnit: vi.fn(),
    getTimeline: vi.fn(),
    listMovements: vi.fn(),
    dispatch: vi.fn(),
    registerReturn: vi.fn(),
    transfer: vi.fn(),
    adjust: vi.fn(),
    declareLost: vi.fn(),
    listBalances: vi.fn(),
    getStatement: vi.fn(),
    sendStatement: vi.fn(),
    downloadStatement: vi.fn(),
    listPickups: vi.fn(),
    createPickup: vi.fn(),
    schedulePickup: vi.fn(),
    completePickup: vi.fn(),
    cancelPickup: vi.fn(),
    listQueue: vi.fn(),
    listCycles: vi.fn(),
    openCycle: vi.fn(),
    startCycle: vi.fn(),
    completeCycle: vi.fn(),
    listBillings: vi.fn(),
    getBilling: vi.fn(),
    previewBilling: vi.fn(),
    generateBillings: vi.fn(),
    approveBilling: vi.fn(),
    cancelBilling: vi.fn(),
    invoiceBilling: vi.fn(),
  };

  /** The name resolution is covered by its own spec: here the rows pass through unchanged. */
  const same = <T>(rows: T): Promise<T> => Promise.resolve(rows);
  const directory: Partial<RtiDirectory> = {
    rules: same,
    units: same,
    movements: same,
    balances: same,
    depositEntries: same,
    depositBalances: same,
    billings: same,
    preview: same,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: RtiApiService, useValue: api },
        { provide: RtiDirectory, useValue: directory },
        RtiDashboardStore,
        RtiCatalogStore,
        RtiUnitsStore,
        RtiCustodyStore,
        RtiBalancesStore,
        RtiSanitationStore,
        RtiBillingStore,
      ],
    });
  });

  describe('RtiDashboardStore', () => {
    it('loads the dashboard and keeps the localised refusal of a failure', async () => {
      const store = TestBed.inject(RtiDashboardStore);
      api.getDashboard.mockReturnValueOnce(envelope({ units: { total: 3 } }));

      await store.load();
      expect(store.dashboard()?.units.total).toBe(3);
      expect(store.loading()).toBe(false);

      api.getDashboard.mockReturnValueOnce(throwError(() => problem('X', 'Not allowed')));
      await store.load();
      expect(store.error()?.detail).toBe('Not allowed');
    });
  });

  describe('RtiCatalogStore', () => {
    it('loads the types with the default page size and the filters', async () => {
      const store = TestBed.inject(RtiCatalogStore);
      api.listTypes.mockReturnValue(
        envelope([{ id: 't1', code: 'IBC' } as RtiContainerType], {
          current_page: 1,
          per_page: 25,
          total: 1,
          last_page: 1,
        }),
      );

      await store.loadTypes({ category: 'ibc_tank' });

      expect(api.listTypes).toHaveBeenCalledWith({ per_page: 25, category: 'ibc_tank' });
      expect(store.types()).toHaveLength(1);
      expect(store.typesMeta()?.total).toBe(1);
    });

    it('upserts a saved type and removes a deleted one', async () => {
      const store = TestBed.inject(RtiCatalogStore);
      api.saveType.mockReturnValueOnce(envelope({ id: 't1', code: 'IBC' } as RtiContainerType));
      await store.saveType({ code: 'IBC' }, null);
      api.saveType.mockReturnValueOnce(envelope({ id: 't1', code: 'IBC2' } as RtiContainerType));
      await store.saveType({ code: 'IBC2' }, 't1');

      expect(store.types()).toEqual([{ id: 't1', code: 'IBC2' }]);

      api.deleteType.mockReturnValueOnce(envelope(null));
      expect((await store.removeType('t1')).ok).toBe(true);
      expect(store.types()).toEqual([]);
    });

    it('returns the refusal of a type that is in use without throwing', async () => {
      const store = TestBed.inject(RtiCatalogStore);
      api.deleteType.mockReturnValueOnce(throwError(() => problem('TYPE_IN_USE', 'In use')));

      const outcome = await store.removeType('t1');

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.code).toBe('TYPE_IN_USE');
    });

    it('resolves the terms that apply to a counterparty', async () => {
      const store = TestBed.inject(RtiCatalogStore);
      api.resolveTerms.mockReturnValueOnce(
        envelope({ source: 'counterparty_type_rule', free_days: 10 }),
      );

      const outcome = await store.resolve({
        rti_container_type_id: 't1',
        counterparty_type: 'customer',
        counterparty_id: 'c1',
      });

      expect(outcome.value?.source).toBe('counterparty_type_rule');
    });
  });

  describe('RtiUnitsStore', () => {
    it('prepends the generated units and exposes the compliance refusal of the scan', async () => {
      const store = TestBed.inject(RtiUnitsStore);
      api.generateUnits.mockReturnValueOnce(envelope({ count: 2, units: [unit('1'), unit('2')] }));
      await store.generate({ rti_container_type_id: 't1', count: 2 });
      expect(store.items().map((item) => item.id)).toEqual(['1', '2']);

      api.scanUnit.mockReturnValueOnce(
        envelope({
          unit: unit('1', { status: 'inspection_expired' }),
          can_dispatch: false,
          block: 'inspection_expired',
        }),
      );
      const scan = await store.scan('IBC-1');
      expect(scan.value?.can_dispatch).toBe(false);
      expect(scan.value?.block).toBe('inspection_expired');

      api.scanUnit.mockReturnValueOnce(throwError(() => problem('UNIT_NOT_FOUND', 'No unit')));
      expect((await store.scan('nope')).problem?.code).toBe('UNIT_NOT_FOUND');
    });

    it('removes a deleted unit from the list', async () => {
      const store = TestBed.inject(RtiUnitsStore);
      api.listUnits.mockReturnValueOnce(envelope([unit('1'), unit('2')]));
      await store.load();
      api.deleteUnit.mockReturnValueOnce(envelope(null));

      await store.remove('1');

      expect(store.items().map((item) => item.id)).toEqual(['2']);
    });
  });

  describe('RtiCustodyStore', () => {
    it('prepends the dispatched movements to the ledger', async () => {
      const store = TestBed.inject(RtiCustodyStore);
      api.dispatch.mockReturnValueOnce(envelope([movement('1'), movement('2')]));

      const outcome = await store.dispatch({
        counterparty_type: 'customer',
        counterparty_id: 'c1',
        items: [{ unit: 'IBC-1' }],
      });

      expect(outcome.ok).toBe(true);
      expect(store.items()).toHaveLength(2);
    });

    it('keeps the structured compliance block of a refused dispatch', async () => {
      const store = TestBed.inject(RtiCustodyStore);
      api.dispatch.mockReturnValueOnce(
        throwError(() =>
          problem('BLOCKED_RETURNED_PENDING_SANITATION', 'Blocked', {
            serial_number: 'IBC-1',
            status: 'returned_pending_sanitation',
          }),
        ),
      );

      const outcome = await store.dispatch({
        counterparty_type: 'customer',
        counterparty_id: 'c1',
        items: [{ unit: 'IBC-1' }],
      });

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.code).toBe('BLOCKED_RETURNED_PENDING_SANITATION');
      expect(outcome.problem?.context['status']).toBe('returned_pending_sanitation');
      expect(store.items()).toEqual([]);
    });

    it('records a FIFO return of pool items and an adjustment', async () => {
      const store = TestBed.inject(RtiCustodyStore);
      api.registerReturn.mockReturnValueOnce(envelope([movement('r1')]));
      api.adjust.mockReturnValueOnce(envelope([movement('a1')]));

      await store.receive({
        counterparty_type: 'customer',
        counterparty_id: 'c1',
        items: [{ container_type_id: 'klt', quantity: 40 }],
      });
      await store.adjust({
        counterparty_type: 'customer',
        counterparty_id: 'c1',
        container_type_id: 'klt',
        delta: -2,
        notes: 'recount',
      });

      expect(store.items().map((item) => item.id)).toEqual(['a1', 'r1']);
    });

    it('scans a code and declares a loss without touching the ledger', async () => {
      const store = TestBed.inject(RtiCustodyStore);
      api.scanUnit.mockReturnValueOnce(
        envelope({ unit: unit('1'), can_dispatch: true, block: null }),
      );
      api.declareLost.mockReturnValueOnce(envelope([billing('b1')]));

      expect((await store.scan('IBC-1')).value?.can_dispatch).toBe(true);
      expect((await store.declareLost({ items: [{ unit: 'IBC-1' }] })).value).toHaveLength(1);
      expect(store.items()).toEqual([]);
    });
  });

  describe('RtiBalancesStore', () => {
    it('loads the balances and the open pickup queue', async () => {
      const store = TestBed.inject(RtiBalancesStore);
      api.listBalances.mockReturnValueOnce(envelope([{ id: 'b1' }]));
      api.listPickups.mockReturnValueOnce(envelope([{ id: 'p1', status: 'pending' } as RtiPickup]));

      await store.loadBalances({ counterparty_type: 'customer' });
      await store.loadPickups();

      expect(api.listBalances).toHaveBeenCalledWith({
        per_page: 25,
        counterparty_type: 'customer',
      });
      expect(api.listPickups).toHaveBeenCalledWith({ per_page: 25, open_only: true });
      expect(store.balances()).toHaveLength(1);
      expect(store.pickups()).toHaveLength(1);
    });

    it('replaces a pickup request after it was scheduled, completed or cancelled', async () => {
      const store = TestBed.inject(RtiBalancesStore);
      api.listPickups.mockReturnValueOnce(envelope([{ id: 'p1', status: 'pending' } as RtiPickup]));
      await store.loadPickups();

      api.schedulePickup.mockReturnValueOnce(
        envelope({ id: 'p1', status: 'scheduled_on_route' } as RtiPickup),
      );
      await store.schedulePickup('p1', { scheduled_for: '2026-02-02' });
      expect(store.pickups()[0].status).toBe('scheduled_on_route');

      api.completePickup.mockReturnValueOnce(
        envelope({ id: 'p1', status: 'completed' } as RtiPickup),
      );
      await store.completePickup('p1');
      expect(store.pickups()[0].status).toBe('completed');

      api.cancelPickup.mockReturnValueOnce(throwError(() => problem('PICKUP_NOT_OPEN', 'Closed')));
      expect((await store.cancelPickup('p1')).problem?.code).toBe('PICKUP_NOT_OPEN');
    });

    it('returns the statement, the send result and the PDF blob', async () => {
      const store = TestBed.inject(RtiBalancesStore);
      api.getStatement.mockReturnValueOnce(envelope({ as_of: '2026-01-31', lines: [] }));
      api.sendStatement.mockReturnValueOnce(
        envelope({ sent: true, email: 'a@b.ch', portal_url: 'https://x' }),
      );
      api.downloadStatement.mockReturnValueOnce(of(new Blob(['%PDF'])));

      expect((await store.statement('customer', 'c1')).value?.as_of).toBe('2026-01-31');
      expect((await store.sendStatement('customer', 'c1')).value?.sent).toBe(true);
      expect((await store.downloadStatement('customer', 'c1')).value).toBeInstanceOf(Blob);
    });
  });

  describe('RtiSanitationStore', () => {
    it('reloads the queue after a cycle was opened and completed', async () => {
      const store = TestBed.inject(RtiSanitationStore);
      api.listQueue.mockReturnValue(
        envelope([unit('1', { status: 'returned_pending_sanitation' })]),
      );
      api.openCycle.mockReturnValueOnce(envelope({ id: 'y1', status: 'in_progress' }));
      api.completeCycle.mockReturnValueOnce(envelope({ id: 'y1', status: 'passed' }));

      await store.load();
      await store.openCycle({ rti_serialized_unit_id: '1', cycle_type: 'standard_wash' });
      await store.completeCycle('y1', { outcome: 'passed', certificate_number: 'C-1' });

      expect(api.listQueue).toHaveBeenCalledTimes(3);
    });

    it('requires the certificate of an inspection: the refusal is returned to the dialog', async () => {
      const store = TestBed.inject(RtiSanitationStore);
      api.completeCycle.mockReturnValueOnce(
        throwError(() => problem('CERTIFICATE_REQUIRED', 'Certificate needed')),
      );

      const outcome = await store.completeCycle('y1', { outcome: 'passed' });

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.code).toBe('CERTIFICATE_REQUIRED');
    });

    it('lists the cycles of one unit', async () => {
      const store = TestBed.inject(RtiSanitationStore);
      api.listCycles.mockReturnValueOnce(envelope([{ id: 'y1', status: 'in_progress' }]));

      const outcome = await store.cycles('u1');

      expect(api.listCycles).toHaveBeenCalledWith({ rti_serialized_unit_id: 'u1', per_page: 50 });
      expect(outcome.value).toHaveLength(1);
    });
  });

  describe('RtiBillingStore', () => {
    const run = { period_start: '2026-01-01', period_end: '2026-01-31' };

    it('keeps the preview until the drafts are generated, then clears it', async () => {
      const store = TestBed.inject(RtiBillingStore);
      api.previewBilling.mockReturnValueOnce(
        envelope({ ...run, groups: [], total_by_currency: {} }),
      );
      await store.runPreview(run);
      expect(store.preview()?.period_end).toBe('2026-01-31');

      api.generateBillings.mockReturnValueOnce(envelope([billing('1')]));
      await store.generate(run);

      expect(store.preview()).toBeNull();
      expect(store.items().map((item) => item.id)).toEqual(['1']);
    });

    it('follows a billing from draft to approved to invoiced and cancels another', async () => {
      const store = TestBed.inject(RtiBillingStore);
      api.listBillings.mockReturnValueOnce(envelope([billing('1'), billing('2')]));
      await store.load({ status: 'draft' });

      api.approveBilling.mockReturnValueOnce(envelope(billing('1', { status: 'approved' })));
      await store.approve('1');
      api.invoiceBilling.mockReturnValueOnce(
        envelope(billing('1', { status: 'invoiced', generated_invoice_number: 'FA-1' })),
      );
      await store.invoice('1');
      api.cancelBilling.mockReturnValueOnce(envelope(billing('2', { status: 'cancelled' })));
      await store.cancel('2');

      expect(store.items().find((item) => item.id === '1')?.status).toBe('invoiced');
      expect(store.items().find((item) => item.id === '2')?.status).toBe('cancelled');
    });

    it('prepends the draft buyout billings of lost containers and refuses an unapproved invoice', async () => {
      const store = TestBed.inject(RtiBillingStore);
      api.declareLost.mockReturnValueOnce(
        envelope([billing('9', { billing_type: 'lost_asset_buyout' })]),
      );
      await store.buyout({ items: [{ unit: 'IBC-9' }] });
      expect(store.items()[0].billing_type).toBe('lost_asset_buyout');

      api.invoiceBilling.mockReturnValueOnce(
        throwError(() => problem('BILLING_NOT_APPROVED', 'Approve first')),
      );
      const outcome = await store.invoice('9');
      expect(outcome.problem?.code).toBe('BILLING_NOT_APPROVED');
    });
  });
});
