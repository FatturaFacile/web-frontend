import { describe, expect, it } from 'vitest';
import { ShelfLifeAllocationItem } from '@core';
import {
  blockedByShelfLife,
  buildAllocationRequest,
  buildOverride,
  canQuarantine,
  completeItems,
  excludedEntries,
  isOpenPickLine,
  nullable,
  OverrideFormValue,
  overrideIsValid,
  progressPercent,
  severityTitleKey,
  toIsoDate,
  toNumber,
  trafficLightColor,
  trafficLightOfDays,
  trimQuantity,
  validateRule,
  zoneKey,
} from './shelf-life.util';

const OVERRIDE: OverrideFormValue = {
  reasonCode: 'customer_agreement',
  notes: 'Agreed with the buyer by phone',
  authorizerMode: 'self',
  authorizerId: '',
  authorizerPassword: '',
};

describe('shelf-life util', () => {
  it('buckets the remaining days like the API (over 90 green, 30-90 yellow, under 30 red, expired black)', () => {
    expect(trafficLightOfDays(91)).toBe('green');
    expect(trafficLightOfDays(90)).toBe('yellow');
    expect(trafficLightOfDays(30)).toBe('yellow');
    expect(trafficLightOfDays(29)).toBe('red');
    expect(trafficLightOfDays(0)).toBe('red');
    expect(trafficLightOfDays(-1)).toBe('black');
    expect(trafficLightOfDays(null)).toBeNull();
  });

  it('colours the tags and clamps the progress percent', () => {
    expect(trafficLightColor('yellow')).toBe('gold');
    expect(trafficLightColor('black')).toBe('#262626');
    expect(trafficLightColor(null)).toBe('default');
    expect(progressPercent(54.6)).toBe(55);
    expect(progressPercent(140)).toBe(100);
    expect(progressPercent(-3)).toBe(0);
    expect(progressPercent(null)).toBe(0);
  });

  it('parses decimal strings and trims trailing zeros', () => {
    expect(toNumber('12.5000')).toBe(12.5);
    expect(toNumber(null)).toBe(0);
    expect(trimQuantity('12.5000')).toBe('12.5');
    expect(trimQuantity('7.0000')).toBe('7');
  });

  it('offers the quarantine move only for stock that is not already in the quarantine location', () => {
    expect(canQuarantine('released', false)).toBe(true);
    expect(canQuarantine('expired', false)).toBe(true);
    expect(canQuarantine('released', true)).toBe(false);
    expect(canQuarantine('blocked', false)).toBe(false);
    expect(zoneKey('quarantine')).toBe('shelfLife.zone.quarantine');
    expect(zoneKey('pick')).toBeNull();
  });

  describe('rule validation', () => {
    it('requires a customer or a channel and days or a percentage', () => {
      expect(
        validateRule({
          customer_id: null,
          sales_channel: null,
          min_residual_days: null,
          min_residual_percent: null,
        }),
      ).toEqual(['shelfLife.rules.error.scopeRequired', 'shelfLife.rules.error.thresholdRequired']);

      expect(
        validateRule({
          customer_id: 'c-1',
          sales_channel: null,
          min_residual_days: 60,
          min_residual_percent: null,
        }),
      ).toEqual([]);

      expect(
        validateRule({
          customer_id: null,
          sales_channel: 'GDO',
          min_residual_days: null,
          min_residual_percent: 0,
        }),
      ).toEqual([]);
    });

    it('rejects a percentage outside 0-100 and negative days', () => {
      expect(
        validateRule({
          customer_id: 'c-1',
          sales_channel: null,
          min_residual_days: -1,
          min_residual_percent: 101,
        }),
      ).toEqual(['shelfLife.rules.error.percentRange', 'shelfLife.rules.error.daysRange']);
    });

    it('turns blank values into null', () => {
      expect(nullable('')).toBeNull();
      expect(nullable(undefined)).toBeNull();
      expect(nullable('x')).toBe('x');
      expect(nullable(0)).toBe(0);
    });
  });

  describe('allocation', () => {
    const base = {
      warehouseId: 'w-1',
      source: 'items' as const,
      salesOrderId: '',
      pickListId: '',
      items: [
        { stock_item_id: 'i-1', quantity: 5 },
        { stock_item_id: null, quantity: 3 },
        { stock_item_id: 'i-2', quantity: 0 },
      ],
      customerId: null,
      channel: null,
      referenceDate: '',
    };

    it('keeps only the complete manual items', () => {
      expect(completeItems(base.items)).toEqual([{ stock_item_id: 'i-1', quantity: 5 }]);
    });

    it('builds the request of each source and refuses an incomplete form', () => {
      expect(buildAllocationRequest(base, 'simulate')).toEqual({
        warehouse_id: 'w-1',
        mode: 'simulate',
        items: [{ stock_item_id: 'i-1', quantity: 5 }],
      });
      expect(
        buildAllocationRequest(
          { ...base, source: 'sales_order', salesOrderId: ' so-1 ', channel: 'GDO', customerId: 'c-1' },
          'execute',
        ),
      ).toEqual({
        warehouse_id: 'w-1',
        mode: 'execute',
        sales_order_id: 'so-1',
        customer_id: 'c-1',
        sales_channel: 'GDO',
      });
      expect(
        buildAllocationRequest({ ...base, source: 'pick_list', pickListId: 'pl-1', referenceDate: '2027-01-10' }, 'simulate'),
      ).toEqual({
        warehouse_id: 'w-1',
        mode: 'simulate',
        pick_list_id: 'pl-1',
        reference_date: '2027-01-10',
      });

      expect(buildAllocationRequest({ ...base, warehouseId: null }, 'simulate')).toBeNull();
      expect(buildAllocationRequest({ ...base, source: 'sales_order' }, 'simulate')).toBeNull();
      expect(buildAllocationRequest({ ...base, items: [] }, 'simulate')).toBeNull();
    });

    it('lists the excluded quantities of a shortfall and the items blocked by the shelf life', () => {
      const shortfall = {
        requested: '100',
        short: '40',
        physical_available: '90',
        compliant_available: '60',
        excluded: {
          bin_locked: '0.0000',
          restricted_zone: '0.0000',
          lot_blocked: '10.0000',
          expired: '0.0000',
          below_min_shelf_life: '20.0000',
        },
        blocked_by_shelf_life: true,
      };

      expect(excludedEntries(shortfall)).toEqual([
        { reason: 'lot_blocked', quantity: '10.0000' },
        { reason: 'below_min_shelf_life', quantity: '20.0000' },
      ]);
      expect(excludedEntries(null)).toEqual([]);

      const items = [
        { stock_item_id: 'i-1', shortfall },
        { stock_item_id: 'i-2', shortfall: null },
      ] as unknown as ShelfLifeAllocationItem[];
      expect(blockedByShelfLife(items).map((item) => item.stock_item_id)).toEqual(['i-1']);
    });

    it('knows which pick lines can still be confirmed', () => {
      expect(isOpenPickLine({ quantity_to_pick: '10', quantity_picked: '0', status: 'pending' })).toBe(true);
      expect(isOpenPickLine({ quantity_to_pick: '10', quantity_picked: '10', status: 'picked' })).toBe(false);
      expect(isOpenPickLine({ quantity_to_pick: '10', quantity_picked: '0', status: 'cancelled' })).toBe(false);
    });
  });

  describe('override form', () => {
    it('needs a reason and a justification of at least 5 characters', () => {
      expect(overrideIsValid(OVERRIDE)).toBe(true);
      expect(overrideIsValid({ ...OVERRIDE, reasonCode: null })).toBe(false);
      expect(overrideIsValid({ ...OVERRIDE, notes: ' abc ' })).toBe(false);
    });

    it('needs the id and the password of another manager when one authorizes', () => {
      const other: OverrideFormValue = { ...OVERRIDE, authorizerMode: 'other' };
      expect(overrideIsValid(other)).toBe(false);
      expect(overrideIsValid({ ...other, authorizerId: 'u-9' })).toBe(false);
      expect(overrideIsValid({ ...other, authorizerId: 'u-9', authorizerPassword: 'x' })).toBe(true);
    });

    it('builds the override object: no authorizer for a self-authorizing manager', () => {
      expect(buildOverride(OVERRIDE)).toEqual({
        reason_code: 'customer_agreement',
        justification_notes: 'Agreed with the buyer by phone',
      });
      expect(
        buildOverride({ ...OVERRIDE, authorizerMode: 'other', authorizerId: ' u-9 ', authorizerPassword: 'pw' }),
      ).toEqual({
        reason_code: 'customer_agreement',
        justification_notes: 'Agreed with the buyer by phone',
        authorizer_id: 'u-9',
        authorizer_password: 'pw',
      });
      expect(buildOverride({ ...OVERRIDE, notes: 'no' })).toBeNull();
    });

    it('picks the banner of the refusal by its severity', () => {
      expect(severityTitleKey('hard_block').title).toBe('shelfLife.pick.hardBlockTitle');
      expect(severityTitleKey('warn_with_override').title).toBe('shelfLife.pick.warnTitle');
    });
  });

  it('formats a picked date as YYYY-MM-DD in the local time zone', () => {
    expect(toIsoDate(new Date(2027, 0, 5))).toBe('2027-01-05');
    expect(toIsoDate(null)).toBeNull();
  });
});
