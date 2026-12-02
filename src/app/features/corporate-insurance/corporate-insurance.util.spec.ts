import { describe, expect, it } from 'vitest';
import { CiClaim, CiExtraction, CiGapRow } from '@core';
import {
  adjustmentActions,
  adjustmentBases,
  adjustmentStep,
  alertColor,
  applyOverrides,
  canLeaveStep,
  checkSettlement,
  claimActions,
  claimTimelineIndex,
  cleanOverrides,
  commonSuggestedPolicyIds,
  componentLabelKey,
  componentPremium,
  computeAdjustment,
  endOfMonth,
  enumKey,
  errorKey,
  gapAssignmentPayload,
  gapKey,
  groupClaimsByStatus,
  hasOverrides,
  isUuid,
  messageParams,
  policyTaxRate,
  roundMoney,
  taxBreakdown,
  toNumber,
} from './corporate-insurance.util';

const gap = (
  id: string,
  policies: string[],
  type: CiGapRow['asset_type'] = 'fixed_asset',
  value: string | number = '1000.50',
): CiGapRow => ({
  asset_type: type,
  asset_id: id,
  asset_label: `asset ${id}`,
  suggested_value: value,
  currency: 'CHF',
  acquired_on: '2028-01-10',
  newly_acquired: false,
  required_categories: ['PROPERTY_ALL_RISKS'],
  suggested_policies: policies.map((policy) => ({
    id: policy,
    policy_number: `POL-${policy}`,
    category: 'PROPERTY_ALL_RISKS',
    insurer_name: 'Insurer',
  })),
});

const extraction: CiExtraction = {
  fiscal_year: 2027,
  period_start: '2027-01-01',
  period_end: '2027-12-31',
  currency: 'CHF',
  revenue_by_zone: {
    CH: '1000000.00',
    IT: '500000.00',
    EU: '0.00',
    USA_CANADA: '0.00',
    REST_OF_WORLD: '0.00',
  },
  payroll: {
    by_risk_class: { BLUE_COLLAR: '300000.00', WHITE_COLLAR: '700000.00' },
    gross_total: '1000000.00',
    occupational_accident_basis: '300000.00',
    non_occupational_basis: '700000.00',
    employees: 12,
    payslips: 144,
  },
  inventory: { average_value: '250000.00', snapshots: 365 },
  assets: { items: [], total_declared_value: '900000.00', total_book_value: '700000.00' },
};

