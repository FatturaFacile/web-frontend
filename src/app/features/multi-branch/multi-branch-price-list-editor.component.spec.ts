import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it } from 'vitest';
import { GeoPriceList, GeoPriceListPayload } from '@core';
import { icons } from '../../icons-provider';
import { MultiBranchPriceListEditorComponent } from './multi-branch-price-list-editor.component';

const list: GeoPriceList = {
  id: 'l1',
  code: 'CH-TI',
  name: 'Ticino',
  currency_code: 'CHF',
  base_price_list_id: null,
  region_canton_or_branch_list: {
    countries: ['CH'],
    cantons: ['TI'],
    regions: [],
    provinces: [],
    branch_ids: ['b1'],
  },
  regional_markup_or_discount_pct: -3.5,
  transport_zone_surcharge_type: 'PerWeightTier',
  transport_zone_surcharge_value: 0,
  transport_zone_weight_tiers: [
    { up_to_kg: null, amount: 30 },
    { up_to_kg: 10, amount: 8 },
  ],
  priority: 10,
  valid_from: '2026-01-01',
  valid_to: null,
  is_active: true,
  overrides_count: 1,
  overrides: [{ product_id: 'p1', override_unit_price: 9.9, min_quantity: 5 }],
  created_at: null,
};

describe('MultiBranchPriceListEditorComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzI18n(en_US),
        provideNzIcons(icons),
      ],
    });
  });

  function create(priceList: GeoPriceList | null = null) {
    const fixture = TestBed.createComponent(MultiBranchPriceListEditorComponent);
    fixture.componentRef.setInput('priceList', priceList);
    fixture.detectChanges();
    const saved: GeoPriceListPayload[] = [];
    fixture.componentInstance.saved.subscribe((payload) => saved.push(payload));
    return {
      fixture,
      saved,
      component: fixture.componentInstance,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('loads a list into the form, the weight tiers and the override grid', () => {
    const { component, el } = create(list);

    expect(component.form.controls.code.value).toBe('CH-TI');
    expect(component.form.controls.zones.controls.cantons.value).toBe('TI');
    expect(el.querySelector('[data-test="weight-tiers"]')).not.toBeNull();
    expect(el.querySelector('[data-test="override-row-0"]')).not.toBeNull();
  });

  it('builds the payload: zones as lists, tiers sorted and overrides of the grid', () => {
    const { component } = create(list);
    component.form.controls.zones.patchValue({ countries: 'ch, li', provinces: 'mi' });

    const payload = component.buildPayload();

    expect(payload.region_canton_or_branch_list).toEqual({
      countries: ['CH', 'LI'],
      cantons: ['TI'],
      regions: [],
      provinces: ['MI'],
      branch_ids: ['b1'],
    });
    expect(payload.transport_zone_weight_tiers?.map((tier) => tier.up_to_kg)).toEqual([10, null]);
    expect(payload.overrides).toEqual([
      { product_id: 'p1', override_unit_price: 9.9, min_quantity: 5 },
    ]);
    expect(payload.regional_markup_or_discount_pct).toBe(-3.5);
  });

  it('keeps the tiers out of a fixed surcharge and refuses a per weight tier surcharge without tiers', () => {
    const { component, saved } = create(list);

    component.form.controls.transport_zone_surcharge_type.setValue('Fixed');
    component.form.controls.transport_zone_surcharge_value.setValue(12);
    expect(component.buildPayload()).toMatchObject({
      transport_zone_surcharge_type: 'Fixed',
      transport_zone_surcharge_value: 12,
      transport_zone_weight_tiers: [],
    });

    component.form.controls.transport_zone_surcharge_type.setValue('PerWeightTier');
    component['tiers'].clear();
    component['submit']();
    expect(saved).toHaveLength(0);
  });

  it('edits the override grid in place and refuses an override without product', () => {
    const { component, saved } = create(null);
    component.form.patchValue({ code: 'IT-LOM', name: 'Lombardia', currency_code: 'EUR' });

    component['addOverride']();
    component['submit']();
    expect(saved).toHaveLength(0);

    component['patchOverride'](0, { product_id: 'p9', override_unit_price: 4.5 });
    component['submit']();
    expect(saved).toHaveLength(1);
    expect(saved[0].overrides).toEqual([
      { product_id: 'p9', override_unit_price: 4.5, min_quantity: 1 },
    ]);

    component['removeOverride'](0);
    expect(component.buildPayload().overrides).toEqual([]);
  });

  it('previews the markup on a base price of 100', () => {
    const { component } = create(null);
    component.form.controls.regional_markup_or_discount_pct.setValue(5);

    expect(component['markupExample']()).toBe('105.00');
  });
});
