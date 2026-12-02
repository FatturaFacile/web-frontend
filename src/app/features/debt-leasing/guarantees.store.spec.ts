import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtLeasingApiService } from '@core';
import {
  alerts,
  commission,
  envelope,
  facility,
  forecast,
  guarantee,
} from './debt-leasing.fixtures';
import { GuaranteesStore } from './guarantees.store';

describe('GuaranteesStore', () => {
  const api = {
    listGuarantees: vi.fn(),
    listFacilities: vi.fn(),
    listAlerts: vi.fn(),
    getCommissionForecast: vi.fn(),
    getGuaranteeCommissions: vi.fn(),
    createGuarantee: vi.fn(),
    updateGuarantee: vi.fn(),
    createFacility: vi.fn(),
    updateFacility: vi.fn(),
    releaseGuarantee: vi.fn(),
    callGuarantee: vi.fn(),
    postCommission: vi.fn(),
    acknowledgeAlert: vi.fn(),
    checkAlerts: vi.fn(),
  };
  let store: InstanceType<typeof GuaranteesStore>;

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listGuarantees.mockReturnValue(of(envelope([guarantee], { total: 1 })));
    api.listFacilities.mockReturnValue(of(envelope([facility])));
    api.listAlerts.mockReturnValue(of(envelope(alerts)));
    api.getCommissionForecast.mockReturnValue(of(envelope(forecast)));
    api.getGuaranteeCommissions.mockReturnValue(of(envelope([commission])));
    TestBed.configureTestingModule({
      providers: [GuaranteesStore, { provide: DebtLeasingApiService, useValue: api }],
    });
    store = TestBed.inject(GuaranteesStore);
  });

  it('loads the register, the facilities, the alerts and the forecast, with the months in order', async () => {
    await store.loadAll();

    expect(store.guarantees()).toHaveLength(1);
    expect(store.facilities()[0].utilization_percent).toBe('95.00');
    expect(store.alerts()).toHaveLength(1);
    expect(store.forecastMonths()).toEqual([
      { month: '2026-12', amount: '300.00' },
      { month: '2027-01', amount: '150.00' },
    ]);
  });

  it('filters the register by status and purpose', async () => {
    await store.load({ status: 'expiring_soon', purpose: 'customs_guarantee' });

    expect(api.listGuarantees).toHaveBeenCalledWith({
      status: 'expiring_soon',
      purpose: 'customs_guarantee',
    });
  });

  it('opens the commission schedule of a guarantee and closes it', async () => {
    await store.openCommissions(guarantee);

    expect(store.commissionsOf()?.guarantee_number).toBe('GAR-1');
    expect(store.commissions()).toHaveLength(1);

    await store.openCommissions(null);
    expect(store.commissionsOf()).toBeNull();
    expect(store.commissions()).toEqual([]);
  });

  it('releases a guarantee and reloads everything the figures depend on', async () => {
    api.releaseGuarantee.mockReturnValue(
      of(envelope({ ...guarantee, status: 'released_returned' })),
    );

    const outcome = await store.release(guarantee.id, {
      event_date: '2026-12-02',
      notes: 'Deed back',
    });

    expect(outcome.ok).toBe(true);
    expect(api.releaseGuarantee).toHaveBeenCalledWith(guarantee.id, {
      event_date: '2026-12-02',
      notes: 'Deed back',
    });
    expect(api.listGuarantees).toHaveBeenCalledTimes(1);
    expect(api.listFacilities).toHaveBeenCalledTimes(1);
  });

  it('refuses an escussion above the guaranteed amount with its error key', async () => {
    api.callGuarantee.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'called_amount_exceeds_guarantee' },
          }),
      ),
    );

    const outcome = await store.call(guarantee.id, { called_amount: '999999' });

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('debtLeasing.error.called_amount_exceeds_guarantee');
    expect(api.listGuarantees).not.toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });

  it('saves a guarantee and a facility, creating or updating', async () => {
    api.createGuarantee.mockReturnValue(of(envelope(guarantee)));
    api.updateGuarantee.mockReturnValue(of(envelope(guarantee)));
    api.createFacility.mockReturnValue(of(envelope(facility)));
    api.updateFacility.mockReturnValue(of(envelope(facility)));

    await store.saveGuarantee({ guarantee_number: 'G' } as never);
    await store.saveGuarantee({ guarantee_number: 'G' } as never, guarantee.id);
    await store.saveFacility({ code: 'F' } as never);
    await store.saveFacility({ code: 'F' } as never, facility.id);

    expect(api.createGuarantee).toHaveBeenCalledTimes(1);
    expect(api.updateGuarantee).toHaveBeenCalledWith(guarantee.id, { guarantee_number: 'G' });
    expect(api.createFacility).toHaveBeenCalledTimes(1);
    expect(api.updateFacility).toHaveBeenCalledWith(facility.id, { code: 'F' });
  });

  it('reports a facility ceiling refusal with its parameters', async () => {
    api.createGuarantee.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              code: 'facility_ceiling_exceeded',
              context: { facility: 'CAST-1', ceiling: '100000.00', used: '95000.00' },
            },
          }),
      ),
    );

    const outcome = await store.saveGuarantee({ guarantee_number: 'G' } as never);

    expect(outcome.params).toEqual({ facility: 'CAST-1', ceiling: '100000.00', used: '95000.00' });
  });

  it('posts a commission and acknowledges an alert', async () => {
    api.postCommission.mockReturnValue(of(envelope(commission)));
    api.acknowledgeAlert.mockReturnValue(of(envelope(alerts[0])));

    expect((await store.postCommission(commission.id)).ok).toBe(true);
    expect(api.postCommission).toHaveBeenCalledWith(commission.id, undefined);
    expect((await store.acknowledge('alert-1')).ok).toBe(true);
    expect(api.acknowledgeAlert).toHaveBeenCalledWith('alert-1');
  });

  it('runs the check now and keeps what it found', async () => {
    api.checkAlerts.mockReturnValue(
      of(
        envelope({
          guarantees_checked: 4,
          alerts_created: 2,
          status_changes: 1,
          facilities_checked: 1,
        }),
      ),
    );

    const outcome = await store.checkNow();

    expect(outcome.ok).toBe(true);
    expect(store.lastCheck()?.alerts_created).toBe(2);
    expect(api.listAlerts).toHaveBeenCalledTimes(1);
  });
});