describe('corporate insurance util', () => {
  it('builds the translation keys', () => {
    expect(errorKey('claim_closed')).toBe('corporate_insurance.error.claim_closed');
    expect(errorKey(undefined)).toBe('corporate_insurance.error.generic');
    expect(enumKey('claim_status', 'OPEN')).toBe('corporate_insurance.enum.claim_status.OPEN');
  });

  it('keeps the scalar context of a problem as translation parameters', () => {
    expect(messageParams({ year: 2027, outstanding: '10.00', nested: { a: 1 } })).toEqual({
      year: 2027,
      outstanding: '10.00',
    });
  });

  it('parses amounts and rounds to cents', () => {
    expect(toNumber('12.50')).toBe(12.5);
    expect(toNumber('')).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(roundMoney(10.126)).toBe(10.13);
    expect(roundMoney(-10.126)).toBe(-10.13);
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29');
    expect(isUuid('0b9e4f08-1d7f-4a0c-8f0e-3b4a7a5a9c11')).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
  });

  it('colours the renewal alert by level and lapse', () => {
    expect(alertColor(null, false)).toBe('default');
    expect(alertColor(90, false)).toBe('gold');
    expect(alertColor(60, false)).toBe('orange');
    expect(alertColor(30, false)).toBe('red');
    expect(alertColor(90, true)).toBe('red');
  });

  describe('tax and stamp duty', () => {
    const presets = {
      rates: { IT: { RCT_RCO: 22.25 }, CH: { RCT_RCO: 5 } },
      kinds: { IT: 'INSURANCE_TAX', CH: 'STAMP_DUTY' },
      vat_exemptions: {},
    } as const;

    it('takes the typed rate, else the preset of the jurisdiction and category', () => {
      expect(policyTaxRate(presets as never, 'IT', 'RCT_RCO', null)).toBe(22.25);
      expect(policyTaxRate(presets as never, 'CH', 'RCT_RCO', null)).toBe(5);
      expect(policyTaxRate(presets as never, 'CH', 'RCT_RCO', 3)).toBe(3);
      expect(policyTaxRate(null, 'CH', 'RCT_RCO', null)).toBeNull();
    });

    it('splits a net premium into tax and gross', () => {
      expect(taxBreakdown(1000, 5)).toEqual({ net: 1000, rate: 5, tax: 50, gross: 1050 });
      expect(taxBreakdown(1234.56, 22.25)).toEqual({
        net: 1234.56,
        rate: 22.25,
        tax: 274.69,
        gross: 1509.25,
      });
    });
  });

  describe('premium adjustment calculation', () => {
    it('multiplies the base by the rate per mille', () => {
      expect(componentPremium(1_000_000, 0.5)).toBe(500);
      expect(componentPremium(300_000.004, 2.5)).toBe(750);
    });

    it('sums the components with the rate of the component when the policy sets one', () => {
      const result = computeAdjustment({
        components: [
          { key: 'CH', base: 1_000_000 },
          { key: 'IT', base: 500_000 },
        ],
        defaultRate: 1,
        rateOverrides: { IT: 2 },
        minimumPremium: 0,
        provisionalPaid: 1500,
        taxRate: 5,
      });

      expect(result.components.map((component) => component.premium)).toEqual([1000, 1000]);
      expect(result.declaredBase).toBe(1_500_000);
      expect(result.computedPremium).toBe(2000);
      expect(result.minimumApplied).toBe(false);
      expect(result.finalPremium).toBe(2000);
      expect(result.delta).toBe(500);
      expect(result.taxAmount).toBe(25);
      expect(result.grossDelta).toBe(525);
      expect(result.direction).toBe('payable');
    });

    it('floors the premium at the minimum guaranteed and reports a credit when the paid premium is higher', () => {
      const result = computeAdjustment({
        components: [{ key: 'TOTAL', base: 100_000 }],
        defaultRate: 1,
        rateOverrides: {},
        minimumPremium: 400,
        provisionalPaid: 1000,
        taxRate: 5,
      });

      expect(result.computedPremium).toBe(100);
      expect(result.minimumApplied).toBe(true);
      expect(result.finalPremium).toBe(400);
      expect(result.delta).toBe(-600);
      expect(result.taxAmount).toBe(-30);
      expect(result.grossDelta).toBe(-630);
      expect(result.direction).toBe('credit');
    });

    it('takes the components of the basis from the extraction and applies the overrides', () => {
      expect(adjustmentBases('REVENUE_BY_GEO', extraction).map((item) => item.key)).toEqual([
        'CH',
        'IT',
        'EU',
        'USA_CANADA',
        'REST_OF_WORLD',
      ]);
      expect(adjustmentBases('PAYROLL_BY_RISK_CLASS', extraction)).toEqual([
        { key: 'BLUE_COLLAR', base: 300_000 },
        { key: 'WHITE_COLLAR', base: 700_000 },
      ]);
      expect(adjustmentBases('AVERAGE_INVENTORY_VALUE', extraction)).toEqual([
        { key: 'TOTAL', base: 250_000 },
      ]);
      expect(adjustmentBases('ASSET_VALUE', extraction)).toEqual([{ key: 'TOTAL', base: 900_000 }]);
      expect(adjustmentBases(null, extraction)).toEqual([]);

      const bases = adjustmentBases('PAYROLL_BY_RISK_CLASS', extraction);
      expect(applyOverrides(bases, { BLUE_COLLAR: 350_000, WHITE_COLLAR: null })).toEqual([
        { key: 'BLUE_COLLAR', base: 350_000 },
        { key: 'WHITE_COLLAR', base: 700_000 },
      ]);
    });

    it('drops blank and negative overrides', () => {
      expect(cleanOverrides({ CH: 10.006, IT: null, EU: undefined, USA_CANADA: -1 })).toEqual({
        CH: 10.01,
      });
      expect(hasOverrides({ CH: null })).toBe(false);
      expect(hasOverrides({ CH: 0 })).toBe(true);
    });

    it('labels the components', () => {
      expect(componentLabelKey('CH', 'REVENUE_BY_GEO')).toBe(
        'corporate_insurance.enum.geographic_zone.CH',
      );
      expect(componentLabelKey('BLUE_COLLAR', 'PAYROLL_BY_RISK_CLASS')).toBe(
        'corporate_insurance.enum.risk_class.BLUE_COLLAR',
      );
      expect(componentLabelKey('TOTAL', 'ASSET_VALUE')).toBe(
        'corporate_insurance.enum.adjustment_basis.ASSET_VALUE',
      );
    });
  });

  describe('wizard step gating', () => {
    const gate = { policyId: 'p1', fiscalYear: 2027, extracted: false, overrides: {}, notes: '' };

    it('needs a policy and a plausible year to leave the first step', () => {
      expect(canLeaveStep(0, gate)).toBe(true);
      expect(canLeaveStep(0, { ...gate, policyId: null })).toBe(false);
      expect(canLeaveStep(0, { ...gate, fiscalYear: null })).toBe(false);
      expect(canLeaveStep(0, { ...gate, fiscalYear: 1999 })).toBe(false);
    });

    it('needs the extraction, and notes when anything is overridden, to leave the second step', () => {
      expect(canLeaveStep(1, gate)).toBe(false);
      expect(canLeaveStep(1, { ...gate, extracted: true })).toBe(true);
      expect(canLeaveStep(1, { ...gate, extracted: true, overrides: { CH: 5 } })).toBe(false);
      expect(
        canLeaveStep(1, { ...gate, extracted: true, overrides: { CH: 5 }, notes: '   ' }),
      ).toBe(false);
      expect(
        canLeaveStep(1, {
          ...gate,
          extracted: true,
          overrides: { CH: 5 },
          notes: 'Audited figure',
        }),
      ).toBe(true);
      expect(canLeaveStep(1, { ...gate, extracted: true, overrides: { CH: null } })).toBe(true);
    });

    it('opens the actions of an adjustment by status', () => {
      expect(adjustmentActions(null, false, 100)).toMatchObject({
        saveDraft: true,
        certify: false,
        postAccrual: false,
      });
      expect(adjustmentActions('DRAFT', false, 100)).toMatchObject({
        saveDraft: true,
        certify: true,
        remove: true,
        postAccrual: false,
      });
      expect(adjustmentActions('CERTIFIED', false, 100)).toMatchObject({
        saveDraft: false,
        submit: true,
        postAccrual: true,
      });
      expect(adjustmentActions('SUBMITTED', false, 100)).toMatchObject({
        settle: true,
        postAccrual: true,
      });
      expect(adjustmentActions('INVOICED_SETTLED', true, 100)).toMatchObject({
        postAccrual: false,
      });
      expect(adjustmentActions('CERTIFIED', false, 0).postAccrual).toBe(false);
      expect(adjustmentStep('SUBMITTED')).toBe(2);
      expect(adjustmentStep(null)).toBe(-1);
    });
  });

  describe('uncovered assets assignment', () => {
    const rows = [gap('a', ['p1', 'p2']), gap('b', ['p2', 'p3'], 'vehicle', 25000), gap('c', [])];

    it('builds the payload of the selected rows with the suggested value as declared value', () => {
      const payload = gapAssignmentPayload(rows, new Set([gapKey(rows[0]), gapKey(rows[1])]));

      expect(payload).toEqual({
        assets: [
          { asset_type: 'fixed_asset', asset_id: 'a', declared_value: 1000.5 },
          { asset_type: 'vehicle', asset_id: 'b', declared_value: 25000 },
        ],
      });
    });

    it('adds the coverage start and sends nothing for an empty selection', () => {
      expect(
        gapAssignmentPayload(rows, new Set([gapKey(rows[0])]), '2028-03-01').assets[0]
          .coverage_start,
      ).toBe('2028-03-01');
      expect(gapAssignmentPayload(rows, new Set()).assets).toEqual([]);
    });

    it('lists the policies that suit every selected row', () => {
      expect(commonSuggestedPolicyIds(rows, new Set([gapKey(rows[0]), gapKey(rows[1])]))).toEqual([
        'p2',
      ]);
      expect(commonSuggestedPolicyIds(rows, new Set([gapKey(rows[0])]))).toEqual(['p1', 'p2']);
      expect(commonSuggestedPolicyIds(rows, new Set([gapKey(rows[0]), gapKey(rows[2])]))).toEqual(
        [],
      );
      expect(commonSuggestedPolicyIds(rows, new Set())).toEqual([]);
    });
  });

  describe('claim settlement validation', () => {
    const today = '2028-03-10';

    it('accepts an amount up to the outstanding indemnity', () => {
      expect(
        checkSettlement({ amount: 500, receivedDate: today, outstanding: 500 }, today),
      ).toEqual({ valid: true, errors: {} });
      expect(
        checkSettlement({ amount: 0.01, receivedDate: null, outstanding: 500 }, today).valid,
      ).toBe(true);
    });

    it('requires a positive amount', () => {
      expect(
        checkSettlement({ amount: null, receivedDate: today, outstanding: 500 }, today).errors
          .amount,
      ).toBe('amount_required');
      expect(
        checkSettlement({ amount: 0, receivedDate: today, outstanding: 500 }, today).errors.amount,
      ).toBe('amount_required');
      expect(
        checkSettlement({ amount: -5, receivedDate: today, outstanding: 500 }, today).valid,
      ).toBe(false);
    });

    it('refuses an amount above the outstanding indemnity', () => {
      const check = checkSettlement(
        { amount: 500.01, receivedDate: today, outstanding: 500 },
        today,
      );

      expect(check.valid).toBe(false);
      expect(check.errors.amount).toBe('amount_exceeds');
    });

    it('refuses a receipt date in the future', () => {
      const check = checkSettlement(
        { amount: 100, receivedDate: '2028-03-11', outstanding: 500 },
        today,
      );

      expect(check.valid).toBe(false);
      expect(check.errors.received_date).toBe('date_future');
    });
  });

  describe('claim dossier', () => {
    const claim = (
      status: CiClaim['status'],
      outstanding = 0,
    ): Pick<CiClaim, 'status' | 'indemnity_outstanding'> => ({
      status,
      indemnity_outstanding: outstanding,
    });

    it('places the status on the timeline', () => {
      expect(claimTimelineIndex('OPEN')).toBe(0);
      expect(claimTimelineIndex('UNDER_APPRAISAL')).toBe(1);
      expect(claimTimelineIndex('APPROVED')).toBe(2);
      expect(claimTimelineIndex('PARTIALLY_SETTLED')).toBe(2);
      expect(claimTimelineIndex('CLOSED')).toBe(3);
      expect(claimTimelineIndex('REJECTED')).toBe(1);
    });

    it('opens the actions by status', () => {
      expect(claimActions(claim('OPEN'))).toMatchObject({
        appraise: true,
        approve: false,
        reject: true,
        settle: false,
        remove: true,
        addCost: true,
      });
      expect(claimActions(claim('UNDER_APPRAISAL'))).toMatchObject({
        approve: true,
        remove: false,
      });
      expect(claimActions(claim('APPROVED', 800))).toMatchObject({
        settle: true,
        appraise: false,
        reject: false,
      });
      expect(claimActions(claim('PARTIALLY_SETTLED', 0)).settle).toBe(false);
      expect(claimActions(claim('CLOSED'))).toMatchObject({ addCost: false, settle: false });
      expect(claimActions(claim('REJECTED')).addCost).toBe(false);
    });

    it('groups the dossiers into the board columns', () => {
      const dossiers = [
        { id: '1', status: 'OPEN' },
        { id: '2', status: 'CLOSED' },
        { id: '3', status: 'OPEN' },
      ] as CiClaim[];

      const groups = groupClaimsByStatus(dossiers, ['OPEN', 'APPROVED', 'CLOSED']);

      expect(groups.OPEN.map((item) => item.id)).toEqual(['1', '3']);
      expect(groups.APPROVED).toEqual([]);
      expect(groups.CLOSED.map((item) => item.id)).toEqual(['2']);
    });
  });
});
