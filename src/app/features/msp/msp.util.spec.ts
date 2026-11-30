import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { MspAsset } from '@core';
import { portalTicketPayload } from '../portal/area/portal-msp-ticket-form.component';
import { cloudErrors, cloudPayloadOf, blankCloud, marginOf } from './msp-cloud-drawer.component';
import { assetErrors, assetPayloadOf, blankAsset } from './msp-asset-drawer.component';
import { canReverse } from './msp-contract-detail.component';
import { distributorPayloadOf } from './msp-reconciliation.component';
import { blankMatrix, matrixErrors, matrixPayloadOf } from './msp-sla-matrix-drawer.component';
import { releaseComplete, releasePayloadOf, blankRelease } from './msp-release-notes.component';
import { asset, contract, deduction, finding, preview, seatPreview } from './msp.testing';
import {
  attempt,
  attributeRowsOf,
  attributesOf,
  blankContract,
  blankLine,
  canPreviewSeats,
  clampPercent,
  consumptionColor,
  consumptionStatus,
  contractErrors,
  contractFilters,
  contractPayloadOf,
  daysBetween,
  deductionChain,
  draftOfContract,
  enumKey,
  errorKey,
  failureOf,
  feedbackOf,
  findingColor,
  formatCountdown,
  formatHours,
  formatMinutes,
  formatRatio,
  isLeakage,
  linesTotal,
  markdownBlocks,
  multiplierBreakdown,
  nextDay,
  outcomeColor,
  parseDistributorCsv,
  phaseColor,
  prorataSummary,
  quickFixOf,
  signedHours,
  sortFindings,
  targetNeedsAttention,
  targetUsedPercent,
  todayIso,
  validLines,
  warrantyColor,
} from './msp.util';

const problem = (code: string, message: string, status = 422) =>
  new HttpErrorResponse({ status, error: { code, message } });

