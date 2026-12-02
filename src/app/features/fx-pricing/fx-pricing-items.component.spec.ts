import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FxPricingApiService, I18nService, InventoryApiService } from '@core';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { FxPriceListItemsComponent } from './fx-pricing-items.component';
import { FxPricingDetailStore } from './fx-pricing.stores';
import { item, margin, paged, priceList, proposal, translateSpy, wrap } from './fx-pricing.testing';

interface ItemsShape {
  editId: () => string | null;
  editPrice: { set: (value: number | null) => void };
  editMargin: { set: (value: number | null) => void };
  overwrite: { set: (value: boolean) => void };
  addProductId: { set: (value: string | null) => void };
  addPrice: { set: (value: number | null) => void };
  canSaveEdit: (row: ReturnType<typeof item>) => boolean;
}

describe('FxPriceListItemsComponent', () => {
  let fixture: ComponentFixture<FxPriceListItemsComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const items = [
    item(),
    item({
      id: 'it-2',
      sku: 'SKU-002',
      product_name: 'Grinder',
      unit_price: '120.0000',
      calculated_raw_price: '118.5000',
      is_manual_override: true,
      min_margin_override_pct: '20.0000',
      margin: margin({ margin_status: 'BREACHED', calculated_margin_pct: '8.0000' }),
    }),
    item({
      id: 'it-3',
      sku: 'SKU-003',
      margin: margin({
        margin_status: 'UNAVAILABLE',
        reason: 'no_cost',
        calculated_margin_pct: null,
      }),
    }),
  ];

  const root = () => fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(root().querySelectorAll<HTMLElement>('[data-test="item-row"]'));
  const shape = () => fixture.componentInstance as unknown as ItemsShape;
  const flush = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  async function setup(canWrite = true): Promise<void> {
    const store = TestBed.inject(FxPricingDetailStore);
    await store.load('pl-1');
    fixture = TestBed.createComponent(FxPriceListItemsComponent);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    await flush();
  }

  beforeEach(() => {
    api = {
      getPriceList: vi.fn().mockReturnValue(wrap(priceList({ pending_proposal: proposal() }))),
      listItems: vi.fn().mockReturnValue(paged(items)),
      listProposals: vi.fn().mockReturnValue(paged([])),
      updateItem: vi.fn().mockReturnValue(wrap(items[0])),
      resetOverride: vi.fn().mockReturnValue(wrap(items[1])),
      deleteItem: vi.fn().mockReturnValue(wrap(null)),
      addItem: vi.fn().mockReturnValue(wrap(items[0])),
      generateItems: vi
        .fn()
        .mockReturnValue(wrap({ created: 5, updated: 2, skipped_overrides: 1, without_base: 3 })),
    };

    TestBed.configureTestingModule({
      imports: [FxPriceListItemsComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        FxPricingDetailStore,
        { provide: FxPricingApiService, useValue: api },
        {
          provide: InventoryApiService,
          useValue: {
            getProducts: vi.fn().mockReturnValue(
              of({
                success: true,
                message: 'ok',
                data: [{ id: 'prod-9', sku: 'SKU-009', name: 'Kettle' }],
                meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
              }),
            ),
          },
        },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  it('lists the items with the raw price, the rounded price and the override indicator', async () => {
    await setup();

    expect(rows()).toHaveLength(3);
    expect(rows()[0].querySelector('[data-test="raw-price"]')?.textContent).toContain('47.83');
    expect(rows()[0].querySelector('[data-test="unit-price"]')?.textContent).toContain('47.85');
    expect(rows()[0].querySelector('[data-test="override-tag"]')).toBeNull();
    expect(rows()[1].querySelector('[data-test="override-tag"]')).not.toBeNull();
    expect(rows()[1].classList.contains('row-override')).toBe(true);
    expect(rows()[1].textContent).toContain('20.00 %');
  });

  it('shows the live margin as a tag, red below the minimum and neutral when it cannot be calculated', async () => {
    await setup();

    const tags = rows().map((row) => row.querySelector('.margin-trigger nz-tag'));
    expect(tags[0]?.className).toContain('ant-tag-green');
    expect(tags[0]?.textContent).toContain('40.862 %');
    expect(tags[1]?.className).toContain('ant-tag-error');
    expect(tags[2]?.className).not.toContain('ant-tag-error');
    expect(tags[2]?.textContent).toContain('FXP.V.MARGIN_STATUS.UNAVAILABLE');
    expect(rows()[1].classList.contains('row-breached')).toBe(true);
    expect(rows()[0].classList.contains('row-breached')).toBe(false);
  });

  it('opens the conversion breakdown of the margin from its tag', async () => {
    await setup();

    rows()[0].querySelector<HTMLElement>('[data-test="margin-trigger"]')?.click();
    await flush();

    expect(document.body.querySelector('[data-test="margin-breakdown"]')).not.toBeNull();
    expect(document.body.querySelector('[data-test="breakdown-rate"]')?.textContent).toContain(
      '0.9432',
    );
  });

  it('edits the price inline and sends only what changed: the item becomes a manual override', async () => {
    await setup();

    rows()[0].querySelector<HTMLElement>('[data-test="edit-item"]')?.click();
    fixture.detectChanges();
    expect(shape().editId()).toBe('it-1');
    expect(shape().canSaveEdit(items[0])).toBe(false);

    shape().editPrice.set(49.9);
    fixture.detectChanges();
    expect(shape().canSaveEdit(items[0])).toBe(true);
    rows()[0].querySelector<HTMLElement>('[data-test="save-item"]')?.click();
    await flush();

    expect(api['updateItem']).toHaveBeenCalledWith('pl-1', 'it-1', { unit_price: 49.9 });
    expect(shape().editId()).toBeNull();
  });

  it('sends the minimum margin override of the item without touching the price', async () => {
    await setup();
    rows()[0].querySelector<HTMLElement>('[data-test="edit-item"]')?.click();
    fixture.detectChanges();

    shape().editMargin.set(15);
    fixture.detectChanges();
    rows()[0].querySelector<HTMLElement>('[data-test="save-item"]')?.click();
    await flush();

    expect(api['updateItem']).toHaveBeenCalledWith('pl-1', 'it-1', { min_margin_override_pct: 15 });
  });

  it('refuses a price of zero', async () => {
    await setup();
    rows()[0].querySelector<HTMLElement>('[data-test="edit-item"]')?.click();
    fixture.detectChanges();

    shape().editPrice.set(0);

    expect(shape().canSaveEdit(items[0])).toBe(false);
  });

  it('cancels the inline edit', async () => {
    await setup();
    rows()[0].querySelector<HTMLElement>('[data-test="edit-item"]')?.click();
    fixture.detectChanges();

    rows()[0].querySelector<HTMLElement>('[data-test="cancel-edit"]')?.click();
    fixture.detectChanges();

    expect(shape().editId()).toBeNull();
    expect(api['updateItem']).not.toHaveBeenCalled();
  });

  it('offers the reset of the override only on a manual override', async () => {
    await setup();

    expect(rows()[0].querySelector('[data-test="reset-override"]')).toBeNull();
    expect(rows()[1].querySelector('[data-test="reset-override"]')).not.toBeNull();
  });

  it('generates the prices from the base and shows the summary of the run', async () => {
    await setup();

    root().querySelector<HTMLElement>('[data-test="open-generate"]')?.click();
    fixture.detectChanges();
    await flush();
    shape().overwrite.set(true);
    await (fixture.componentInstance as unknown as { generate: () => Promise<void> }).generate();
    fixture.detectChanges();

    expect(api['generateItems']).toHaveBeenCalledWith('pl-1', { overwrite_overrides: true });
    expect(root().querySelector('[data-test="generate-summary"]')).not.toBeNull();
  });

  it('adds a product at a manual price', async () => {
    await setup();
    root().querySelector<HTMLElement>('[data-test="open-add"]')?.click();
    fixture.detectChanges();
    await flush();
    shape().addProductId.set('prod-9');
    shape().addPrice.set(19.9);

    await (fixture.componentInstance as unknown as { add: () => Promise<void> }).add();

    expect(api['addItem']).toHaveBeenCalledWith('pl-1', { product_id: 'prod-9', unit_price: 19.9 });
  });

  it('hides the write actions from a user who cannot write', async () => {
    await setup(false);

    expect(root().querySelector('[data-test="open-add"]')).toBeNull();
    expect(root().querySelector('[data-test="open-generate"]')).toBeNull();
    expect(root().querySelector('[data-test="edit-item"]')).toBeNull();
    expect(root().querySelector('[data-test="delete-item"]')).toBeNull();
  });

  it('searches by text and by manual overrides', async () => {
    await setup();
    api['listItems'].mockClear();

    (fixture.componentInstance as unknown as { query: { set: (value: string) => void } }).query.set(
      'grind',
    );
    (
      fixture.componentInstance as unknown as { overridesOnly: { set: (value: boolean) => void } }
    ).overridesOnly.set(true);
    await (fixture.componentInstance as unknown as { search: () => Promise<void> }).search();

    expect(api['listItems']).toHaveBeenCalledWith('pl-1', {
      per_page: 25,
      search: 'grind',
      overrides_only: true,
    });
  });
});
