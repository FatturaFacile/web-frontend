import { describe, expect, it } from 'vitest';
import { LOTS_PAGE } from './lots-reports.page';
import { OUTBOUND_PAGE } from './outbound.page';
import { STOCK_ITEMS_PAGE } from './items-service.page';

function createFields(page: { tabs: readonly { id: string; create?: { fields?: readonly { key: string; labelKey?: string; options?: readonly string[] }[] } }[] }, tab: string) {
  return page.tabs.find((candidate) => candidate.id === tab)?.create?.fields ?? [];
}

describe('shelf-life fields of the item and lot forms', () => {
  it('lets the stock item form set the tracking mode, the default residual percent, the alert lead days and the expiry basis', () => {
    const fields = createFields(STOCK_ITEMS_PAGE, 'stock-items');
    const byKey = (key: string) => fields.find((field) => field.key === key);

    expect(byKey('shelf_life_tracking_mode')?.options).toEqual(['none', 'fifo', 'fefo', 'fefo_strict']);
    expect(byKey('expiry_basis')?.options).toEqual(['expiry_date', 'best_before_date']);
    expect(byKey('default_min_residual_percent')).toBeDefined();
    expect(byKey('alert_lead_days')).toBeDefined();
    expect(byKey('shelf_life_days')).toBeDefined();
    expect(byKey('min_remaining_shelf_life_days')).toBeDefined();
  });

  it('labels the new item fields with shelf-life translation keys, not frontend strings', () => {
    for (const field of createFields(STOCK_ITEMS_PAGE, 'stock-items')) {
      if (
        ['shelf_life_tracking_mode', 'default_min_residual_percent', 'alert_lead_days', 'expiry_basis'].includes(
          field.key,
        )
      ) {
        expect(field.labelKey, field.key).toMatch(/^shelfLife\.item\./);
      }
    }
  });

  it('lets the lot form set the best-before date, the removal alert date and the serial or SSCC', () => {
    const fields = createFields(LOTS_PAGE, 'lots');
    const keys = fields.map((field) => field.key);

    expect(keys).toEqual(expect.arrayContaining(['best_before_date', 'removal_alert_date', 'serial_or_sscc']));
    expect(fields.find((field) => field.key === 'best_before_date')?.labelKey).toBe(
      'shelfLife.lot.bestBeforeDate',
    );
  });

  it('links each pick list to the confirmation panel with the shelf-life check', () => {
    const pickLists = OUTBOUND_PAGE.tabs.find((tab) => tab.id === 'pick-lists');

    expect(pickLists?.rowLink?.route).toBe('/inventory/shelf-life/allocation/{id}');
  });
});
