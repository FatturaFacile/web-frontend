import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { CiAdjustment, CiClaim, CiGapRow, CiPolicy, CorporateInsuranceApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdjustmentsStore } from './adjustments.store';
import { ClaimDossierStore } from './claim-dossier.store';
import { ClaimsStore } from './claims.store';
import { PoliciesStore } from './policies.store';
import { UncoveredAssetsStore } from './uncovered-assets.store';

const wrap = <T>(data: T) => of({ success: true, message: 'ok', data, meta: undefined });
const paged = <T>(data: T[], page = 1, total = data.length) =>
  of({
    success: true,
    message: 'ok',
    data,
    meta: {
      current_page: page,
      per_page: 20,
      total,
      last_page: Math.max(1, Math.ceil(total / 20)),
    },
  });
const problem = (code: string, status = 422, errors?: Record<string, string[]>) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail: code, errors } }));

const policy = (id: string, extra: Partial<CiPolicy> = {}): CiPolicy =>
  ({
    id,
    policy_number: `POL-${id}`,
    insurer_name: 'Insurer',
    category: 'RCT_RCO',
    status: 'ACTIVE',
    currency: 'CHF',
    provisional_premium: 1000,
    is_adjustable: true,
    adjustment_basis: 'REVENUE_BY_GEO',
    adjustment_rate_per_mille: 1,
    adjustment_rate_overrides: {},
    minimum_guaranteed_premium: 0,
    tax_rate: 5,
    ...extra,
  }) as CiPolicy;

const gap = (id: string, policies: string[]): CiGapRow => ({
  asset_type: 'fixed_asset',
  asset_id: id,
  asset_label: `asset ${id}`,
  suggested_value: '1000.00',
  currency: 'CHF',
  acquired_on: null,
  newly_acquired: false,
  required_categories: [],
  suggested_policies: policies.map((item) => ({
    id: item,
    policy_number: item,
    category: 'PROPERTY_ALL_RISKS',
    insurer_name: 'I',
  })),
});