describe('msp util', () => {
  describe('refusals', () => {
    it('reads the code, the message and the status of a problem+json', () => {
      const outcome = failureOf(problem('balance_insufficient', 'Not enough hours', 409));

      expect(outcome).toMatchObject({
        ok: false,
        code: 'balance_insufficient',
        message: 'Not enough hours',
        status: 409,
      });
    });

    it('falls back to the first field error when the problem has no message', () => {
      const outcome = failureOf(
        new HttpErrorResponse({ status: 422, error: { errors: { hours: ['Required'] } } }),
      );

      expect(outcome.message).toBe('Required');
      expect(outcome.code).toBeNull();
    });

    it('maps a known code to its dictionary key and an unknown one to the generic text', () => {
      expect(errorKey('matrix_in_use')).toBe('MSP.ERR.matrix_in_use');
      expect(errorKey('contract_not_renewable')).toBe('MSP.ERR.contract_not_renewable');
      expect(errorKey('something_new')).toBe('MSP.UI.error.unknown');
      expect(errorKey(null)).toBe('MSP.UI.error.unknown');
    });

    it('shows the translated code of a refusal and the API text only when there is no code', () => {
      expect(feedbackOf(failureOf(problem('already_reversed', 'x')), 'ok')).toMatchObject({
        type: 'error',
        key: 'MSP.ERR.already_reversed',
        text: null,
      });
      expect(feedbackOf(failureOf(problem('', 'Plain text')), 'ok').text).toBe('Plain text');
      expect(
        feedbackOf({ ok: true, code: null, message: null, status: null, context: {} }, 'done'),
      ).toEqual({
        type: 'success',
        key: 'done',
        params: {},
        text: null,
      });
    });

    it('turns a throwing write into an outcome', async () => {
      const outcome = await attempt(() => Promise.reject(problem('quantity_unchanged', 'same')));

      expect(outcome.code).toBe('quantity_unchanged');
      expect((await attempt(() => Promise.resolve())).ok).toBe(true);
    });

    it('builds the enumeration keys', () => {
      expect(enumKey('contract_status', 'depleted')).toBe('MSP.V.contract_status.depleted');
    });
  });

  describe('Monte Ore display', () => {
    it('formats hours, minutes, countdowns and ratios', () => {
      expect(formatHours(12.504)).toBe('12.5');
      expect(formatHours(3)).toBe('3');
      expect(formatMinutes(90)).toBe('1h 30m');
      expect(formatMinutes(120)).toBe('2h');
      expect(formatMinutes(45)).toBe('45m');
      expect(formatCountdown(75)).toBe('1h 15m');
      expect(formatCountdown(-30)).toBe('-30m');
      expect(formatRatio(0.6667)).toBe('66.7%');
      expect(clampPercent(140)).toBe(100);
      expect(clampPercent(-5)).toBe(0);
    });

    it('colours the bar amber below the threshold and red when the pack is exhausted', () => {
      expect(consumptionStatus(contract('c', { consumed_percent: 40 }))).toBe('normal');
      expect(consumptionStatus(contract('c', { is_low_balance: true, balance_hours: 4 }))).toBe(
        'active',
      );
      expect(consumptionStatus(contract('c', { balance_hours: 0, consumed_percent: 100 }))).toBe(
        'exception',
      );
      expect(consumptionColor(contract('c', { is_low_balance: true, balance_hours: 4 }))).toContain(
        'warning',
      );
      expect(consumptionColor(contract('c', { balance_hours: -1 }))).toContain('danger');
      expect(consumptionColor(contract('c'))).toContain('success');
    });

    it('writes the chain from the raw minutes to the balance after', () => {
      const chain = deductionChain(preview());

      expect(chain.map((step) => step.key)).toEqual([
        'raw',
        'rounded',
        'multiplier',
        'deducted',
        'balance',
      ]);
      expect(chain.map((step) => step.value)).toEqual(['1h 2m', '1h', '×1.5', '1.5h', '58.5h']);
      expect(multiplierBreakdown(preview())).toBe('×1.5 / ×1.5');
    });

    it('signs the hours of a ledger row', () => {
      expect(signedHours(deduction('d'))).toBe('-1');
      expect(
        signedHours(deduction('d', { deducted_hours: 0, credited_hours: 10, kind: 'top_up' })),
      ).toBe('+10');
    });

    it('offers the reversal only for a movement that is not reversed yet', () => {
      expect(canReverse(deduction('d'))).toBe(true);
      expect(canReverse(deduction('d', { is_reversed: true }))).toBe(false);
      expect(canReverse(deduction('d', { kind: 'reversal' }))).toBe(false);
      expect(canReverse(deduction('d', { kind: 'expiry' }))).toBe(false);
    });

    it('computes dates without the time zone shifting the day', () => {
      expect(nextDay('2028-02-28')).toBe('2028-02-29');
      expect(nextDay('2028-12-31')).toBe('2029-01-01');
      expect(daysBetween('2028-06-01', '2028-06-30')).toBe(29);
      expect(todayIso(new Date(2028, 5, 9, 23, 59))).toBe('2028-06-09');
    });
  });

  describe('contract form', () => {
    it('lists the required fields the draft lacks', () => {
      expect(contractErrors(blankContract())).toEqual([
        'MSP.UI.contract.customer',
        'MSP.UI.contract.name',
        'MSP.UI.contract.purchasedHours',
      ]);
      expect(
        contractErrors({ ...blankContract(), customer_id: 'c', name: 'N', purchased_hours: 10 }),
      ).toEqual([]);
    });

    it('rejects an end before the start, no business day and a capped rollover without cap', () => {
      const draft = {
        ...blankContract(),
        customer_id: 'c',
        name: 'N',
        purchased_hours: 10,
        starts_on: '2028-06-01',
        ends_on: '2028-05-01',
        business_days: [],
        rollover_policy: 'capped' as const,
      };

      expect(contractErrors(draft)).toEqual([
        'MSP.UI.contract.endsOn',
        'MSP.UI.contract.businessDays',
        'MSP.UI.contract.rolloverCap',
      ]);
    });

    it('builds the payload with sorted days, the multiplier tables and no cap unless capped', () => {
      const payload = contractPayloadOf({
        ...blankContract(),
        customer_id: 'cust-1',
        name: ' Support ',
        purchased_hours: 50,
        business_days: [5, 1, 3],
        rollover_cap_hours: 8,
        ends_on: '',
      });

      expect(payload.name).toBe('Support');
      expect(payload.business_hours.days).toEqual([1, 3, 5]);
      expect(payload.ends_on).toBeNull();
      expect(payload.rollover_cap_hours).toBeNull();
      expect(payload.band_multipliers).toEqual({
        business: 1,
        after_hours: 1.5,
        weekend: 2,
        holiday: 2,
      });
      expect(Object.keys(payload.priority_multipliers)).toEqual(['P1', 'P2', 'P3', 'P4']);
    });

    it('round-trips a contract through the draft', () => {
      const original = contract('c-1', { rollover_policy: 'capped', rollover_cap_hours: 12 });
      const payload = contractPayloadOf(draftOfContract(original));

      expect(payload.customer_id).toBe('cust-1');
      expect(payload.rollover_cap_hours).toBe(12);
      expect(payload.business_hours).toEqual(original.business_hours);
      expect(payload.purchased_hours).toBe(100);
    });

    it('turns the filters of the list into the query of the API', () => {
      expect(contractFilters('active', 'cust-1', '  acme ', 2)).toEqual({
        status: 'active',
        customer_id: 'cust-1',
        search: 'acme',
        page: 2,
      });
      expect(contractFilters(null, null, '   ').search).toBeNull();
    });
  });

  describe('SLA', () => {
    it('colours the phases and the outcomes', () => {
      expect(phaseColor('paused')).toBe('gold');
      expect(phaseColor('running')).toBe('blue');
      expect(outcomeColor('breached')).toBe('red');
      expect(outcomeColor('met')).toBe('green');
    });

    it('measures the share of a target used and flags the ones that need attention', () => {
      const target = {
        target_minutes: 60,
        elapsed_minutes: 45,
        remaining_minutes: 15,
        outcome: 'pending' as const,
        warning: true,
      };

      expect(targetUsedPercent(target)).toBe(75);
      expect(targetNeedsAttention(target)).toBe(true);
      expect(targetNeedsAttention({ ...target, warning: false })).toBe(false);
      expect(targetNeedsAttention({ ...target, warning: false, remaining_minutes: -5 })).toBe(true);
      expect(targetNeedsAttention({ ...target, outcome: 'met' })).toBe(false);
      expect(targetUsedPercent({ ...target, target_minutes: 0 })).toBe(0);
    });

    it('needs a code, a name and positive targets, and sends zero for a tier without penalty', () => {
      expect(matrixErrors(blankMatrix())).toEqual(['MSP.UI.sla.code', 'MSP.UI.sla.name']);
      const draft = { ...blankMatrix(), code: 'G', name: 'Gold' };
      draft.tiers = draft.tiers.map((tier) => ({
        ...tier,
        penalty_type: 'none' as const,
        penalty_value: 9,
      }));

      const payload = matrixPayloadOf(draft);

      expect(payload.tiers).toHaveLength(4);
      expect(payload.tiers.every((tier) => tier.penalty_value === 0)).toBe(true);
      expect(payload.pause_statuses).toEqual(['pending_customer']);
      expect(
        matrixErrors({ ...draft, tiers: draft.tiers.map((tier) => ({ ...tier, frt_minutes: 0 })) }),
      ).toEqual(['MSP.UI.sla.targets']);
    });
  });

  describe('cloud', () => {
    it('describes the pro-rata of a seat change', () => {
      const summary = prorataSummary(seatPreview());

      expect(summary).toEqual({
        period: '2028-06-01 → 2028-06-30',
        activeDays: '20/30',
        ratio: '66.7%',
        isCredit: false,
      });
      expect(prorataSummary(seatPreview({ amount: -12 })).isCredit).toBe(true);
    });

    it('asks for the preview only for a changed quantity on a date', () => {
      expect(canPreviewSeats(10, 12, '2028-06-10')).toBe(true);
      expect(canPreviewSeats(10, 10, '2028-06-10')).toBe(false);
      expect(canPreviewSeats(10, null, '2028-06-10')).toBe(false);
      expect(canPreviewSeats(10, 12, '')).toBe(false);
    });

    it('validates and builds a subscription', () => {
      expect(cloudErrors(blankCloud())).toEqual([
        'MSP.UI.cloud.customer',
        'MSP.UI.cloud.sku',
        'MSP.UI.cloud.product',
        'MSP.UI.cloud.unitPrice',
        'MSP.UI.cloud.unitCost',
      ]);
      const payload = cloudPayloadOf({
        ...blankCloud(),
        customer_id: 'cust-1',
        sku: ' M365 ',
        product_name: 'M365',
        unit_price: 12,
        unit_cost: 9,
        distributor_ref: '',
      });

      expect(payload).toMatchObject({
        sku: 'M365',
        distributor_ref: null,
        unit_price: 12,
        unit_cost: 9,
      });
      expect(marginOf(12, 9)).toBe(25);
      expect(marginOf(0, 9)).toBe(0);
    });
  });

  describe('reconciliation', () => {
    it('parses pasted rows with either separator and a decimal comma, skipping the header', () => {
      const lines = parseDistributorCsv(
        'sku;ref;qty;cost\nM365-BP;ACME;12;9,50;Business Premium\n\nBKP-1\tBETA\t3\t4.2',
      );

      expect(lines).toHaveLength(2);
      expect(lines[0]).toMatchObject({
        sku: 'M365-BP',
        customer_ref: 'ACME',
        quantity: 12,
        unit_cost: 9.5,
        description: 'Business Premium',
      });
      expect(lines[1]).toMatchObject({ sku: 'BKP-1', quantity: 3, unit_cost: 4.2 });
      expect(parseDistributorCsv('nothing useful')).toEqual([]);
    });

    it('totals the lines and keeps only the complete ones', () => {
      const lines = [
        { ...blankLine(), sku: 'A', quantity: 2, unit_cost: 10 },
        { ...blankLine(), sku: '', quantity: 5, unit_cost: 1 },
        { ...blankLine(), sku: 'B', quantity: 0, unit_cost: 1 },
      ];

      expect(linesTotal(lines)).toBe(25);
      expect(validLines(lines)).toHaveLength(1);
    });

    it('builds the invoice payload only when the form is complete', () => {
      const lines = [{ ...blankLine(), sku: 'A', quantity: 2, unit_cost: 10, customer_ref: ' ' }];

      expect(
        distributorPayloadOf('microsoft_csp', '', '', '2028-06-01', '2028-06-30', 'EUR', lines),
      ).toBeNull();
      expect(
        distributorPayloadOf('microsoft_csp', '', 'INV-1', '2028-06-01', '2028-06-30', 'EUR', []),
      ).toBeNull();
      const payload = distributorPayloadOf(
        'microsoft_csp',
        'Arrow',
        ' INV-1 ',
        '2028-06-01',
        '2028-06-30',
        'EUR',
        lines,
      );

      expect(payload?.invoice_number).toBe('INV-1');
      expect(payload?.lines[0]).toMatchObject({
        sku: 'A',
        customer_ref: null,
        quantity: 2,
        unit_cost: 10,
      });
    });

    it('highlights what loses money and offers the quick fix the finding suggests', () => {
      expect(isLeakage(finding('f'))).toBe(true);
      expect(isLeakage(finding('f', { flag: 'matched' }))).toBe(false);
      expect(isLeakage(finding('f', { resolved_at: '2028-07-01T00:00:00Z' }))).toBe(false);
      expect(quickFixOf(finding('f'))).toBe('add_seats');
      expect(quickFixOf(finding('f', { suggested_action: 'create_subscription' }))).toBe(
        'create_subscription',
      );
      expect(quickFixOf(finding('f', { suggested_action: 'review' }))).toBeNull();
      expect(quickFixOf(finding('f', { resolved_at: '2028-07-01T00:00:00Z' }))).toBeNull();
      expect(findingColor('unbilled_seats')).toBe('red');
      expect(findingColor('margin_leak')).toBe('orange');
      expect(findingColor('matched')).toBe('green');
    });

    it('lists the findings that lose money first, the biggest first', () => {
      const sorted = sortFindings([
        finding('ok', { flag: 'matched', leakage_amount: 0 }),
        finding('small', { leakage_amount: 5 }),
        finding('big', { leakage_amount: 50 }),
      ]);

      expect(sorted.map((item) => item.id)).toEqual(['big', 'small', 'ok']);
    });
  });

  describe('CMDB', () => {
    it('colours the warranty states', () => {
      expect(warrantyColor('valid')).toBe('green');
      expect(warrantyColor('expiring')).toBe('orange');
      expect(warrantyColor('expired')).toBe('red');
      expect(warrantyColor('none')).toBe('default');
    });

    it('edits the custom attributes as rows and drops the rows without a key', () => {
      expect(attributeRowsOf({ rack: 'A1' })).toEqual([{ key: 'rack', value: 'A1' }]);
      expect(
        attributesOf([
          { key: ' rack ', value: 'A1' },
          { key: '', value: 'lost' },
          { key: 'rack', value: 'B2' },
        ]),
      ).toEqual({ rack: 'B2' });
    });

    it('needs a customer and a name and builds the payload with nulls for the blanks', () => {
      expect(assetErrors(blankAsset())).toEqual(['MSP.UI.asset.customer', 'MSP.UI.asset.name']);
      const payload = assetPayloadOf({
        ...blankAsset(),
        customer_id: 'cust-1',
        name: ' FW ',
        asset_tag: '',
        attributes: [{ key: 'rack', value: 'A1' }],
      });

      expect(payload).toMatchObject({
        name: 'FW',
        asset_tag: null,
        hostname: null,
        custom_attributes: { rack: 'A1' },
      });
      const source: MspAsset = asset('a');
      expect(source.warranty_state).toBe('expiring');
    });
  });

  describe('release notes and portal', () => {
    it('needs the product, the version, the title and the body', () => {
      expect(releaseComplete(blankRelease())).toBe(false);
      const draft = {
        product_name: 'ERP',
        version: '2.1',
        title: 'New',
        summary: '',
        body: '# Hi',
      };

      expect(releaseComplete(draft)).toBe(true);
      expect(releasePayloadOf(draft)).toMatchObject({ summary: null, customer_ids: null });
    });

    it('previews markdown as plain blocks without any HTML', () => {
      expect(markdownBlocks('# Title\n\n- one\n* two\nplain <b>text</b>')).toEqual([
        { kind: 'heading', text: 'Title' },
        { kind: 'item', text: 'one' },
        { kind: 'item', text: 'two' },
        { kind: 'text', text: 'plain <b>text</b>' },
      ]);
    });

    it('sends the assets the customer picked with the ticket', () => {
      expect(portalTicketPayload(' Down ', ' All off ', 'high', ['a1'])).toEqual({
        subject: 'Down',
        description: 'All off',
        priority: 'high',
        asset_ids: ['a1'],
      });
    });
  });
});
