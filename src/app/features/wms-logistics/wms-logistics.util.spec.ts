import { describe, expect, it } from 'vitest';
import {
  byLayer,
  dimensions,
  dockColor,
  dockIcon,
  expiryColor,
  fillColor,
  itemsText,
  num,
  volumeLitres,
} from './wms-logistics.util';

describe('wms logistics util', () => {
  it('reads the decimal strings of the API as numbers and treats nonsense as zero', () => {
    expect(num('12.500')).toBe(12.5);
    expect(num(null)).toBe(0);
    expect(num('n/a')).toBe(0);
    expect(num(3)).toBe(3);
  });

  it('writes the dimensions of a carton and its inner volume in litres', () => {
    const type = { length_cm: '40.00', width_cm: '30.00', height_cm: '20.00' };
    expect(dimensions(type)).toBe('40 × 30 × 20');
    expect(volumeLitres(type)).toBe(24);
  });

  it('colours the fill of a carton: empty, normal and overfull are told apart', () => {
    expect(fillColor('12.00')).toBe('default');
    expect(fillColor('45')).toBe('processing');
    expect(fillColor('80.5')).toBe('success');
    expect(fillColor(97)).toBe('warning');
  });

  it('colours the expiry of a lot by the days left, an expired one is an error', () => {
    expect(expiryColor(-1)).toBe('error');
    expect(expiryColor(0)).toBe('warning');
    expect(expiryColor(7)).toBe('warning');
    expect(expiryColor(20)).toBe('processing');
  });

  it('gives every dock status its own colour and icon', () => {
    const colors = (['free', 'occupied', 'blocked'] as const).map(dockColor);
    const icons = (['free', 'occupied', 'blocked'] as const).map(dockIcon);
    expect(new Set(colors).size).toBe(3);
    expect(new Set(icons).size).toBe(3);
  });

  it('groups the parcels of a pallet by layer, bottom first and in position order', () => {
    const layers = byLayer([
      { layer_number: 2, position: 1, id: 'c' },
      { layer_number: 1, position: 2, id: 'b' },
      { layer_number: 1, position: 1, id: 'a' },
    ]);
    expect(layers.map((layer) => layer.layer)).toEqual([1, 2]);
    expect(layers[0].parcels.map((parcel) => parcel.id)).toEqual(['a', 'b']);
  });

  it('lists the content of a proposed parcel without trailing zeros', () => {
    expect(
      itemsText({
        carton_code: 'BOX-M',
        carton_name: 'Box M',
        length_cm: '40',
        width_cm: '30',
        height_cm: '20',
        tare_kg: '0.300',
        content_weight_kg: '2.000',
        gross_weight_kg: '2.300',
        content_volume_cm3: '1000',
        fill_percent: '4.17',
        items: [
          { sales_order_line_id: 'l1', sku: 'SKU-1', quantity: '2.0000' },
          { sales_order_line_id: 'l2', sku: 'SKU-2', quantity: '0.5000' },
        ],
      }),
    ).toBe('SKU-1 ×2, SKU-2 ×0.5');
  });
});
