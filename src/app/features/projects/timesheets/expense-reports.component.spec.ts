import { describe, expect, it } from 'vitest';
import {
  draftTotals,
  fromReport,
  ItemDraft,
  itemAmount,
  ReportDraft,
  toPayload,
} from './expense-reports.component';
import { ExpenseReport } from './timesheets.models';

function item(change: Partial<ItemDraft> = {}): ItemDraft {
  return {
    id: null,
    expense_date: '2026-12-01',
    project_id: 'p1',
    wbs_node_id: null,
    category_code: 'MEALS',
    description: 'Lunch with the client',
    amount: 50,
    currency: 'CHF',
    exchange_rate: 1,
    vat_rate: 8.1,
    is_billable: true,
    is_reimbursable: true,
    mileage_km: null,
    mileage_rate: null,
    has_receipt: false,
    ...change,
  };
}

function draft(items: ItemDraft[], currency: 'CHF' | 'EUR' = 'CHF'): ReportDraft {
  return {
    id: null,
    title: ' Client visit ',
    period_start: '2026-12-01',
    period_end: '2026-12-02',
    currency,
    status: 'Draft',
    rejection_reason: null,
    items,
  };
}

describe('expense report drafts', () => {
  it('computes mileage as kilometres times the rate', () => {
    expect(
      itemAmount(item({ category_code: 'MILEAGE', mileage_km: 120, mileage_rate: 0.7, amount: 1 })),
    ).toBe(84);
  });

  it('totals billable and reimbursable amounts in the currency of the report', () => {
    const totals = draftTotals(
      draft(
        [
          item({ amount: 100 }),
          item({ amount: 40, is_billable: false }),
          item({ amount: 20, currency: 'EUR', exchange_rate: 1.1, is_reimbursable: false }),
        ],
        'CHF',
      ),
    );

    expect(totals.total).toBe(162);
    expect(totals.billable).toBe(122);
    expect(totals.reimbursable).toBe(140);
    expect(totals.vat).toBeGreaterThan(0);
  });

  it('sends km and rate for mileage and the amount for the rest', () => {
    const payload = toPayload(
      draft([
        item({ category_code: 'MILEAGE', mileage_km: 10, mileage_rate: 0.7, amount: null }),
        item({ id: 'i2', amount: 12.5 }),
      ]),
    );

    expect(payload.title).toBe('Client visit');
    expect(payload.items[0]).toMatchObject({ amount: null, mileage_km: 10, mileage_rate: 0.7 });
    expect(payload.items[0]).not.toHaveProperty('id');
    expect(payload.items[1]).toMatchObject({
      id: 'i2',
      amount: 12.5,
      mileage_km: null,
      mileage_rate: null,
    });
  });

  it('turns a report of the API into a draft', () => {
    const report: ExpenseReport = {
      id: 'r1',
      employee_id: 'u1',
      employee_name: 'Ada',
      title: 'Trip',
      period_start: '2026-12-01',
      period_end: '2026-12-02',
      currency: 'EUR',
      total_amount: '10.00',
      billable_amount: '10.00',
      reimbursable_amount: '10.00',
      status: 'Rejected',
      rejection_reason: 'receipt missing',
      items: [
        {
          id: 'i1',
          expense_date: '2026-12-01',
          project_id: 'p1',
          wbs_node_id: null,
          category_code: 'MILEAGE',
          description: 'Drive',
          amount: '10.00',
          currency: 'EUR',
          exchange_rate: '1.0000',
          vat_rate: '0.00',
          vat_amount: '0.00',
          is_billable: true,
          is_reimbursable: true,
          mileage_km: '20.0',
          mileage_rate: '0.5',
          receipt_path: 'a/b.pdf',
          receipt_url: null,
          billing_status: 'Unbilled',
        },
      ],
    };
    const result = fromReport(report);

    expect(result.status).toBe('Rejected');
    expect(result.rejection_reason).toBe('receipt missing');
    expect(result.items[0]).toMatchObject({
      id: 'i1',
      mileage_km: 20,
      mileage_rate: 0.5,
      has_receipt: true,
    });
  });
});