describe('corporate insurance stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {};
    for (const name of [
      'getDictionaries',
      'listPolicies',
      'createPolicy',
      'updatePolicy',
      'deletePolicy',
      'getPolicy',
      'getUncoveredAssets',
      'attachAssets',
      'extractCertifiedData',
      'listAdjustments',
      'createAdjustment',
      'updateAdjustment',
      'certifyAdjustment',
      'submitAdjustment',
      'settleAdjustment',
      'postAdjustmentAccrual',
      'deleteAdjustment',
      'listClaims',
      'createClaim',
      'updateClaim',
      'deleteClaim',
      'getClaim',
      'getSettlementBreakdown',
      'settleIndemnity',
      'uploadClaimAttachment',
    ]) {
      api[name] = vi.fn();
    }
    TestBed.configureTestingModule({
      // The stores are provided by the component that owns them, so the spec provides them too.
      providers: [
        { provide: CorporateInsuranceApiService, useValue: api },
        PoliciesStore,
        UncoveredAssetsStore,
        AdjustmentsStore,
        ClaimsStore,
        ClaimDossierStore,
      ],
    });
  });

  describe('policy list', () => {
    it('loads the page with the filters and goes back to the first page when a filter changes', async () => {
      api['listPolicies'].mockReturnValue(paged([policy('1')], 1, 45));
      const store = TestBed.inject(PoliciesStore);

      await store.load();
      expect(store.rows()).toHaveLength(1);
      expect(store.meta()?.total).toBe(45);

      await store.setPage(3);
      expect(api['listPolicies']).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3 }));

      await store.setFilters({ status: 'ACTIVE', expiring_within_days: 90 });
      expect(api['listPolicies']).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, status: 'ACTIVE', expiring_within_days: 90 }),
      );

      await store.resetFilters();
      expect(store.filters()).toEqual({ page: 1, per_page: 20 });
    });

    it('keeps the translation key of a failed load', async () => {
      api['listPolicies'].mockReturnValue(problem('policy_not_found', 404));
      const store = TestBed.inject(PoliciesStore);

      await store.load();
      expect(store.error()).toBe('corporate_insurance.error.policy_not_found');
      expect(store.loading()).toBe(false);
    });

    it('answers the field errors of a refused save and reloads after a good one', async () => {
      api['listPolicies'].mockReturnValue(paged([]));
      const store = TestBed.inject(PoliciesStore);

      api['createPolicy'].mockReturnValueOnce(
        problem('validation', 422, { policy_number: ['taken'] }),
      );
      const refused = await store.save(null, {} as never);
      expect(refused.ok).toBe(false);
      expect(refused.errors['policy_number']).toEqual(['taken']);
      expect(api['listPolicies']).not.toHaveBeenCalled();

      api['updatePolicy'].mockReturnValueOnce(wrap(policy('1')));
      const saved = await store.save('1', {} as never);
      expect(saved.ok).toBe(true);
      expect(api['updatePolicy']).toHaveBeenCalledWith('1', {});
      expect(api['listPolicies']).toHaveBeenCalledTimes(1);
    });

    it('takes the tax presets from the dictionaries', async () => {
      api['listPolicies'].mockReturnValue(paged([]));
      api['getDictionaries'].mockReturnValue(
        wrap({
          locale: 'en',
          texts: {},
          catalogs: { tax_presets: { rates: { CH: { RCT_RCO: 5 } } } },
        }),
      );
      const store = TestBed.inject(PoliciesStore);

      await store.init();
      expect(store.presets()?.rates['CH']['RCT_RCO']).toBe(5);
    });
  });

  describe('uncovered assets drawer', () => {
    it('selects rows and assigns them to the policy with the suggested value', async () => {
      api['getUncoveredAssets'].mockReturnValue(wrap([gap('a', ['p1', 'p2']), gap('b', ['p2'])]));
      api['attachAssets'].mockReturnValue(wrap([]));
      const store = TestBed.inject(UncoveredAssetsStore);

      await store.load();
      store.toggle(store.rows()[0], true);
      store.toggle(store.rows()[1], true);
      expect(store.allSelected()).toBe(true);
      expect(store.suggestedPolicyIds()).toEqual(['p2']);

      const outcome = await store.assign('p2');
      expect(outcome.ok).toBe(true);
      expect(api['attachAssets']).toHaveBeenCalledWith('p2', {
        assets: [
          { asset_type: 'fixed_asset', asset_id: 'a', declared_value: 1000 },
          { asset_type: 'fixed_asset', asset_id: 'b', declared_value: 1000 },
        ],
      });
      expect(store.selected()).toEqual([]);
    });

    it('does nothing for an empty selection, and keeps the selection when the API refuses', async () => {
      api['getUncoveredAssets'].mockReturnValue(wrap([gap('a', ['p1'])]));
      const store = TestBed.inject(UncoveredAssetsStore);
      await store.load();

      expect((await store.assign('p1')).ok).toBe(false);
      expect(api['attachAssets']).not.toHaveBeenCalled();

      store.toggleAll(true);
      api['attachAssets'].mockReturnValueOnce(problem('asset_already_covered'));
      const outcome = await store.assign('p1');
      expect(outcome.errorKey).toBe('corporate_insurance.error.asset_already_covered');
      expect(store.selected()).toHaveLength(1);

      store.toggle(store.rows()[0], false);
      expect(store.selected()).toEqual([]);
    });

    it('reloads the rows when the sites are included', async () => {
      api['getUncoveredAssets'].mockReturnValue(wrap([]));
      const store = TestBed.inject(UncoveredAssetsStore);

      await store.setIncludeSites(true);
      expect(api['getUncoveredAssets']).toHaveBeenCalledWith(true);
    });
  });

  describe('premium adjustment wizard', () => {
    const extraction = {
      fiscal_year: 2027,
      period_start: '2027-01-01',
      period_end: '2027-12-31',
      currency: 'CHF',
      revenue_by_zone: { CH: '1000000.00', IT: '0.00' },
      payroll: {
        by_risk_class: {},
        gross_total: '0',
        occupational_accident_basis: '0',
        non_occupational_basis: '0',
        employees: 0,
        payslips: 0,
      },
      inventory: { average_value: '0.00', snapshots: 0 },
      assets: { items: [], total_declared_value: '0.00', total_book_value: '0.00' },
    };

    const prepare = async () => {
      api['listAdjustments'].mockReturnValue(paged([]));
      api['listPolicies'].mockReturnValue(
        paged([policy('p1'), policy('p2', { is_adjustable: false })]),
      );
      const store = TestBed.inject(AdjustmentsStore);
      await store.init();
      return store;
    };

    it('offers the adjustable policies only', async () => {
      const store = await prepare();

      expect(store.policies().map((item) => item.id)).toEqual(['p1']);
    });

    it('extracts the certified data and recomputes the preview with the overrides', async () => {
      const store = await prepare();
      api['extractCertifiedData'].mockReturnValue(
        wrap({ policy_id: 'p1', extraction, calculation: {} }),
      );

      store.selectPolicy('p1');
      store.setFiscalYear(2027);
      expect(store.provisionalPaid()).toBe(1000);
      expect(store.calculation()).toBeNull();

      const outcome = await store.extract();
      expect(outcome.ok).toBe(true);
      expect(api['extractCertifiedData']).toHaveBeenCalledWith({
        policy_id: 'p1',
        fiscal_year: new Date().getFullYear() - 1,
        provisional_premium_paid: 1000,
      });
      expect(store.bases().map((item) => item.key)).toEqual(['CH', 'IT']);
      expect(store.calculation()?.finalPremium).toBe(1000);
      expect(store.calculation()?.delta).toBe(0);

      store.setOverride('CH', 2_000_000);
      expect(store.calculation()?.finalPremium).toBe(2000);
      expect(store.calculation()?.delta).toBe(1000);
      expect(store.calculation()?.direction).toBe('payable');
    });

    it('drops the extraction when the policy or the year changes', async () => {
      const store = await prepare();
      api['extractCertifiedData'].mockReturnValue(
        wrap({ policy_id: 'p1', extraction, calculation: {} }),
      );
      store.selectPolicy('p1');
      await store.extract();
      expect(store.preview()).not.toBeNull();

      store.setFiscalYear(2026);
      expect(store.preview()).toBeNull();
    });

    it('saves the draft with the clean overrides and the notes, then walks the status path', async () => {
      const store = await prepare();
      api['extractCertifiedData'].mockReturnValue(
        wrap({ policy_id: 'p1', extraction, calculation: {} }),
      );
      store.selectPolicy('p1');
      await store.extract();
      store.setOverride('CH', 1_500_000);
      store.setOverride('IT', null);
      store.setNotes('  Audited figures  ');

      const draft = {
        id: 'a1',
        status: 'DRAFT',
        adjustment_delta: 500,
        accrual_journal_entry_id: null,
      } as unknown as CiAdjustment;
      api['createAdjustment'].mockReturnValue(wrap(draft));
      expect((await store.saveDraft()).ok).toBe(true);
      expect(api['createAdjustment']).toHaveBeenCalledWith({
        policy_id: 'p1',
        fiscal_year: new Date().getFullYear() - 1,
        manual_overrides: { CH: 1_500_000 },
        override_notes: 'Audited figures',
        provisional_premium_paid: 1000,
      });
      expect(store.actions().certify).toBe(true);
      expect(store.actions().submit).toBe(false);

      api['certifyAdjustment'].mockReturnValue(wrap({ ...draft, status: 'CERTIFIED' }));
      await store.certify();
      expect(store.current()?.status).toBe('CERTIFIED');
      expect(store.actions().submit).toBe(true);

      api['submitAdjustment'].mockReturnValue(wrap({ ...draft, status: 'SUBMITTED' }));
      await store.submit();
      api['settleAdjustment'].mockReturnValue(wrap({ ...draft, status: 'INVOICED_SETTLED' }));
      await store.settle('INV-1');
      expect(api['settleAdjustment']).toHaveBeenCalledWith('a1', { settlement_reference: 'INV-1' });

      api['postAdjustmentAccrual'].mockReturnValue(
        wrap({ ...draft, status: 'INVOICED_SETTLED', accrual_journal_entry_id: 'je1' }),
      );
      await store.postAccrual('2027-12-31');
      expect(api['postAdjustmentAccrual']).toHaveBeenCalledWith('a1', {
        posting_date: '2027-12-31',
      });
      expect(store.actions().postAccrual).toBe(false);
    });

    it('keeps the refusal of a step and leaves the adjustment as it was', async () => {
      const store = await prepare();
      api['updateAdjustment'].mockReturnValue(wrap({ id: 'a1', status: 'DRAFT' }));
      store.selectPolicy('p1');
      await store.reopen({
        id: 'a1',
        policy_id: 'p1',
        fiscal_year: 2027,
        status: 'DRAFT',
        manual_overrides: {},
        extracted_data: null,
      } as unknown as CiAdjustment);
      expect(store.step()).toBe(0);

      api['certifyAdjustment'].mockReturnValue(problem('adjustment_not_draft'));
      const outcome = await store.certify();
      expect(outcome.errorKey).toBe('corporate_insurance.error.adjustment_not_draft');
      expect(store.current()?.status).toBe('DRAFT');
      expect(store.error()).toBe('corporate_insurance.error.adjustment_not_draft');
    });
  });

  describe('claims', () => {
    it('filters the list by the direction of the tab and asks for a bigger page for the board', async () => {
      api['listClaims'].mockReturnValue(paged([]));
      api['listPolicies'].mockReturnValue(paged([policy('p1')]));
      const store = TestBed.inject(ClaimsStore);

      await store.init();
      expect(store.policies()).toHaveLength(1);

      await store.setTab('passive');
      expect(api['listClaims']).toHaveBeenLastCalledWith(
        expect.objectContaining({ direction: 'PASSIVE_THIRD_PARTY_LIABILITY', per_page: 20 }),
      );

      await store.setView('board');
      expect(api['listClaims']).toHaveBeenLastCalledWith(
        expect.objectContaining({ per_page: 100 }),
      );

      await store.setTab('all');
      expect(api['listClaims']).toHaveBeenLastCalledWith(
        expect.objectContaining({ direction: null }),
      );
    });
  });

  describe('claim dossier', () => {
    const claim = (extra: Partial<CiClaim> = {}) =>
      ({
        id: 'c1',
        status: 'APPROVED',
        appraisal_recognized_amount: 1000,
        indemnity_outstanding: 700,
        attachments: [],
        ...extra,
      }) as CiClaim;

    it('opens the dossier with the settlement breakdown once appraised', async () => {
      api['getClaim'].mockReturnValue(wrap(claim()));
      api['getSettlementBreakdown'].mockReturnValue(
        wrap({ recognized: '1000.00', net_indemnity: '700.00' }),
      );
      const store = TestBed.inject(ClaimDossierStore);

      await store.open('c1');
      expect(store.claim()?.id).toBe('c1');
      expect(store.breakdown()?.net_indemnity).toBe('700.00');

      api['getClaim'].mockReturnValue(wrap(claim({ appraisal_recognized_amount: null })));
      await store.open('c1');
      expect(store.breakdown()).toBeNull();
    });

    it('records the indemnity receipt and reloads the dossier', async () => {
      api['getClaim'].mockReturnValue(wrap(claim()));
      api['getSettlementBreakdown'].mockReturnValue(wrap({}));
      api['settleIndemnity'].mockReturnValue(
        wrap(claim({ status: 'CLOSED', indemnity_outstanding: 0 })),
      );
      const store = TestBed.inject(ClaimDossierStore);
      await store.open('c1');

      api['getClaim'].mockReturnValue(wrap(claim({ status: 'CLOSED', indemnity_outstanding: 0 })));
      const outcome = await store.settle({ amount: 700, received_date: '2028-03-01' });

      expect(outcome.ok).toBe(true);
      expect(api['settleIndemnity']).toHaveBeenCalledWith('c1', {
        amount: 700,
        received_date: '2028-03-01',
      });
      expect(store.claim()?.status).toBe('CLOSED');
    });

    it('answers the translated refusal of the API when the receipt exceeds the outstanding amount', async () => {
      api['getClaim'].mockReturnValue(wrap(claim()));
      api['getSettlementBreakdown'].mockReturnValue(wrap({}));
      api['settleIndemnity'].mockReturnValue(problem('settlement_exceeds_expected'));
      const store = TestBed.inject(ClaimDossierStore);
      await store.open('c1');

      const outcome = await store.settle({ amount: 5000 });

      expect(outcome.ok).toBe(false);
      expect(outcome.errorKey).toBe('corporate_insurance.error.settlement_exceeds_expected');
      expect(store.error()).toBe('corporate_insurance.error.settlement_exceeds_expected');
      expect(store.busy()).toBe(false);
    });

    it('uploads a document as a file and a kind', async () => {
      api['getClaim'].mockReturnValue(wrap(claim()));
      api['getSettlementBreakdown'].mockReturnValue(wrap({}));
      api['uploadClaimAttachment'].mockReturnValue(wrap({ id: 'f1' }));
      const store = TestBed.inject(ClaimDossierStore);
      await store.open('c1');
      const file = new File(['x'], 'photo.png', { type: 'image/png' });

      const outcome = await store.upload(file, 'photo');

      expect(outcome.ok).toBe(true);
      expect(api['uploadClaimAttachment']).toHaveBeenCalledWith('c1', file, 'photo');
    });
  });
});
