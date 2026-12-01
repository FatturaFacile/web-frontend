import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FxPricingApiService, FxpPriceListPayload, I18nService, InventoryApiService } from '@core';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { FxPriceListFormComponent } from './fx-pricing-price-list-form.component';
import {
  dictionary,
  paged,
  priceList,
  profile,
  roundingPreview,
  translateSpy,
  wrap,
} from './fx-pricing.testing';

interface FormShape {
  form: {
    controls: Record<string, { setValue: (value: unknown) => void; value: unknown }>;
    getRawValue: () => Record<string, unknown>;
    markAsPristine: () => void;
  };
}

describe('FxPriceListFormComponent', () => {
  let fixture: ComponentFixture<FxPriceListFormComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let inventory: { getPriceLists: ReturnType<typeof vi.fn> };

  const root = () => fixture.nativeElement as HTMLElement;
  const form = () => (fixture.componentInstance as unknown as FormShape).form;
  const set = (name: string, value: unknown) => {
    form().controls[name].setValue(value);
    fixture.detectChanges();
  };
  const click = (key: string) =>
    root().querySelector<HTMLButtonElement>(`[data-test="${key}"]`)?.click();
  const saveButton = () => root().querySelector<HTMLButtonElement>('[data-test="save"]');

  async function setup(list = null as ReturnType<typeof priceList> | null): Promise<void> {
    fixture = TestBed.createComponent(FxPriceListFormComponent);
    fixture.componentRef.setInput('list', list);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      getDictionary: vi.fn().mockReturnValue(wrap(dictionary())),
      listRoundingProfiles: vi.fn().mockReturnValue(paged([profile()])),
      getSpotRate: vi.fn(),
      previewRounding: vi.fn().mockReturnValue(wrap(roundingPreview())),
    };
    inventory = {
      getPriceLists: vi.fn().mockReturnValue(
        of({
          success: true,
          message: 'ok',
          data: [
            { id: 'base-1', name: 'Retail EUR', currency: 'EUR' },
            { id: 'base-2', name: 'Retail USD', currency: 'USD' },
          ],
        }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [FxPriceListFormComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FxPricingApiService, useValue: api },
        { provide: InventoryApiService, useValue: inventory },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  it('loads the dictionary, the rounding profiles and the base price lists for the selects', async () => {
    await setup();

    expect(api['getDictionary']).toHaveBeenCalledTimes(1);
    expect(api['listRoundingProfiles']).toHaveBeenCalledWith({ active: true, per_page: 100 });
    expect(inventory.getPriceLists).toHaveBeenCalledTimes(1);
  });

  it('starts blank with the company currency as the base and the clause template of the dictionary', async () => {
    await setup();

    const value = form().getRawValue();
    expect(value['base_currency']).toBe('EUR');
    expect(value['target_currency']).toBe('CHF');
    expect(value['peg_source_type']).toBe('BASE_PRICE_LIST');
    expect(value['fx_clause_template_key']).toBe('PDF.QUOTE.FX_CLAUSE.STANDARD');
    expect(saveButton()?.disabled).toBe(true);
  });

  it('enables the save button once the list is complete and emits the payload as typed', async () => {
    await setup();
    const submitted: FxpPriceListPayload[] = [];
    fixture.componentInstance.submitted.subscribe((payload) => submitted.push(payload));

    set('code', 'CHF-RETAIL');
    set('name', 'Retail CHF');
    set('base_price_list_id', 'base-1');
    set('pegged_fx_rate', 0.9432);
    set('markup_percentage', 5);
    set('rounding_profile_id', 'rp-1');
    set('min_margin_percentage', 12);

    expect(saveButton()?.disabled).toBe(false);
    saveButton()?.click();

    expect(submitted).toHaveLength(1);
    expect(submitted[0]).toMatchObject({
      code: 'CHF-RETAIL',
      name: 'Retail CHF',
      peg_source_type: 'BASE_PRICE_LIST',
      base_price_list_id: 'base-1',
      base_currency: 'EUR',
      target_currency: 'CHF',
      pegged_fx_rate: 0.9432,
      fx_source: 'SNB_BNS',
      markup_percentage: 5,
      rounding_profile_id: 'rp-1',
      min_margin_percentage: 12,
      fx_clause_enabled: false,
      fx_clause_threshold_pct: null,
      fx_clause_template_key: null,
      is_active: true,
    });
  });

  it('needs the base price list while the list is pegged to one, not for a cost based list', async () => {
    await setup();
    set('code', 'CHF-COST');
    set('name', 'Cost based');
    set('pegged_fx_rate', 0.94);
    expect(saveButton()?.disabled).toBe(true);

    set('peg_source_type', 'LAST_PURCHASE_COST');

    expect(saveButton()?.disabled).toBe(false);
    expect(root().querySelector('#fxp-pl-base')).toBeNull();
  });

  it('refuses the same currency on both sides of the pair', async () => {
    await setup();
    set('code', 'X');
    set('name', 'X');
    set('base_price_list_id', 'base-1');
    set('pegged_fx_rate', 1);

    set('target_currency', 'EUR');

    expect(root().querySelector('[data-test="same-currency"]')?.textContent).toContain(
      'FXP.ERR.same_currency',
    );
    expect(saveButton()?.disabled).toBe(true);
  });

  it('takes the currency of the chosen base price list as the base currency of the pair', async () => {
    await setup();

    set('base_price_list_id', 'base-2');

    expect(form().getRawValue()['base_currency']).toBe('USD');
  });

  it('refuses a validity that ends before it starts', async () => {
    await setup();
    set('valid_from', '2028-05-01');
    set('valid_to', '2028-04-01');

    expect(root().querySelector('[data-test="validity-error"]')?.textContent).toContain(
      'FXP.ERR.validity_range_invalid',
    );
    expect(saveButton()?.disabled).toBe(true);
  });

  it('fills the pegged rate with the latest spot rate of the pair from the chosen source', async () => {
    api['getSpotRate'].mockReturnValue(
      wrap({
        from: 'EUR',
        to: 'CHF',
        rate: '0.9432',
        effective_date: '2028-03-04',
        source: 'SNB_BNS',
        path: 'direct',
      }),
    );
    await setup();
    set('fx_source', 'SNB_BNS');

    click('use-spot');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['getSpotRate']).toHaveBeenCalledWith('EUR', 'CHF', 'SNB_BNS');
    expect(form().getRawValue()['pegged_fx_rate']).toBe(0.9432);
    expect(root().querySelector('[data-test="spot-info"]')).not.toBeNull();
  });

  it('shows the refusal when no recent spot rate exists and leaves the rate as it is', async () => {
    api['getSpotRate'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 404,
            error: { code: 'fx_rate_unavailable', detail: 'No rate' },
          }),
      ),
    );
    await setup();
    set('pegged_fx_rate', 0.9);

    click('use-spot');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(form().getRawValue()['pegged_fx_rate']).toBe(0.9);
    expect(root().querySelector('[data-test="spot-error"]')).not.toBeNull();
  });

  it('shows the clause fields only with the clause on and sends the threshold and the template', async () => {
    await setup();
    expect(root().querySelector('#fxp-pl-clause-threshold')).toBeNull();
    const submitted: FxpPriceListPayload[] = [];
    fixture.componentInstance.submitted.subscribe((payload) => submitted.push(payload));
    set('code', 'X');
    set('name', 'X');
    set('base_price_list_id', 'base-1');
    set('pegged_fx_rate', 0.94);

    set('fx_clause_enabled', true);
    expect(root().querySelector('#fxp-pl-clause-threshold')).not.toBeNull();
    // The threshold is required while the clause is on.
    expect(saveButton()?.disabled).toBe(true);

    set('fx_clause_threshold_pct', 2.5);
    saveButton()?.click();

    expect(submitted[0]).toMatchObject({
      fx_clause_enabled: true,
      fx_clause_threshold_pct: 2.5,
      fx_clause_template_key: 'PDF.QUOTE.FX_CLAUSE.STANDARD',
    });
  });

  it('shows the live rounding tester once a rounding profile is chosen', async () => {
    await setup();
    expect(root().querySelector('[data-test="tester-needs-profile"]')).not.toBeNull();
    expect(root().querySelector('[data-test="rounding-tester"]')).toBeNull();

    set('rounding_profile_id', 'rp-1');

    expect(root().querySelector('[data-test="rounding-tester"]')).not.toBeNull();
    expect(root().querySelector('[data-test="tester-needs-profile"]')).toBeNull();
  });

  it('edits a stored list with its values', async () => {
    await setup(priceList());

    const value = form().getRawValue();
    expect(value['code']).toBe('CHF-RETAIL');
    expect(value['pegged_fx_rate']).toBe(0.94);
    expect(value['markup_percentage']).toBe(5);
    expect(value['fx_clause_enabled']).toBe(true);
    expect(saveButton()?.disabled).toBe(false);
  });

  it('shows the refusal of the API above the form', async () => {
    await setup();
    fixture.componentRef.setInput('error', {
      type: 'error',
      key: '',
      outcome: {
        ok: false,
        code: 'code_taken',
        message: 'A price list with this code exists',
        context: {},
      },
    });
    fixture.detectChanges();

    expect(root().querySelector('[data-test="feedback"]')).not.toBeNull();
    expect(root().textContent).toContain('A price list with this code exists');
  });
});
