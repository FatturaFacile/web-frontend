import { describe, expect, it } from 'vitest';
import { RtiStatementLine } from '../models';
import {
  toBillingPreview,
  toDashboard,
  toPortalDictionary,
  toStatement,
  toTerms,
} from './rti-wire';

const line = (overrides: Partial<RtiStatementLine>): RtiStatementLine =>
  ({
    movement_id: 'm1',
    container_type_id: 't1',
    container_type_code: 'IBC',
    container_type_name: 'IBC tank',
    serial_number: null,
    quantity: 2,
    is_overdue: false,
    accrued: 0,
    currency: 'EUR',
    ...overrides,
  }) as RtiStatementLine;

describe('returnable items wire shapes', () => {
  it('counts the dashboard cards from the units by status', () => {
    const dashboard = toDashboard({
      units_by_status: { at_customer: 2, at_supplier: 1, in_sanitation: 1 },
      units_total: 4,
      quantity_out: 7,
      overdue_quantity: 3,
      counterparties: 2,
      accrued_unbilled: { EUR: 10 },
      draft_billings: 1,
      approved_billings: 0,
      pending_pickups: 2,
      scheduled_pickups: 1,
      top_holders: [],
    });

    expect(dashboard.units.at_customers).toBe(3);
    expect(dashboard.units.pending_sanitation).toBe(1);
    expect(dashboard.custody.quantity_out).toBe(7);
    expect(dashboard.pickups).toEqual({ pending: 2, scheduled: 1 });
  });

  it('renames the terms of the demurrage resolver', () => {
    const terms = toTerms(
      {
        free_days: 30,
        grace_days: 5,
        daily_rate: 1.5,
        replacement_price: 400,
        buyout_threshold_days: null,
        currency: 'CHF',
        source: 'container_type_default',
      },
      't1',
    );

    expect(terms.exempt_days).toBe(35);
    expect(terms.daily_demurrage_rate).toBe(1.5);
    expect(terms.replacement_unit_price).toBe(400);
  });

  it('builds the counterparty, the summary and the totals of a statement', () => {
    const statement = toStatement({
      counterparty_type: 'customer',
      counterparty_id: 'c1',
      counterparty_name: 'Acme SA',
      counterparty_email: null,
      as_of: '2027-01-01',
      lines: [
        line({ serial_number: 'S1', quantity: 1, is_overdue: true, accrued: 4 }),
        line({ movement_id: 'm2' }),
      ],
      aging: {
        within_free: 2,
        overdue_1_30: 1,
        overdue_31_60: 0,
        overdue_61_90: 0,
        overdue_over_90: 0,
      },
      total_quantity: 3,
      overdue_quantity: 1,
      accrued: { EUR: 4 },
    });

    expect(statement.counterparty.name).toBe('Acme SA');
    expect(statement.summary).toEqual([
      expect.objectContaining({
        quantity: 3,
        serialized_units: 1,
        overdue_quantity: 1,
        accrued: 4,
      }),
    ]);
    expect(statement.totals.quantity).toBe(3);
  });

  it('groups the preview and totals it by currency', () => {
    const preview = toBillingPreview(
      [
        {
          counterparty_type: 'customer',
          counterparty_id: 'c1',
          currency: 'EUR',
          total: 5,
          lines: [],
        },
        {
          counterparty_type: 'carrier',
          counterparty_id: 'c2',
          currency: 'EUR',
          total: 7,
          lines: [],
        },
      ],
      { period_start: '2026-12-01', period_end: '2026-12-31' },
    );

    expect(preview.total_by_currency).toEqual({ EUR: 12 });
    expect(preview.period_end).toBe('2026-12-31');
  });

  it('strips the prefix of the public dictionary', () => {
    expect(toPortalDictionary({ 'RTI.PORTAL.TITLE': 'Containers' })).toEqual({
      TITLE: 'Containers',
    });
  });
});
