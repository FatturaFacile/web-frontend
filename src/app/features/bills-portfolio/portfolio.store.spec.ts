import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BillsPortfolioApiService, CrmApiService, TreasuryApiService } from '@core';
import { contactName, PortfolioStore } from './portfolio.store';

describe('contactName', () => {
  it('prefers the company name, falls back to the person and tolerates a missing contact', () => {
    expect(contactName({ company_name: 'Acme SRL', first_name: 'A', last_name: 'B' } as never)).toBe('Acme SRL');
    expect(contactName({ company_name: null, first_name: 'Anna', last_name: 'Rossi' } as never)).toBe('Anna Rossi');
    expect(contactName({ company_name: null, first_name: null, last_name: 'Rossi' } as never)).toBe('Rossi');
    expect(contactName(null)).toBe('');
  });
});

describe('PortfolioStore', () => {
  const api = {
    getDictionary: vi.fn(),
    listEffects: vi.fn(),
    getDashboard: vi.fn(),
    getEffect: vi.fn(),
    getEligibleInstallments: vi.fn(),
    getSupplierOpenItems: vi.fn(),
    calculateStampDuty: vi.fn(),
    registerEffect: vi.fn(),
    updateEffect: vi.fn(),
    endorse: vi.fn(),
    settle: vi.fn(),
    previewRenewal: vi.fn(),
    renew: vi.fn(),
  };
  const crm = { getClients: vi.fn(), getSuppliers: vi.fn() };
  const treasury = { getBankAccounts: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    api.getDictionary.mockReturnValue(of({ data: { effect_types: ['RIBA', 'CAMBIALE'] } }));
    api.listEffects.mockReturnValue(of({ data: [{ id: 'e1' }], meta: { total: 57 } }));
    api.getDashboard.mockReturnValue(of({ data: { kpi: 1 } }));
    api.getEffect.mockReturnValue(of({ data: { id: 'e1', status: 'fresh' } }));
    crm.getClients.mockReturnValue(of({ data: [{ id: 'c1' }] }));
    crm.getSuppliers.mockReturnValue(of({ data: [{ id: 's1' }] }));
    treasury.getBankAccounts.mockReturnValue(of({ data: [{ id: 'b1' }] }));
    TestBed.configureTestingModule({
      providers: [
        PortfolioStore,
        { provide: BillsPortfolioApiService, useValue: api },
        { provide: CrmApiService, useValue: crm },
        { provide: TreasuryApiService, useValue: treasury },
      ],
    });
  });

  it('loads the lookups, the effects and the dashboard on init', async () => {
    const store = TestBed.inject(PortfolioStore);

    await store.init();

    expect(store.effectTypes()).toEqual(['RIBA', 'CAMBIALE']);
    expect(store.customers()).toHaveLength(1);
    expect(store.suppliers()).toHaveLength(1);
    expect(store.banks()).toHaveLength(1);
    expect(store.effects()).toHaveLength(1);
    expect(store.total()).toBe(57);
    expect(store.dashboard()).toEqual({ kpi: 1 });
    expect(store.loading()).toBe(false);
  });

  it('exposes no effect types before the dictionary arrives', () => {
    expect(TestBed.inject(PortfolioStore).effectTypes()).toEqual([]);
  });

  it('keeps the error key when init fails', async () => {
    crm.getClients.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { code: 'forbidden' } })));
    const store = TestBed.inject(PortfolioStore);

    await store.init();

    expect(store.loading()).toBe(false);
    expect(store.error()).toBe('portfolio.error.forbidden');
  });

  it('merges filters, goes back to page one and sends the paging', async () => {
    const store = TestBed.inject(PortfolioStore);

    await store.setPage(2, 100);
    await store.setFilters({ status: 'IN_PORTAFOGLIO' } as never);

    expect(store.page()).toBe(1);
    expect(api.listEffects).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'IN_PORTAFOGLIO', page: 1, per_page: 100 }),
    );
  });

  it('opens and closes the detail, and refreshes it with the list', async () => {
    const store = TestBed.inject(PortfolioStore);

    await store.openDetail('e1');
    expect(store.detail()?.id).toBe('e1');

    api.getEffect.mockReturnValue(of({ data: { id: 'e1', status: 'refreshed' } }));
    await store.refresh();
    expect((store.detail() as unknown as { status: string }).status).toBe('refreshed');

    store.closeDetail();
    expect(store.detail()).toBeNull();
  });

  it('empties the receivables and supplier items without calling the API when no party is chosen', async () => {
    const store = TestBed.inject(PortfolioStore);

    await store.loadReceivables(null);
    await store.loadSupplierItems(null);

    expect(store.receivables()).toEqual([]);
    expect(store.supplierItems()).toEqual([]);
    expect(api.getEligibleInstallments).not.toHaveBeenCalled();
    expect(api.getSupplierOpenItems).not.toHaveBeenCalled();
  });

  it('loads the open items of the chosen customer and supplier and empties them on failure', async () => {
    api.getEligibleInstallments.mockReturnValue(of({ data: [{ id: 'i1' }] }));
    api.getSupplierOpenItems.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'ap_down' } })),
    );
    const store = TestBed.inject(PortfolioStore);

    await store.loadReceivables('c1');
    await store.loadSupplierItems('s1');

    expect(store.receivables()).toHaveLength(1);
    expect(store.supplierItems()).toEqual([]);
    expect(store.error()).toBe('portfolio.error.ap_down');
  });

  it('answers null when the stamp duty cannot be calculated', async () => {
    api.calculateStampDuty
      .mockReturnValueOnce(of({ data: { duty: '1.80' } }))
      .mockReturnValueOnce(throwError(() => new Error('down')));
    const store = TestBed.inject(PortfolioStore);

    expect(await store.calculateStamp({} as never)).toEqual({ duty: '1.80' });
    expect(await store.calculateStamp({} as never)).toBeNull();
  });

  it('registers an effect and refreshes, returning the created effect', async () => {
    api.registerEffect.mockReturnValue(of({ data: { id: 'new' } }));
    const store = TestBed.inject(PortfolioStore);

    const result = await store.register({} as never);

    expect(result.outcome.ok).toBe(true);
    expect(result.effect).toEqual({ id: 'new' });
    expect(api.listEffects).toHaveBeenCalledOnce();
    expect(store.saving()).toBe(false);
  });

  it('returns the refusal and no effect when the registration fails', async () => {
    api.registerEffect.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { code: 'duplicate_effect', errors: { number: ['Taken'] } } }),
      ),
    );
    const store = TestBed.inject(PortfolioStore);

    const result = await store.register({} as never);

    expect(result.outcome.ok).toBe(false);
    expect(result.outcome.errors).toEqual({ number: ['Taken'] });
    expect(result.effect).toBeNull();
    expect(store.error()).toBe('portfolio.error.duplicate_effect');
    expect(api.listEffects).not.toHaveBeenCalled();
  });

  it('saves the details of an effect and reloads the list', async () => {
    api.updateEffect.mockReturnValue(of({ data: { id: 'e1' } }));
    const store = TestBed.inject(PortfolioStore);

    store.updateDetails('e1', { payment_place: 'Lugano' }).subscribe();
    await new Promise((resolve) => setTimeout(resolve));

    expect(api.updateEffect).toHaveBeenCalledWith('e1', { payment_place: 'Lugano' });
    expect(api.listEffects).toHaveBeenCalledTimes(1);
  });

  it('endorses and settles through the write path', async () => {
    api.endorse.mockReturnValue(of({}));
    api.settle.mockReturnValue(of({}));
    const store = TestBed.inject(PortfolioStore);

    expect((await store.endorse('e1', {} as never)).ok).toBe(true);
    expect((await store.settle('e1', {} as never)).ok).toBe(true);

    expect(api.listEffects).toHaveBeenCalledTimes(2);
  });

  it('previews a renewal without writing, and renews through the write path', async () => {
    api.previewRenewal
      .mockReturnValueOnce(of({ data: { interest: '3.00' } }))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'not_renewable' } })));
    api.renew.mockReturnValue(of({ data: { id: 'renewed' } }));
    const store = TestBed.inject(PortfolioStore);

    expect(await store.previewRenewal('e1', {} as never)).toMatchObject({ figures: { interest: '3.00' } });
    const refused = await store.previewRenewal('e1', {} as never);
    expect(refused.outcome.ok).toBe(false);
    expect(refused.figures).toBeNull();
    expect(api.listEffects).not.toHaveBeenCalled();

    const renewed = await store.renew('e1', {} as never);
    expect(renewed.result).toEqual({ id: 'renewed' });
    expect(api.listEffects).toHaveBeenCalledOnce();
  });
});
